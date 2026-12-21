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
import { events, invoices, payments, sppSettings, students } from "../../../drizzle/schema";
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

    for (const batch of chunkArray(targetIds, 5)) {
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

    const allRows = await db
      .select()
      .from(invoices)
      .where(and(...conds))
      .orderBy(desc(invoices.created_at))
      .all();

    const studentIds = Array.from(new Set(allRows.map((r) => r.student_id)));
    const studentRows =
      studentIds.length > 0
        ? (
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
          ).flat()
        : [];
    const studentMap = new Map(studentRows.map((s) => [s.id, s]));

    const groups = new Map<string, Array<typeof invoices.$inferSelect>>();
    for (const row of allRows) {
      const key =
        row.type === "event"
          ? `event:${row.event_id ?? row.id}`
          : row.type === "non_spp"
            ? `non_spp:${row.group_id ?? row.id}`
            : `spp:${row.id}`;
      const list = groups.get(key);
      if (list) list.push(row);
      else groups.set(key, [row]);
    }

    const q = data.search?.trim().toLowerCase() ?? "";
    const aggregated: GroupedInvoiceRow[] = [];

    for (const items of groups.values()) {
      const first = items[0]!;
      const isGroup = first.type !== "spp";
      const totalTarget = items.reduce((sum, r) => sum + r.amount, 0);
      const totalPaid = items.reduce((sum, r) => sum + r.paid_amount, 0);
      const progressPct =
        totalTarget > 0 ? Math.min(100, Math.round((totalPaid / totalTarget) * 100)) : 0;
      const paidCount = items.filter((r) => r.status === "paid").length;
      const partialCount = items.filter((r) => r.status === "partial").length;
      const unpaidCount = items.filter((r) => r.status === "unpaid").length;
      const cancelledCount = items.filter((r) => r.status === "cancelled").length;

      let status: GroupedInvoiceRow["status"];
      if (!isGroup) {
        status = first.status as GroupedInvoiceRow["status"];
      } else if (cancelledCount === items.length) {
        status = "cancelled";
      } else if (paidCount === items.length) {
        status = "paid";
      } else if (paidCount === 0 && partialCount === 0) {
        status = "unpaid";
      } else {
        status = "partial";
      }

      if (data.status !== "all" && data.status !== "archived" && status !== data.status) {
        continue;
      }

      const firstStudent = !isGroup ? studentMap.get(first.student_id) : undefined;
      if (q) {
        const titleMatch =
          first.title.toLowerCase().includes(q) ||
          (first.description ?? "").toLowerCase().includes(q);
        const studentMatch = items.some((r) => {
          const st = studentMap.get(r.student_id);
          return (
            st &&
            (st.full_name.toLowerCase().includes(q) ||
              st.nis.toLowerCase().includes(q) ||
              (st.class_name ?? "").toLowerCase().includes(q))
          );
        });
        if (!titleMatch && !studentMatch) continue;
      }

      aggregated.push({
        id:
          first.type === "event"
            ? (first.event_id ?? first.id)
            : first.type === "non_spp"
              ? (first.group_id ?? first.id)
              : first.id,
        isGroup,
        type: first.type as GroupedInvoiceRow["type"],
        title: first.title,
        description: first.description,
        unitAmount: first.amount,
        totalTarget,
        totalPaid,
        progressPct,
        studentCount: items.length,
        paidCount,
        partialCount,
        unpaidCount,
        status,
        due_date: first.due_date,
        allow_installment: first.allow_installment,
        min_installment: first.min_installment,
        deleted_at: first.deleted_at,
        created_at: first.created_at,
        student_id: isGroup ? null : first.student_id,
        student_name: firstStudent?.full_name ?? null,
        student_nis: firstStudent?.nis ?? null,
        class_name: firstStudent?.class_name ?? null,
      });
    }

    const total = aggregated.length;
    const offset = (data.page - 1) * data.pageSize;
    const rows = aggregated.slice(offset, offset + data.pageSize);

    const summary = {
      totalCount: total,
      unpaidOrPartialCount: aggregated.filter(
        (r) => r.status === "unpaid" || r.status === "partial",
      ).length,
      paidCount: aggregated.filter((r) => r.status === "paid").length,
      totalTarget: aggregated.reduce((sum, r) => sum + r.totalTarget, 0),
    };

    return { rows, total, summary };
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

    for (const inv of groupRows) {
      const nextStatus =
        inv.paid_amount >= data.amount
          ? ("paid" as const)
          : inv.paid_amount > 0
            ? ("partial" as const)
            : ("unpaid" as const);
      await db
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
        .where(eq(invoices.id, inv.id));
    }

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
