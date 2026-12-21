import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, isNull, like, or, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db, withTransaction } from "@/lib/db/client";
import {
  invoices,
  parents,
  parentStudents,
  payments,
  schoolSettings,
  students,
  users,
} from "../../../drizzle/schema";
import { requireAdmin, requireAuth } from "@/lib/backend/auth";
import { generateSppForStudentPeriods } from "@/lib/backend/spp";
import { MAX_AMOUNT } from "@/lib/validation";
import { buildReceiptNumber, recalcInvoice } from "./money";
import { persistProof } from "@/lib/storage";

const paymentMethodSchema = z.enum(["cash", "transfer", "payment_gateway", "offline", "qris"]);
const manualPaymentMethodSchema = z.enum(["cash", "transfer", "offline"]);

function formatRp(n: number): string {
  return `Rp ${n.toLocaleString("id-ID")}`;
}

function assertPaymentAmountAllowed(
  invoice: { title: string; allow_installment: boolean; min_installment: number | null },
  amount: number,
  sisa: number,
) {
  if (amount <= 0) {
    throw new Error("Nominal pembayaran harus lebih dari 0.");
  }
  if (amount > sisa) {
    throw new Error(`Nominal ${invoice.title} melebihi sisa tagihan.`);
  }
  if (!invoice.allow_installment) {
    if (amount !== sisa) {
      throw new Error(
        `Tagihan ${invoice.title} tidak mengizinkan cicilan. Pembayaran harus lunas sekaligus (${formatRp(sisa)}).`,
      );
    }
    return;
  }
  const minInst = invoice.min_installment ?? 0;
  if (minInst > 0) {
    if (sisa <= minInst) {
      if (amount !== sisa) {
        throw new Error(
          `Sisa tagihan ${invoice.title} (${formatRp(sisa)}) sudah di bawah/sama dengan minimal cicilan, wajib dilunasi sekaligus.`,
        );
      }
    } else if (amount < minInst) {
      throw new Error(`Nominal cicilan minimal ${invoice.title} adalah ${formatRp(minInst)}.`);
    }
  }
}

export const listPayments = createServerFn({ method: "POST" })
  .validator(
    z.object({
      admin: z.boolean().default(true),
      status: z.enum(["pending", "confirmed", "rejected", "voided"]).optional(),
      channel: z.enum(["all", "cash", "transfer", "payment_gateway"]).optional(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(15),
      search: z.string().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireAuth();
    if (data.admin && !user.isAdmin) throw new Error("Hanya admin.");
    const baseConds: SQL[] = [isNull(payments.deleted_at)];
    if (!data.admin) {
      const parent = await db
        .select({ id: parents.id })
        .from(parents)
        .where(and(eq(parents.user_id, user.id), isNull(parents.deleted_at)))
        .get();

      if (!parent) {
        return {
          rows: [],
          total: 0,
          summary: {
            totalAll: 0,
            pendingCount: 0,
            confirmedCount: 0,
            confirmedTotal: 0,
          },
        };
      }

      const links = await db
        .select({ studentId: parentStudents.student_id })
        .from(parentStudents)
        .where(eq(parentStudents.parent_id, parent.id))
        .all();

      const studentIds = links.map((l) => l.studentId);
      if (studentIds.length === 0) {
        return {
          rows: [],
          total: 0,
          summary: {
            totalAll: 0,
            pendingCount: 0,
            confirmedCount: 0,
            confirmedTotal: 0,
          },
        };
      }

      baseConds.push(inArray(payments.student_id, studentIds));
    }

    if (data.channel && data.channel !== "all") {
      if (data.channel === "cash") {
        baseConds.push(inArray(payments.method, ["cash", "offline"]));
      } else if (data.channel === "transfer") {
        baseConds.push(eq(payments.method, "transfer"));
      } else if (data.channel === "payment_gateway") {
        baseConds.push(inArray(payments.method, ["payment_gateway", "qris"]));
      }
    }

    // Search by receipt number, student name, or student NIS
    if (data.search?.trim()) {
      const q = `%${data.search.trim()}%`;
      // Find matching student IDs first
      const matchingStudents = await db
        .select({ id: students.id })
        .from(students)
        .where(or(like(students.full_name, q), like(students.nis, q)))
        .all();
      const studentIds = matchingStudents.map((s) => s.id);

      if (studentIds.length > 0) {
        baseConds.push(
          or(like(payments.receipt_number, q), inArray(payments.student_id, studentIds))!,
        );
      } else {
        baseConds.push(like(payments.receipt_number, q));
      }
    }

    const baseCondition = and(...baseConds);
    const conds: SQL[] = [...baseConds];
    if (data.status) conds.push(eq(payments.status, data.status));

    const conditions = and(...conds);
    const [rows, totalRes, summaryRows] = await Promise.all([
      db
        .select({
          id: payments.id,
          invoice_id: payments.invoice_id,
          student_id: payments.student_id,
          amount: payments.amount,
          infaq_amount: payments.infaq_amount,
          method: payments.method,
          status: payments.status,
          proof_url: payments.proof_url,
          note: payments.note,
          receipt_number: payments.receipt_number,
          paid_by: payments.paid_by,
          confirmed_by: payments.confirmed_by,
          confirmed_at: payments.confirmed_at,
          rejected_at: payments.rejected_at,
          rejected_by: payments.rejected_by,
          reject_reason: payments.reject_reason,
          voided_at: payments.voided_at,
          voided_by: payments.voided_by,
          void_reason: payments.void_reason,
          deleted_at: payments.deleted_at,
          created_at: payments.created_at,
          student_name: students.full_name,
          student_nis: students.nis,
          student_class: students.class_name,
          invoice_title: invoices.title,
        })
        .from(payments)
        .leftJoin(students, eq(payments.student_id, students.id))
        .leftJoin(invoices, eq(payments.invoice_id, invoices.id))
        .where(conditions)
        .orderBy(desc(payments.created_at))
        .limit(data.pageSize)
        .offset((data.page - 1) * data.pageSize)
        .all(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(payments)
        .where(conditions)
        .get(),
      db
        .select({
          status: payments.status,
          amount: payments.amount,
          infaq_amount: payments.infaq_amount,
        })
        .from(payments)
        .where(baseCondition)
        .all(),
    ]);

    let pendingCount = 0;
    let confirmedCount = 0;
    let confirmedTotal = 0;
    for (const s of summaryRows) {
      if (s.status === "pending") pendingCount += 1;
      if (s.status === "confirmed") {
        confirmedCount += 1;
        confirmedTotal += (s.amount ?? 0) + (s.infaq_amount ?? 0);
      }
    }

    return {
      rows,
      total: totalRes?.n ?? 0,
      summary: {
        totalAll: summaryRows.length,
        pendingCount,
        confirmedCount,
        confirmedTotal,
      },
    };
  });

async function getInvoiceOrThrow(invoiceId: string) {
  const invoice = await db.select().from(invoices).where(eq(invoices.id, invoiceId)).get();
  if (!invoice || invoice.deleted_at) throw new Error("Tagihan tidak ditemukan.");
  return invoice;
}

export const submitPayment = createServerFn({ method: "POST" })
  .validator(
    z.object({
      invoice_id: z.string().min(1),
      amount: z.number().int().min(0),
      infaq_amount: z.number().int().min(0).default(0),
      method: paymentMethodSchema,
      note: z.string().max(500).nullable().optional(),
      proof_url: z.string().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireAuth();
    const invoice = await getInvoiceOrThrow(data.invoice_id);

    // Verifikasi kepemilikan tagihan untuk role non-admin (wali santri)
    if (!user.isAdmin) {
      const parent = await db
        .select({ id: parents.id })
        .from(parents)
        .where(and(eq(parents.user_id, user.id), isNull(parents.deleted_at)))
        .get();
      if (!parent) {
        throw new Error("Akses ditolak: Data wali murid tidak ditemukan.");
      }
      const link = await db
        .select({ id: parentStudents.id })
        .from(parentStudents)
        .where(
          and(
            eq(parentStudents.parent_id, parent.id),
            eq(parentStudents.student_id, invoice.student_id),
          ),
        )
        .get();
      if (!link) {
        throw new Error("Akses ditolak: Anda tidak memiliki akses ke tagihan santri ini.");
      }
    }

    if (data.amount <= 0 && data.infaq_amount <= 0) {
      throw new Error("Nominal pembayaran atau infaq harus lebih dari 0.");
    }

    if (invoice.status === "paid" || invoice.status === "cancelled")
      throw new Error("Tagihan sudah lunas/dibatalkan.");
    const sisa = invoice.amount - invoice.paid_amount;
    if (data.amount > 0) {
      assertPaymentAmountAllowed(invoice, data.amount, sisa);
    }
    const savedProofUrl = await persistProof(data.proof_url);
    await db.insert(payments).values({
      invoice_id: invoice.id,
      student_id: invoice.student_id,
      amount: data.amount,
      infaq_amount: data.infaq_amount,
      method: data.method,
      status: "pending",
      note: data.note?.trim() || null,
      proof_url: savedProofUrl,
      paid_by: user.id,
    });
    return { ok: true };
  });

export const recordPayment = createServerFn({ method: "POST" })
  .validator(
    z.object({
      invoice_id: z.string().min(1),
      amount: z.number().int().min(0),
      infaq_amount: z.number().int().min(0).default(0),
      method: manualPaymentMethodSchema,
      note: z.string().max(500).nullable().optional(),
      proof_url: z.string().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const invoice = await getInvoiceOrThrow(data.invoice_id);
    if (data.amount <= 0 && data.infaq_amount <= 0) {
      throw new Error("Nominal pembayaran atau infaq harus lebih dari 0.");
    }
    if (invoice.status === "cancelled") throw new Error("Tagihan dibatalkan.");

    // Live calculation of remaining amount from confirmed payments to prevent stale invoice.paid_amount race condition
    const confirmedRow = await db
      .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)` })
      .from(payments)
      .where(
        and(
          eq(payments.invoice_id, invoice.id),
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
        ),
      )
      .get();
    const currentPaid = confirmedRow?.total ?? 0;
    const sisa = invoice.amount - currentPaid;
    if (sisa <= 0 && data.amount > 0) {
      throw new Error("Tagihan sudah lunas.");
    }
    if (data.amount > 0) {
      assertPaymentAmountAllowed(invoice, data.amount, sisa);
    }
    const savedProofUrl = await persistProof(data.proof_url);

    await withTransaction(async (tx) => {
      await tx.insert(payments).values({
        invoice_id: invoice.id,
        student_id: invoice.student_id,
        amount: data.amount,
        infaq_amount: data.infaq_amount,
        method: data.method,
        status: "confirmed",
        note: data.note?.trim() || null,
        proof_url: savedProofUrl,
        paid_by: user.id,
        confirmed_by: user.id,
        confirmed_at: new Date(),
        receipt_number: buildReceiptNumber(),
      });
      await recalcInvoice(invoice.id, tx);
    });

    return { ok: true };
  });

export const recordBatchPayment = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        student_id: z.string().min(1, "Pilih siswa terlebih dahulu."),
        method: manualPaymentMethodSchema,
        note: z.string().trim().max(500).nullable().optional(),
        proof_url: z.string().nullable().optional(),
        infaq_amount: z.number().int().min(0).max(MAX_AMOUNT).default(0),
        spp_periods: z
          .array(
            z.object({
              year: z.number().int().min(2000).max(2100),
              month: z.number().int().min(1).max(12),
            }),
          )
          .default([]),
        items: z
          .array(
            z.object({
              invoice_id: z.string().min(1),
              amount: z.number().int().positive().max(MAX_AMOUNT),
              infaq_amount: z.number().int().min(0).max(MAX_AMOUNT).default(0),
            }),
          )
          .default([]),
      })
      .refine((value) => value.spp_periods.length + value.items.length > 0, {
        message: "Pilih minimal satu tagihan yang akan dibayar.",
        path: ["items"],
      }),
  )
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const student = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.student_id), isNull(students.deleted_at)))
      .get();
    if (!student) throw new Error("Siswa tidak ditemukan.");

    const generated =
      data.spp_periods.length > 0
        ? await generateSppForStudentPeriods(student.id, data.spp_periods)
        : { invoiceIds: [], created: 0 };

    const allInvoiceIds = [...generated.invoiceIds, ...data.items.map((item) => item.invoice_id)];
    if (new Set(allInvoiceIds).size !== allInvoiceIds.length) {
      throw new Error("Ada tagihan yang dipilih lebih dari sekali.");
    }

    if (allInvoiceIds.length === 0) throw new Error("Tidak ada tagihan yang bisa dibayar.");

    const invoiceRows = await db
      .select()
      .from(invoices)
      .where(inArray(invoices.id, allInvoiceIds))
      .all();
    const byId = new Map(invoiceRows.map((invoice) => [invoice.id, invoice]));

    const paidRows = await db
      .select({
        invoice_id: payments.invoice_id,
        total: sql<number>`coalesce(sum(${payments.amount}), 0)`,
      })
      .from(payments)
      .where(
        and(
          inArray(payments.invoice_id, allInvoiceIds),
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
        ),
      )
      .groupBy(payments.invoice_id)
      .all();
    const paidMap = new Map(paidRows.map((row) => [row.invoice_id, row.total]));

    const planned: {
      invoice: (typeof invoiceRows)[number];
      amount: number;
      infaq: number;
    }[] = [];

    for (const invoiceId of generated.invoiceIds) {
      const invoice = byId.get(invoiceId);
      if (!invoice) throw new Error("Tagihan SPP gagal dibuat.");
      if (invoice.student_id !== student.id) throw new Error("Tagihan bukan milik siswa ini.");
      if (invoice.deleted_at || invoice.status === "cancelled") {
        throw new Error(`Tagihan ${invoice.title} sudah dibatalkan.`);
      }
      const paid = paidMap.get(invoice.id) ?? 0;
      const remaining = invoice.amount - paid;
      if (remaining <= 0) {
        throw new Error(`Tagihan ${invoice.title} sudah lunas.`);
      }
      planned.push({ invoice, amount: remaining, infaq: 0 });
    }

    for (const item of data.items) {
      const invoice = byId.get(item.invoice_id);
      if (!invoice) throw new Error("Tagihan tidak ditemukan.");
      if (invoice.student_id !== student.id) throw new Error("Tagihan bukan milik siswa ini.");
      if (invoice.deleted_at || invoice.status === "cancelled") {
        throw new Error(`Tagihan ${invoice.title} sudah dibatalkan.`);
      }
      const paid = paidMap.get(invoice.id) ?? 0;
      const remaining = invoice.amount - paid;
      if (remaining <= 0) throw new Error(`Tagihan ${invoice.title} sudah lunas.`);
      assertPaymentAmountAllowed(invoice, item.amount, remaining);
      planned.push({ invoice, amount: item.amount, infaq: item.infaq_amount });
    }

    const savedProofUrl = await persistProof(data.proof_url);
    if (data.infaq_amount > 0) {
      const first = planned[0];
      if (!first) throw new Error("Tidak ada tagihan yang bisa dibayar.");
      first.infaq += data.infaq_amount;
    }
    const totalPaid = planned.reduce((sum, row) => sum + row.amount + row.infaq, 0);
    const receipts: string[] = [];

    await withTransaction(async (tx) => {
      for (const row of planned) {
        const receiptNumber = buildReceiptNumber();
        receipts.push(receiptNumber);
        await tx.insert(payments).values({
          invoice_id: row.invoice.id,
          student_id: row.invoice.student_id,
          amount: row.amount,
          infaq_amount: row.infaq,
          method: data.method,
          status: "confirmed",
          note: data.note?.trim() || null,
          proof_url: savedProofUrl,
          paid_by: user.id,
          confirmed_by: user.id,
          confirmed_at: new Date(),
          receipt_number: receiptNumber,
        });
        await recalcInvoice(row.invoice.id, tx);
      }
    });

    return {
      ok: true,
      count: planned.length,
      total: totalPaid,
      receipts,
      generated: generated.created,
    };
  });

export const confirmPayment = createServerFn({ method: "POST" })
  .validator(z.object({ paymentId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const payment = await db.select().from(payments).where(eq(payments.id, data.paymentId)).get();
    if (!payment) throw new Error("Pembayaran tidak ditemukan.");
    if (payment.status !== "pending")
      throw new Error("Hanya pembayaran menunggu yang bisa dikonfirmasi.");
    if (!payment.invoice_id) throw new Error("Pembayaran tanpa tagihan.");
    const invoice = await getInvoiceOrThrow(payment.invoice_id);

    // Live calculation of remaining amount before confirming
    const confirmedRow = await db
      .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)` })
      .from(payments)
      .where(
        and(
          eq(payments.invoice_id, invoice.id),
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
        ),
      )
      .get();
    const currentPaid = confirmedRow?.total ?? 0;
    const sisa = invoice.amount - currentPaid;
    if (payment.amount > sisa) throw new Error("Nominal melebihi sisa tagihan.");

    // Atomic update with status guard to prevent double-confirmation race conditions
    await withTransaction(async (tx) => {
      const updated = await tx
        .update(payments)
        .set({
          status: "confirmed",
          confirmed_at: new Date(),
          confirmed_by: user.id,
          receipt_number: buildReceiptNumber(),
        })
        .where(and(eq(payments.id, payment.id), eq(payments.status, "pending")))
        .returning();

      if (updated.length === 0) {
        throw new Error("Hanya pembayaran menunggu yang bisa dikonfirmasi.");
      }
      await recalcInvoice(invoice.id, tx);
    });

    return { ok: true };
  });

export const rejectPayment = createServerFn({ method: "POST" })
  .validator(z.object({ paymentId: z.string().min(1), reason: z.string().min(1).max(500) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const updated = await db
      .update(payments)
      .set({
        status: "rejected",
        rejected_at: new Date(),
        rejected_by: user.id,
        reject_reason: data.reason,
      })
      .where(and(eq(payments.id, data.paymentId), eq(payments.status, "pending")))
      .returning();

    if (updated.length === 0) {
      throw new Error("Hanya pembayaran menunggu yang bisa ditolak.");
    }

    return { ok: true };
  });

export const voidPayment = createServerFn({ method: "POST" })
  .validator(z.object({ paymentId: z.string().min(1), reason: z.string().min(1).max(500) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const payment = await db.select().from(payments).where(eq(payments.id, data.paymentId)).get();
    if (!payment || !payment.invoice_id) throw new Error("Pembayaran tidak ditemukan.");
    const invoiceId = payment.invoice_id;
    if (payment.status !== "confirmed")
      throw new Error("Hanya pembayaran terkonfirmasi yang bisa dibatalkan.");

    await withTransaction(async (tx) => {
      const updated = await tx
        .update(payments)
        .set({
          status: "voided",
          voided_at: new Date(),
          voided_by: user.id,
          void_reason: data.reason,
        })
        .where(and(eq(payments.id, payment.id), eq(payments.status, "confirmed")))
        .returning();

      if (updated.length === 0) {
        throw new Error("Hanya pembayaran terkonfirmasi yang bisa dibatalkan.");
      }
      await recalcInvoice(invoiceId, tx);
    });

    return { ok: true };
  });

export const restoreVoidedPayment = createServerFn({ method: "POST" })
  .validator(z.object({ paymentId: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const payment = await db.select().from(payments).where(eq(payments.id, data.paymentId)).get();
    if (!payment || payment.deleted_at) throw new Error("Pembayaran tidak ditemukan.");
    if (payment.status !== "voided") {
      throw new Error("Hanya pembayaran yang dibatalkan yang bisa dipulihkan.");
    }
    if (!payment.invoice_id) throw new Error("Pembayaran tanpa tagihan tidak bisa dipulihkan.");

    const invoice = await db
      .select()
      .from(invoices)
      .where(eq(invoices.id, payment.invoice_id))
      .get();
    if (!invoice || invoice.deleted_at) {
      throw new Error("Pulihkan tagihan terkait dari Arsip terlebih dahulu.");
    }
    if (invoice.status === "cancelled") {
      throw new Error(
        "Tagihan terkait berstatus dibatalkan sehingga pembayaran tidak bisa dipulihkan.",
      );
    }

    const confirmedRow = await db
      .select({ total: sql<number>`coalesce(sum(${payments.amount}), 0)` })
      .from(payments)
      .where(
        and(
          eq(payments.invoice_id, invoice.id),
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
        ),
      )
      .get();
    const currentPaid = confirmedRow?.total ?? 0;
    const sisa = invoice.amount - currentPaid;
    if (payment.amount > sisa) {
      throw new Error(
        `Nominal melebihi sisa tagihan saat ini (${formatRp(sisa)}). Pastikan tidak terjadi pembayaran ganda.`,
      );
    }

    await withTransaction(async (tx) => {
      const updated = await tx
        .update(payments)
        .set({
          status: "confirmed",
          voided_at: null,
          voided_by: null,
          void_reason: null,
        })
        .where(and(eq(payments.id, payment.id), eq(payments.status, "voided")))
        .returning();

      if (updated.length === 0) {
        throw new Error("Hanya pembayaran yang dibatalkan yang bisa dipulihkan.");
      }
      await recalcInvoice(invoice.id, tx);
    });

    return { ok: true };
  });

export const getReceipt = createServerFn({ method: "POST" })
  .validator(z.object({ receiptNumber: z.string().min(1) }))
  .handler(async ({ data }) => {
    const payment = await db
      .select()
      .from(payments)
      .where(eq(payments.receipt_number, data.receiptNumber))
      .get();
    if (!payment || payment.status !== "confirmed") return null;
    const [invoice, student, confirmer] = await Promise.all([
      payment.invoice_id
        ? db.select().from(invoices).where(eq(invoices.id, payment.invoice_id)).get()
        : Promise.resolve(null),
      payment.student_id
        ? db.select().from(students).where(eq(students.id, payment.student_id)).get()
        : Promise.resolve(null),
      payment.confirmed_by
        ? db
            .select({ full_name: users.full_name })
            .from(users)
            .where(eq(users.id, payment.confirmed_by))
            .get()
        : Promise.resolve(null),
    ]);
    return {
      receipt_number: payment.receipt_number,
      amount: payment.amount,
      infaq_amount: payment.infaq_amount,
      method: payment.method,
      created_at: payment.created_at,
      confirmed_at: payment.confirmed_at ?? payment.created_at,
      note: payment.note,
      student_name: student?.full_name ?? null,
      student_nis: student?.nis ?? null,
      student_class: student?.class_name ?? null,
      invoice_title: invoice?.title ?? null,
      invoice_type: invoice?.type ?? null,
      invoice_amount: invoice?.amount ?? null,
      invoice_paid_amount: invoice?.paid_amount ?? null,
      invoice_status: invoice?.status ?? null,
      confirmed_by_name: confirmer?.full_name ?? null,
    };
  });

export const getSchoolProfile = createServerFn({ method: "GET" }).handler(async () => {
  const row = await db.select().from(schoolSettings).where(eq(schoolSettings.id, 1)).get();
  if (!row) return null;
  return {
    name: row.name,
    short_name: row.short_name,
    address: row.address,
    phone: row.phone,
    email: row.email,
    tagline: row.tagline,
  };
});
