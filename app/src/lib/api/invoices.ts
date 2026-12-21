import { createServerFn } from "@tanstack/react-start";
import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  like,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import { z } from "zod";
import { chunkArray, db, withTransaction } from "@/lib/db/client";
import {
  events,
  invoices,
  parents,
  payments,
  sppSettings,
  students,
} from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
import { sppAmountForStudent } from "@/lib/backend/spp";

export const listInvoices = createServerFn({ method: "POST" })
  .validator(
    z.object({
      type: z.enum(["all", "spp", "non_spp", "event"]).default("all"),
      status: z.enum(["all", "unpaid", "partial", "paid", "cancelled", "archived"]).default("all"),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(1000).default(20),
      search: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const typeFilter = data.type !== "all" ? data.type : null;
    const conds: SQL[] = [];
    if (data.status === "archived") {
      conds.push(isNotNull(invoices.deleted_at));
    } else {
      conds.push(isNull(invoices.deleted_at));
      if (data.status !== "all") {
        conds.push(eq(invoices.status, data.status));
      }
    }
    if (typeFilter) conds.push(eq(invoices.type, typeFilter));
    if (data.search?.trim()) {
      conds.push(like(invoices.title, `%${data.search.trim()}%`));
    }
    const conditions = and(...conds);
    const rows = await db
      .select()
      .from(invoices)
      .where(conditions)
      .orderBy(desc(invoices.created_at))
      .limit(data.pageSize)
      .offset((data.page - 1) * data.pageSize)
      .all();
    const total = await db
      .select({ n: sql<number>`count(*)` })
      .from(invoices)
      .where(conditions)
      .get();
    return { rows, total: total?.n ?? 0 };
  });

export const listInvoicePayments = createServerFn({ method: "POST" })
  .validator(z.object({ invoiceId: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    return db
      .select()
      .from(payments)
      .where(and(eq(payments.invoice_id, data.invoiceId), isNull(payments.deleted_at)))
      .orderBy(asc(payments.created_at))
      .all();
  });

export const createNonSppInvoice = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        student_id: z.string().min(1).optional(),
        student_ids: z.array(z.string().min(1)).optional(),
        title: z.string().min(1).max(200),
        description: z.string().max(500).nullable().optional(),
        amount: z.number().int().positive(),
        due_date: z.string().nullable().optional(),
        allow_installment: z.boolean(),
        min_installment: z.number().int().positive().nullable().optional(),
      })
      .refine(
        (d) => Boolean(d.student_id) || (Array.isArray(d.student_ids) && d.student_ids.length > 0),
        { message: "Pilih minimal satu siswa.", path: ["student_ids"] },
      ),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const targetIds = Array.from(
      new Set([...(data.student_ids ?? []), ...(data.student_id ? [data.student_id] : [])]),
    );
    const groupId = crypto.randomUUID();
    const minInst =
      data.allow_installment && data.min_installment && data.min_installment > 0
        ? data.min_installment
        : null;

    for (const batch of chunkArray(targetIds, 9)) {
      await db.insert(invoices).values(
        batch.map((studentId) => ({
          id: crypto.randomUUID(),
          student_id: studentId,
          type: "non_spp" as const,
          title: data.title.trim(),
          description: data.description?.trim() || null,
          group_id: groupId,
          amount: data.amount,
          due_date: data.due_date || null,
          allow_installment: data.allow_installment,
          min_installment: minInst,
        })),
      );
    }
    return { ok: true, count: targetIds.length, groupId };
  });

export const getInvoiceGroupDetail = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();

    // Cari berdasarkan invoice.id terlebih dahulu, atau group_id / event_id (aktif dulu, lalu arsip)
    const findGroup = async (
      archivedOnly: boolean,
    ): Promise<Array<typeof invoices.$inferSelect>> => {
      const delCond = archivedOnly ? isNotNull(invoices.deleted_at) : isNull(invoices.deleted_at);
      const direct = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.id, data.id), delCond))
        .get();
      if (direct?.event_id) {
        return db
          .select()
          .from(invoices)
          .where(and(eq(invoices.event_id, direct.event_id), delCond))
          .all();
      }
      if (direct?.group_id) {
        return db
          .select()
          .from(invoices)
          .where(and(eq(invoices.group_id, direct.group_id), delCond))
          .all();
      }
      if (direct) return [direct];

      const byGroup = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, data.id), delCond))
        .all();
      if (byGroup.length > 0) return byGroup;

      return db
        .select()
        .from(invoices)
        .where(and(eq(invoices.event_id, data.id), delCond))
        .all();
    };

    let groupRows = await findGroup(false);
    if (groupRows.length === 0) {
      groupRows = await findGroup(true);
    }

    if (groupRows.length === 0) {
      throw new Error("Tagihan tidak ditemukan.");
    }

    const first = groupRows[0]!;
    const studentIds = Array.from(new Set(groupRows.map((r) => r.student_id)));
    const studentRows = (
      await Promise.all(
        chunkArray(studentIds, 50).map((batch) =>
          db
            .select({
              id: students.id,
              nis: students.nis,
              full_name: students.full_name,
              class_name: students.class_name,
            })
            .from(students)
            .where(inArray(students.id, batch))
            .all(),
        ),
      )
    ).flat();
    const studentMap = new Map(studentRows.map((s) => [s.id, s]));

    const invoiceIds = groupRows.map((r) => r.id);
    const paymentRows = (
      await Promise.all(
        chunkArray(invoiceIds, 50).map((batch) =>
          db
            .select({
              id: payments.id,
              invoice_id: payments.invoice_id,
              student_id: payments.student_id,
              amount: payments.amount,
              infaq_amount: payments.infaq_amount,
              method: payments.method,
              status: payments.status,
              note: payments.note,
              proof_url: payments.proof_url,
              receipt_number: payments.receipt_number,
              created_at: payments.created_at,
              confirmed_at: payments.confirmed_at,
            })
            .from(payments)
            .where(and(inArray(payments.invoice_id, batch), isNull(payments.deleted_at)))
            .orderBy(desc(payments.created_at))
            .all(),
        ),
      )
    )
      .flat()
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const mappedStudents = groupRows
      .map((inv) => {
        const s = studentMap.get(inv.student_id);
        const remaining = Math.max(0, inv.amount - inv.paid_amount);
        const progressPct =
          inv.amount > 0 ? Math.min(100, Math.round((inv.paid_amount / inv.amount) * 100)) : 0;
        return {
          invoice_id: inv.id,
          student_id: inv.student_id,
          student_nis: s?.nis ?? "-",
          student_name: s?.full_name ?? "Santri",
          class_name: s?.class_name ?? "-",
          amount: inv.amount,
          paid_amount: inv.paid_amount,
          remaining,
          status: inv.status,
          progressPct,
        };
      })
      .sort((a, b) => a.student_name.localeCompare(b.student_name));

    const mappedPayments = paymentRows.map((p) => {
      const s = studentMap.get(p.student_id);
      return {
        ...p,
        student_nis: s?.nis ?? "-",
        student_name: s?.full_name ?? "Santri",
        class_name: s?.class_name ?? "-",
      };
    });

    const totalTarget = mappedStudents.reduce((sum, r) => sum + r.amount, 0);
    const totalPaid = mappedStudents.reduce((sum, r) => sum + r.paid_amount, 0);
    const totalRemaining = Math.max(0, totalTarget - totalPaid);
    const progressPct =
      totalTarget > 0 ? Math.min(100, Math.round((totalPaid / totalTarget) * 100)) : 0;

    return {
      meta: {
        id: first.event_id ?? first.group_id ?? first.id,
        type: first.type,
        title: first.title,
        description: first.description,
        amount: first.amount,
        due_date: first.due_date,
        allow_installment: first.allow_installment,
        min_installment: first.min_installment,
        deleted_at: first.deleted_at,
        totalTarget,
        totalPaid,
        totalRemaining,
        progressPct,
        totalStudents: mappedStudents.length,
        paidCount: mappedStudents.filter((s) => s.status === "paid").length,
        partialCount: mappedStudents.filter((s) => s.status === "partial").length,
        unpaidCount: mappedStudents.filter((s) => s.status === "unpaid").length,
      },
      students: mappedStudents,
      payments: mappedPayments,
    };
  });

export const archiveInvoice = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    // Soft delete ke arsip hanya jika sudah ada uang masuk (confirmed) atau transaksi dibatalkan (voided) untuk jejak audit.
    const keepPay = await db
      .select({ n: sql<number>`count(*)` })
      .from(payments)
      .where(
        and(
          eq(payments.invoice_id, data.id),
          isNull(payments.deleted_at),
          or(eq(payments.status, "confirmed"), eq(payments.status, "voided")),
        ),
      )
      .get();

    if ((keepPay?.n ?? 0) === 0) {
      await withTransaction(async (tx) => {
        await tx.delete(payments).where(eq(payments.invoice_id, data.id));
        await tx.delete(invoices).where(eq(invoices.id, data.id));
      });
      return { ok: true, deleted: true };
    }

    await db
      .update(invoices)
      .set({ deleted_at: new Date(), deleted_by: user.id })
      .where(eq(invoices.id, data.id));
    return { ok: true, deleted: false };
  });

export const listOpenInvoices = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select()
    .from(invoices)
    .where(and(inArray(invoices.status, ["unpaid", "partial"]), isNull(invoices.deleted_at)))
    .orderBy(desc(invoices.created_at))
    .all();
});

export const listEventInvoices = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select()
    .from(invoices)
    .where(eq(invoices.type, "event"))
    .orderBy(desc(invoices.created_at))
    .all();
});

export const detailStudentInvoices = createServerFn({ method: "POST" })
  .validator(z.object({ studentId: z.string().min(1), year: z.number().int().optional() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    return db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.student_id, data.studentId),
          isNull(invoices.deleted_at),
          data.year ? eq(invoices.period_year, data.year) : undefined,
        ),
      )
      .orderBy(desc(invoices.created_at))
      .all();
  });

export const getStudentSppAmount = createServerFn({ method: "POST" })
  .validator(z.object({ studentId: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const student = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.studentId), isNull(students.deleted_at)))
      .get();
    if (!student) throw new Error("Siswa tidak ditemukan.");
    const settings = await db.select().from(sppSettings).where(eq(sppSettings.active, true)).all();
    return { amount: sppAmountForStudent(student, settings) };
  });

export const listStudentsWithInvoice = createServerFn({ method: "GET" }).handler(
  async (): Promise<StudentRow[]> => {
    await requireAdmin();
    const rows = await db.select().from(invoices).where(eq(invoices.type, "spp")).all();
    const ids = [...new Set(rows.map((r) => r.student_id))];
    if (ids.length === 0) return [];
    const studs = (
      await Promise.all(
        chunkArray(ids, 50).map((batch) =>
          db
            .select({
              id: students.id,
              nis: students.nis,
              full_name: students.full_name,
              class_name: students.class_name,
              grade_level: students.grade_level,
              cohort: students.cohort,
              status: students.status,
              guardian_phone: students.guardian_phone,
            })
            .from(students)
            .where(and(inArray(students.id, batch), isNull(students.deleted_at)))
            .all(),
        ),
      )
    ).flat();
    return studs as unknown as StudentRow[];
  },
);

export type GroupedInvoiceRow = {
  id: string;
  isGroup: boolean;
  type: "spp" | "non_spp" | "event";
  title: string;
  description: string | null;
  unitAmount: number;
  totalTarget: number;
  totalPaid: number;
  progressPct: number;
  studentCount: number;
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  status: "unpaid" | "partial" | "paid" | "cancelled";
  due_date: string | null;
  allow_installment: boolean;
  min_installment: number | null;
  deleted_at: Date | null;
  created_at: Date;
  student_id: string | null;
  student_name: string | null;
  student_nis: string | null;
  class_name: string | null;
};

export const listGroupedInvoices = createServerFn({ method: "POST" })
  .validator(
    z.object({
      type: z.enum(["all", "spp", "non_spp", "event"]).default("all"),
      excludeSpp: z.boolean().default(false),
      status: z.enum(["all", "unpaid", "partial", "paid", "cancelled", "archived"]).default("all"),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(200).default(15),
      search: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const conds: SQL[] = [];
    if (data.status === "archived") {
      conds.push(isNotNull(invoices.deleted_at));
    } else {
      conds.push(isNull(invoices.deleted_at));
    }
    if (data.type !== "all") {
      conds.push(eq(invoices.type, data.type));
    } else if (data.excludeSpp) {
      conds.push(inArray(invoices.type, ["non_spp", "event"]));
    }

    const groupKeyExpr = sql<string>`CASE WHEN ${invoices.type} = 'event' THEN 'event:' || coalesce(${invoices.event_id}, ${invoices.id}) WHEN ${invoices.type} = 'non_spp' THEN 'non_spp:' || coalesce(${invoices.group_id}, ${invoices.id}) ELSE 'spp:' || ${invoices.id} END`;
    const groupIdExpr = sql<string>`CASE WHEN ${invoices.type} = 'event' THEN coalesce(${invoices.event_id}, ${invoices.id}) WHEN ${invoices.type} = 'non_spp' THEN coalesce(${invoices.group_id}, ${invoices.id}) ELSE ${invoices.id} END`;

    const q = data.search?.trim().toLowerCase() ?? "";
    const hasSearch = q.length > 0;
    const pattern = `%${q}%`;

    const baseSelect = {
      id: groupIdExpr,
      type: invoices.type,
      title: invoices.title,
      description: invoices.description,
      unitAmount: invoices.amount,
      totalTarget: sql<number>`coalesce(sum(${invoices.amount}), 0)`,
      totalPaid: sql<number>`coalesce(sum(${invoices.paid_amount}), 0)`,
      studentCount: sql<number>`count(*)`,
      paidCount: sql<number>`coalesce(sum(case when ${invoices.status} = 'paid' then 1 else 0 end), 0)`,
      partialCount: sql<number>`coalesce(sum(case when ${invoices.status} = 'partial' then 1 else 0 end), 0)`,
      unpaidCount: sql<number>`coalesce(sum(case when ${invoices.status} = 'unpaid' then 1 else 0 end), 0)`,
      cancelledCount: sql<number>`coalesce(sum(case when ${invoices.status} = 'cancelled' then 1 else 0 end), 0)`,
      due_date: invoices.due_date,
      allow_installment: invoices.allow_installment,
      min_installment: invoices.min_installment,
      deletedAtMs: sql<number | null>`max(${invoices.deleted_at})`,
      createdAtMs: sql<number>`max(${invoices.created_at})`,
      student_id: sql<string>`min(${invoices.student_id})`,
    };

    const groupedRows = hasSearch
      ? await db
          .select(baseSelect)
          .from(invoices)
          .leftJoin(students, eq(invoices.student_id, students.id))
          .where(and(...conds))
          .groupBy(groupKeyExpr)
          .having(
            sql`max(case when lower(${invoices.title}) like ${pattern} or lower(coalesce(${invoices.description}, '')) like ${pattern} or lower(coalesce(${students.full_name}, '')) like ${pattern} or lower(coalesce(${students.nis}, '')) like ${pattern} or lower(coalesce(${students.class_name}, '')) like ${pattern} then 1 else 0 end) = 1`,
          )
          .orderBy(desc(sql`max(${invoices.created_at})`))
          .all()
      : await db
          .select(baseSelect)
          .from(invoices)
          .where(and(...conds))
          .groupBy(groupKeyExpr)
          .orderBy(desc(sql`max(${invoices.created_at})`))
          .all();

    const filtered: Array<
      (typeof groupedRows)[number] & {
        isGroup: boolean;
        totalTargetNum: number;
        totalPaidNum: number;
        progressPct: number;
        status: GroupedInvoiceRow["status"];
      }
    > = [];

    for (const r of groupedRows) {
      const isGroup = r.type !== "spp";
      const studentCount = Number(r.studentCount);
      const paidCount = Number(r.paidCount);
      const partialCount = Number(r.partialCount);
      const cancelledCount = Number(r.cancelledCount);
      const totalTargetNum = Number(r.totalTarget);
      const totalPaidNum = Number(r.totalPaid);

      let status: GroupedInvoiceRow["status"];
      if (cancelledCount === studentCount) {
        status = "cancelled";
      } else if (paidCount === studentCount) {
        status = "paid";
      } else if (paidCount === 0 && partialCount === 0) {
        status = "unpaid";
      } else {
        status = "partial";
      }

      if (data.status !== "all" && data.status !== "archived" && status !== data.status) {
        continue;
      }

      const progressPct =
        totalTargetNum > 0 ? Math.min(100, Math.round((totalPaidNum / totalTargetNum) * 100)) : 0;

      filtered.push({
        ...r,
        isGroup,
        totalTargetNum,
        totalPaidNum,
        progressPct,
        status,
      });
    }

    const total = filtered.length;
    const offset = (data.page - 1) * data.pageSize;
    const pageSlice = filtered.slice(offset, offset + data.pageSize);

    // Fetch student info ONLY for single-student SPP rows in the current page slice
    const sppStudentIds = Array.from(
      new Set(pageSlice.filter((r) => !r.isGroup).map((r) => r.student_id)),
    );
    const studentRows =
      sppStudentIds.length > 0
        ? (
            await Promise.all(
              chunkArray(sppStudentIds, 50).map((batch) =>
                db
                  .select({
                    id: students.id,
                    nis: students.nis,
                    full_name: students.full_name,
                    class_name: students.class_name,
                  })
                  .from(students)
                  .where(inArray(students.id, batch))
                  .all(),
              ),
            )
          ).flat()
        : [];
    const studentMap = new Map(studentRows.map((s) => [s.id, s]));

    const rows: GroupedInvoiceRow[] = pageSlice.map((r) => {
      const firstStudent = !r.isGroup ? studentMap.get(r.student_id) : undefined;
      return {
        id: r.id,
        isGroup: r.isGroup,
        type: r.type as GroupedInvoiceRow["type"],
        title: r.title,
        description: r.description,
        unitAmount: Number(r.unitAmount),
        totalTarget: r.totalTargetNum,
        totalPaid: r.totalPaidNum,
        progressPct: r.progressPct,
        studentCount: Number(r.studentCount),
        paidCount: Number(r.paidCount),
        partialCount: Number(r.partialCount),
        unpaidCount: Number(r.unpaidCount),
        status: r.status,
        due_date: r.due_date,
        allow_installment: Boolean(r.allow_installment),
        min_installment: r.min_installment != null ? Number(r.min_installment) : null,
        deleted_at: r.deletedAtMs != null ? new Date(Number(r.deletedAtMs)) : null,
        created_at: new Date(Number(r.createdAtMs)),
        student_id: r.isGroup ? null : r.student_id,
        student_name: firstStudent?.full_name ?? null,
        student_nis: firstStudent?.nis ?? null,
        class_name: firstStudent?.class_name ?? null,
      };
    });

    const summary = {
      totalCount: total,
      unpaidOrPartialCount: filtered.filter((r) => r.status === "unpaid" || r.status === "partial")
        .length,
      paidCount: filtered.filter((r) => r.status === "paid").length,
      totalTarget: filtered.reduce((sum, r) => sum + r.totalTargetNum, 0),
    };

    return { rows, total, summary };
  });

export const getArchiveCounts = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const groupKeyExpr = sql<string>`CASE WHEN ${invoices.type} = 'event' THEN 'event:' || coalesce(${invoices.event_id}, ${invoices.id}) WHEN ${invoices.type} = 'non_spp' THEN 'non_spp:' || coalesce(${invoices.group_id}, ${invoices.id}) ELSE 'spp:' || ${invoices.id} END`;

  const [invRow, studRow, parentRow, voidedRow] = await Promise.all([
    db
      .select({ n: sql<number>`count(distinct ${groupKeyExpr})` })
      .from(invoices)
      .where(isNotNull(invoices.deleted_at))
      .get(),
    db
      .select({ n: sql<number>`count(*)` })
      .from(students)
      .where(isNotNull(students.deleted_at))
      .get(),
    db
      .select({ n: sql<number>`count(*)` })
      .from(parents)
      .where(isNotNull(parents.deleted_at))
      .get(),
    db
      .select({ n: sql<number>`count(*)` })
      .from(payments)
      .where(and(eq(payments.status, "voided"), isNull(payments.deleted_at)))
      .get(),
  ]);

  return {
    invoicesCount: Number(invRow?.n ?? 0),
    studentsCount: Number(studRow?.n ?? 0),
    parentsCount: Number(parentRow?.n ?? 0),
    voidedPaymentsCount: Number(voidedRow?.n ?? 0),
  };
});

export const updateInvoiceGroup = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1),
      title: z.string().trim().min(1, "Judul tagihan wajib diisi.").max(200),
      description: z.string().trim().max(500).nullable().optional(),
      amount: z.number().int().positive("Nominal harus lebih dari 0."),
      due_date: z.string().nullable().optional(),
      allow_installment: z.boolean(),
      min_installment: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const directInv = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, data.id), isNull(invoices.deleted_at)))
      .get();

    let groupRows: Array<typeof invoices.$inferSelect> = [];
    if (directInv?.event_id) {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.event_id, directInv.event_id), isNull(invoices.deleted_at)))
        .all();
    } else if (directInv?.group_id) {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, directInv.group_id), isNull(invoices.deleted_at)))
        .all();
    } else if (directInv) {
      groupRows = [directInv];
    } else {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, data.id), isNull(invoices.deleted_at)))
        .all();
      if (groupRows.length === 0) {
        groupRows = await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.event_id, data.id), isNull(invoices.deleted_at)))
          .all();
      }
    }

    if (groupRows.length === 0) throw new Error("Tagihan tidak ditemukan.");

    const maxPaid = groupRows.reduce((m, r) => Math.max(m, r.paid_amount), 0);
    if (data.amount < maxPaid) {
      throw new Error(
        `Nominal baru tidak boleh lebih kecil dari pembayaran yang sudah masuk (${maxPaid.toLocaleString("id-ID")}).`,
      );
    }

    const minInst =
      data.allow_installment && data.min_installment && data.min_installment > 0
        ? data.min_installment
        : null;
    const cleanTitle = data.title.trim();
    const cleanDesc = data.description?.trim() || null;
    const cleanDue = data.due_date?.trim() || null;

    const idsByStatus: Record<"paid" | "partial" | "unpaid", string[]> = {
      paid: [],
      partial: [],
      unpaid: [],
    };
    for (const inv of groupRows) {
      const nextStatus =
        inv.paid_amount >= data.amount
          ? ("paid" as const)
          : inv.paid_amount > 0
            ? ("partial" as const)
            : ("unpaid" as const);
      idsByStatus[nextStatus].push(inv.id);
    }

    await withTransaction(async (tx) => {
      for (const nextStatus of ["paid", "partial", "unpaid"] as const) {
        const ids = idsByStatus[nextStatus];
        if (ids.length === 0) continue;
        for (const batch of chunkArray(ids, 50)) {
          await tx
            .update(invoices)
            .set({
              title: cleanTitle,
              description: cleanDesc,
              amount: data.amount,
              due_date: cleanDue,
              allow_installment: data.allow_installment,
              min_installment: minInst,
              status: nextStatus,
            })
            .where(inArray(invoices.id, batch));
        }
      }
    });

    const eventIds = Array.from(
      new Set(groupRows.map((r) => r.event_id).filter((id): id is string => Boolean(id))),
    );
    if (eventIds.length > 0) {
      await db
        .update(events)
        .set({
          name: cleanTitle,
          description: cleanDesc,
          total_amount: data.amount,
          deadline: cleanDue,
          allow_installment: data.allow_installment,
          min_installment: minInst,
        })
        .where(inArray(events.id, eventIds));
    }

    return { ok: true, updated: groupRows.length };
  });

export const archiveInvoiceGroup = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const directInv = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, data.id), isNull(invoices.deleted_at)))
      .get();

    let groupRows: Array<typeof invoices.$inferSelect> = [];
    if (directInv?.event_id) {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.event_id, directInv.event_id), isNull(invoices.deleted_at)))
        .all();
    } else if (directInv?.group_id) {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, directInv.group_id), isNull(invoices.deleted_at)))
        .all();
    } else if (directInv) {
      groupRows = [directInv];
    } else {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, data.id), isNull(invoices.deleted_at)))
        .all();
      if (groupRows.length === 0) {
        groupRows = await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.event_id, data.id), isNull(invoices.deleted_at)))
          .all();
      }
    }

    if (groupRows.length === 0) throw new Error("Tagihan tidak ditemukan.");
    const invoiceIds = groupRows.map((r) => r.id);

    // Soft delete ke arsip hanya jika ada uang masuk (confirmed) atau pembayaran dibatalkan (voided) untuk jejak audit.
    const keepPayCount = (
      await Promise.all(
        chunkArray(invoiceIds, 50).map((batch) =>
          db
            .select({ n: sql<number>`count(*)` })
            .from(payments)
            .where(
              and(
                inArray(payments.invoice_id, batch),
                isNull(payments.deleted_at),
                or(eq(payments.status, "confirmed"), eq(payments.status, "voided")),
              ),
            )
            .get(),
        ),
      )
    ).reduce((sum, row) => sum + (row?.n ?? 0), 0);

    const eventIds = Array.from(
      new Set(groupRows.map((r) => r.event_id).filter((id): id is string => Boolean(id))),
    );

    // Jika belum ada pembayaran confirmed maupun voided -> HARD DELETE permanen
    if (keepPayCount === 0) {
      await withTransaction(async (tx) => {
        for (const batch of chunkArray(invoiceIds, 50)) {
          await tx.delete(payments).where(inArray(payments.invoice_id, batch));
          await tx.delete(invoices).where(inArray(invoices.id, batch));
        }
        if (eventIds.length > 0) {
          await tx.delete(events).where(inArray(events.id, eventIds));
        }
      });
      return { ok: true, deleted: true };
    }

    // Jika sudah ada pembayaran -> SOFT DELETE (pindah ke halaman Arsip Tagihan)
    const now = new Date();
    for (const batch of chunkArray(invoiceIds, 50)) {
      await db
        .update(invoices)
        .set({ deleted_at: now, deleted_by: user.id })
        .where(inArray(invoices.id, batch));
    }
    if (eventIds.length > 0) {
      await db.update(events).set({ deleted_at: now }).where(inArray(events.id, eventIds));
    }
    return { ok: true, deleted: false };
  });

export const restoreInvoiceGroup = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const directInv = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, data.id), isNotNull(invoices.deleted_at)))
      .get();

    let groupRows: Array<typeof invoices.$inferSelect> = [];
    if (directInv?.event_id) {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.event_id, directInv.event_id), isNotNull(invoices.deleted_at)))
        .all();
    } else if (directInv?.group_id) {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, directInv.group_id), isNotNull(invoices.deleted_at)))
        .all();
    } else if (directInv) {
      groupRows = [directInv];
    } else {
      groupRows = await db
        .select()
        .from(invoices)
        .where(and(eq(invoices.group_id, data.id), isNotNull(invoices.deleted_at)))
        .all();
      if (groupRows.length === 0) {
        groupRows = await db
          .select()
          .from(invoices)
          .where(and(eq(invoices.event_id, data.id), isNotNull(invoices.deleted_at)))
          .all();
      }
    }

    if (groupRows.length === 0) throw new Error("Data arsip tagihan tidak ditemukan.");
    const invoiceIds = groupRows.map((r) => r.id);
    const eventIds = Array.from(
      new Set(groupRows.map((r) => r.event_id).filter((id): id is string => Boolean(id))),
    );

    for (const batch of chunkArray(invoiceIds, 50)) {
      await db
        .update(invoices)
        .set({ deleted_at: null, deleted_by: null })
        .where(inArray(invoices.id, batch));
    }
    if (eventIds.length > 0) {
      await db.update(events).set({ deleted_at: null }).where(inArray(events.id, eventIds));
    }
    return { ok: true, restored: invoiceIds.length };
  });

export type StudentRow = {
  id: string;
  nis: string;
  full_name: string;
  class_name: string | null;
  grade_level: number | null;
  cohort: string | null;
  status: "active" | "graduated" | "inactive";
  guardian_phone: string | null;
};
