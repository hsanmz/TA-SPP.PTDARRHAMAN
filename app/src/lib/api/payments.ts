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
import { confirmGatewayBatch } from "@/lib/backend/gateway";
import { generateSppForStudentPeriods } from "@/lib/backend/spp";
import {
  createXenditInvoice,
  getAppPublicUrl,
  getXenditInvoiceByExternalId,
  getXenditSecretKey,
} from "@/lib/backend/xendit";
import { MAX_AMOUNT } from "@/lib/validation";
import { buildReceiptNumber, recalcInvoice } from "./money";
import { deleteStoredProof, persistProof } from "@/lib/storage";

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
      studentId: z.string().optional(),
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
      const links = await db
        .select({ studentId: parentStudents.student_id })
        .from(parentStudents)
        .innerJoin(parents, eq(parentStudents.parent_id, parents.id))
        .where(and(eq(parents.user_id, user.id), isNull(parents.deleted_at)))
        .all();

      const studentIds = Array.from(new Set(links.map((l) => l.studentId)));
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

      if (data.studentId && data.studentId !== "all") {
        if (!studentIds.includes(data.studentId)) {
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
        baseConds.push(eq(payments.student_id, data.studentId));
      } else {
        baseConds.push(inArray(payments.student_id, studentIds));
      }
    } else if (data.studentId && data.studentId !== "all") {
      baseConds.push(eq(payments.student_id, data.studentId));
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

    const hasSearch = Boolean(data.search?.trim());
    // Search by receipt number, student name, or student NIS via LEFT JOIN (safe for any result count on D1)
    if (hasSearch) {
      const q = `%${data.search!.trim()}%`;
      baseConds.push(
        or(
          like(payments.receipt_number, q),
          like(payments.batch_receipt_number, q),
          like(students.full_name, q),
          like(students.nis, q),
        )!,
      );
    }

    const baseCondition = and(...baseConds);
    const conds: SQL[] = [...baseConds];
    if (data.status) conds.push(eq(payments.status, data.status));

    const conditions = and(...conds);
    const [rows, totalRes, summaryRow] = await Promise.all([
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
          batch_receipt_number: payments.batch_receipt_number,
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
          invoice_type: invoices.type,
        })
        .from(payments)
        .leftJoin(students, eq(payments.student_id, students.id))
        .leftJoin(invoices, eq(payments.invoice_id, invoices.id))
        .where(conditions)
        .orderBy(desc(payments.created_at))
        .limit(data.pageSize)
        .offset((data.page - 1) * data.pageSize)
        .all(),
      hasSearch
        ? db
            .select({ n: sql<number>`count(*)` })
            .from(payments)
            .leftJoin(students, eq(payments.student_id, students.id))
            .where(conditions)
            .get()
        : db
            .select({ n: sql<number>`count(*)` })
            .from(payments)
            .where(conditions)
            .get(),
      hasSearch
        ? db
            .select({
              totalAll: sql<number>`count(*)`,
              pendingCount: sql<number>`coalesce(sum(case when ${payments.status} = 'pending' then 1 else 0 end), 0)`,
              confirmedCount: sql<number>`coalesce(sum(case when ${payments.status} = 'confirmed' then 1 else 0 end), 0)`,
              confirmedTotal: sql<number>`coalesce(sum(case when ${payments.status} = 'confirmed' then ${payments.amount} + ${payments.infaq_amount} else 0 end), 0)`,
            })
            .from(payments)
            .leftJoin(students, eq(payments.student_id, students.id))
            .where(baseCondition)
            .get()
        : db
            .select({
              totalAll: sql<number>`count(*)`,
              pendingCount: sql<number>`coalesce(sum(case when ${payments.status} = 'pending' then 1 else 0 end), 0)`,
              confirmedCount: sql<number>`coalesce(sum(case when ${payments.status} = 'confirmed' then 1 else 0 end), 0)`,
              confirmedTotal: sql<number>`coalesce(sum(case when ${payments.status} = 'confirmed' then ${payments.amount} + ${payments.infaq_amount} else 0 end), 0)`,
            })
            .from(payments)
            .where(baseCondition)
            .get(),
    ]);

    return {
      rows,
      total: Number(totalRes?.n ?? 0),
      summary: {
        totalAll: Number(summaryRow?.totalAll ?? 0),
        pendingCount: Number(summaryRow?.pendingCount ?? 0),
        confirmedCount: Number(summaryRow?.confirmedCount ?? 0),
        confirmedTotal: Number(summaryRow?.confirmedTotal ?? 0),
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

const batchSelectionSchema = z.object({
  student_id: z.string().min(1, "Pilih siswa terlebih dahulu."),
  note: z.string().trim().max(500).nullable().optional(),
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
});

async function planAndValidateBatchItems(input: {
  studentId: string;
  sppPeriods: { year: number; month: number }[];
  items: { invoice_id: string; amount: number; infaq_amount: number }[];
  infaqAmount: number;
}) {
  const student = await db
    .select()
    .from(students)
    .where(and(eq(students.id, input.studentId), isNull(students.deleted_at)))
    .get();
  if (!student) throw new Error("Siswa tidak ditemukan.");

  const generated =
    input.sppPeriods.length > 0
      ? await generateSppForStudentPeriods(student.id, input.sppPeriods)
      : { invoiceIds: [], created: 0 };

  const allInvoiceIds = [...generated.invoiceIds, ...input.items.map((item) => item.invoice_id)];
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

  for (const item of input.items) {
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

  if (input.infaqAmount > 0) {
    const first = planned[0];
    if (!first) throw new Error("Tidak ada tagihan yang bisa dibayar.");
    first.infaq += input.infaqAmount;
  }

  const totalPaid = planned.reduce((sum, row) => sum + row.amount + row.infaq, 0);
  return { student, planned, totalPaid, generatedCount: generated.created };
}

export const recordBatchPayment = createServerFn({ method: "POST" })
  .validator(
    batchSelectionSchema
      .extend({
        method: manualPaymentMethodSchema,
        proof_url: z.string().nullable().optional(),
      })
      .refine((value) => value.spp_periods.length + value.items.length > 0, {
        message: "Pilih minimal satu tagihan yang akan dibayar.",
        path: ["items"],
      }),
  )
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const { planned, totalPaid, generatedCount } = await planAndValidateBatchItems({
      studentId: data.student_id,
      sppPeriods: data.spp_periods,
      items: data.items,
      infaqAmount: data.infaq_amount,
    });

    const savedProofUrl = await persistProof(data.proof_url);
    const receipts: string[] = [];
    const batchReceiptNumber = planned.length > 1 ? buildReceiptNumber() : null;

    await withTransaction(async (tx) => {
      for (const row of planned) {
        let receiptNumber = buildReceiptNumber();
        while (receiptNumber === batchReceiptNumber) {
          receiptNumber = buildReceiptNumber();
        }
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
          batch_receipt_number: batchReceiptNumber,
        });
        await recalcInvoice(row.invoice.id, tx);
      }
    });

    return {
      ok: true,
      count: planned.length,
      total: totalPaid,
      receipts,
      batchReceiptNumber,
      primaryReceiptNumber: batchReceiptNumber ?? receipts[0] ?? null,
      generated: generatedCount,
    };
  });

export const createParentGatewayPayment = createServerFn({ method: "POST" })
  .validator(
    batchSelectionSchema
      .extend({
        origin: z.string().optional(),
      })
      .refine((value) => value.spp_periods.length + value.items.length > 0, {
        message: "Pilih minimal satu tagihan yang akan dibayar.",
        path: ["items"],
      }),
  )
  .handler(async ({ data }) => {
    const user = await requireAuth();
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
            eq(parentStudents.student_id, data.student_id),
          ),
        )
        .get();
      if (!link) {
        throw new Error("Akses ditolak: Santri ini tidak terhubung dengan akun Anda.");
      }
    }

    const { student, planned, totalPaid } = await planAndValidateBatchItems({
      studentId: data.student_id,
      sppPeriods: data.spp_periods,
      items: data.items,
      infaqAmount: data.infaq_amount,
    });

    if (totalPaid <= 0) {
      throw new Error("Total pembayaran harus lebih dari 0.");
    }

    const externalId = `XND-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const insertedIds: string[] = [];

    await withTransaction(async (tx) => {
      for (const row of planned) {
        const paymentId = crypto.randomUUID();
        insertedIds.push(paymentId);
        await tx.insert(payments).values({
          id: paymentId,
          invoice_id: row.invoice.id,
          student_id: row.invoice.student_id,
          amount: row.amount,
          infaq_amount: row.infaq,
          method: "payment_gateway",
          status: "pending",
          note: data.note?.trim() || null,
          proof_url: null,
          paid_by: user.id,
          batch_receipt_number: externalId,
        });
      }
    });

    const xenditKey = getXenditSecretKey();
    if (!xenditKey) {
      return {
        ok: true,
        mode: "simulation" as const,
        externalId,
        invoiceUrl: null,
        total: totalPaid,
        count: planned.length,
        studentName: student.full_name,
        items: planned.map((row) => ({
          title: row.invoice.title,
          amount: row.amount,
          infaq: row.infaq,
        })),
      };
    }

    const baseUrl = getAppPublicUrl(data.origin);
    const xenditItems = planned.flatMap((row) => {
      const list = [
        {
          name: `${row.invoice.title} (${student.full_name})`,
          quantity: 1,
          price: row.amount,
          category: row.invoice.type.toUpperCase(),
        },
      ];
      if (row.infaq > 0) {
        list.push({
          name: "Infaq Sukarela",
          quantity: 1,
          price: row.infaq,
          category: "INFAQ",
        });
      }
      return list;
    });

    try {
      const xenditInvoice = await createXenditInvoice({
        externalId,
        amount: totalPaid,
        description: `Pembayaran ${planned.length} tagihan santri ${student.full_name} (NIS ${student.nis})`,
        customerName: user.full_name || student.full_name,
        customerPhone: user.phone,
        payerEmail: user.email,
        items: xenditItems,
        successRedirectUrl: `${baseUrl}/pembayaran?gateway=success&ref=${encodeURIComponent(externalId)}`,
        failureRedirectUrl: `${baseUrl}/bayar?gateway=failed&ref=${encodeURIComponent(externalId)}`,
      });

      return {
        ok: true,
        mode: "xendit" as const,
        externalId,
        invoiceUrl: xenditInvoice.invoice_url,
        total: totalPaid,
        count: planned.length,
        studentName: student.full_name,
        items: planned.map((row) => ({
          title: row.invoice.title,
          amount: row.amount,
          infaq: row.infaq,
        })),
      };
    } catch (err) {
      // Roll back pending gateway rows if Xendit invoice creation fails
      await db.delete(payments).where(inArray(payments.id, insertedIds));
      throw err;
    }
  });

export const simulateParentGatewaySuccess = createServerFn({ method: "POST" })
  .validator(z.object({ externalId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireAuth();
    if (getXenditSecretKey()) {
      throw new Error("Simulasi dinonaktifkan saat Xendit Payment Gateway aktif.");
    }
    const rows = await db
      .select({ id: payments.id, paid_by: payments.paid_by })
      .from(payments)
      .where(
        and(
          eq(payments.batch_receipt_number, data.externalId),
          eq(payments.status, "pending"),
          isNull(payments.deleted_at),
        ),
      )
      .all();

    if (rows.length === 0) {
      throw new Error("Transaksi simulasi tidak ditemukan.");
    }
    if (!user.isAdmin && rows.some((r) => r.paid_by !== user.id)) {
      throw new Error("Akses ditolak.");
    }
    return confirmGatewayBatch(data.externalId, null);
  });

export const syncParentGatewayPayment = createServerFn({ method: "POST" })
  .validator(z.object({ externalId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireAuth();
    const pendingRows = await db
      .select({ id: payments.id, paid_by: payments.paid_by })
      .from(payments)
      .where(
        and(
          eq(payments.batch_receipt_number, data.externalId),
          eq(payments.status, "pending"),
          isNull(payments.deleted_at),
        ),
      )
      .all();

    if (pendingRows.length === 0) {
      const confirmedRow = await db
        .select({
          receipt_number: payments.receipt_number,
          batch_receipt_number: payments.batch_receipt_number,
        })
        .from(payments)
        .where(
          and(
            or(
              eq(payments.batch_receipt_number, data.externalId),
              eq(payments.note, data.externalId),
            )!,
            eq(payments.status, "confirmed"),
            isNull(payments.deleted_at),
          ),
        )
        .get();
      if (confirmedRow) {
        return {
          ok: true,
          status: "PAID" as const,
          receiptNumber: confirmedRow.batch_receipt_number ?? confirmedRow.receipt_number,
          invoiceUrl: null as string | null,
        };
      }
      return {
        ok: false,
        status: "NOT_FOUND" as const,
        receiptNumber: null as string | null,
        invoiceUrl: null as string | null,
      };
    }

    if (!user.isAdmin && pendingRows.some((r) => r.paid_by !== user.id)) {
      throw new Error("Akses ditolak.");
    }

    const xenditInv = await getXenditInvoiceByExternalId(data.externalId);
    if (!xenditInv) {
      return {
        ok: true,
        status: "PENDING" as const,
        receiptNumber: null as string | null,
        invoiceUrl: null as string | null,
      };
    }

    const st = xenditInv.status.toUpperCase();
    if (st === "PAID" || st === "SETTLED") {
      const res = await confirmGatewayBatch(data.externalId, null);
      return {
        ok: true,
        status: "PAID" as const,
        receiptNumber: res.receiptNumber ?? null,
        invoiceUrl: xenditInv.invoice_url ?? null,
      };
    }

    if (st === "EXPIRED") {
      await db
        .update(payments)
        .set({
          status: "rejected",
          rejected_at: new Date(),
          reject_reason: "Pembayaran Xendit kedaluwarsa",
        })
        .where(
          and(
            eq(payments.batch_receipt_number, data.externalId),
            eq(payments.status, "pending"),
            isNull(payments.deleted_at),
          ),
        );
      return {
        ok: true,
        status: "EXPIRED" as const,
        receiptNumber: null as string | null,
        invoiceUrl: null as string | null,
      };
    }

    return {
      ok: true,
      status: st,
      receiptNumber: null as string | null,
      invoiceUrl: xenditInv.invoice_url ?? null,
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

    if (payment.batch_receipt_number?.startsWith("XND-")) {
      return confirmGatewayBatch(payment.batch_receipt_number, user.id);
    }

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

export const deleteVoidedPayment = createServerFn({ method: "POST" })
  .validator(z.object({ paymentId: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const deleted = await db
      .delete(payments)
      .where(and(eq(payments.id, data.paymentId), inArray(payments.status, ["voided", "rejected"])))
      .returning({ id: payments.id, proof_url: payments.proof_url });

    if (deleted.length === 0) {
      throw new Error(
        "Hanya transaksi berstatus dibatalkan (void) atau ditolak yang bisa dihapus permanen.",
      );
    }

    const proofUrl = deleted[0]?.proof_url;
    if (proofUrl) {
      await deleteStoredProof(proofUrl);
    }

    return { ok: true, id: deleted[0]!.id };
  });

export const getReceipt = createServerFn({ method: "POST" })
  .validator(z.object({ receiptNumber: z.string().min(1) }))
  .handler(async ({ data }) => {
    const payment = await db
      .select()
      .from(payments)
      .where(eq(payments.receipt_number, data.receiptNumber))
      .get();

    if (payment) {
      if (payment.status !== "confirmed" || payment.deleted_at) return null;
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
        batch_receipt_number: payment.batch_receipt_number ?? null,
        is_batch: false,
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
        items: null,
      };
    }

    const batchPayments = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.batch_receipt_number, data.receiptNumber),
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
        ),
      )
      .all();

    if (batchPayments.length === 0) return null;

    const first = batchPayments[0]!;
    const invoiceIds = Array.from(
      new Set(batchPayments.map((p) => p.invoice_id).filter((id): id is string => Boolean(id))),
    );

    const [invoiceRows, student, confirmer] = await Promise.all([
      invoiceIds.length > 0
        ? db.select().from(invoices).where(inArray(invoices.id, invoiceIds)).all()
        : Promise.resolve([]),
      first.student_id
        ? db.select().from(students).where(eq(students.id, first.student_id)).get()
        : Promise.resolve(null),
      first.confirmed_by
        ? db
            .select({ full_name: users.full_name })
            .from(users)
            .where(eq(users.id, first.confirmed_by))
            .get()
        : Promise.resolve(null),
    ]);

    const invoiceMap = new Map(invoiceRows.map((inv) => [inv.id, inv]));
    const sorted = [...batchPayments].sort((a, b) => {
      const invA = a.invoice_id ? invoiceMap.get(a.invoice_id) : undefined;
      const invB = b.invoice_id ? invoiceMap.get(b.invoice_id) : undefined;
      const yearDiff = (invA?.period_year ?? 9999) - (invB?.period_year ?? 9999);
      if (yearDiff !== 0) return yearDiff;
      const monthDiff = (invA?.period_month ?? 99) - (invB?.period_month ?? 99);
      if (monthDiff !== 0) return monthDiff;
      return (invA?.title ?? "").localeCompare(invB?.title ?? "", "id");
    });

    const items = sorted.map((p) => {
      const inv = p.invoice_id ? invoiceMap.get(p.invoice_id) : undefined;
      const remainingAfter =
        inv?.amount != null && inv?.paid_amount != null
          ? Math.max(0, inv.amount - inv.paid_amount)
          : null;
      const isLunas = inv ? inv.status === "paid" || remainingAfter === 0 : true;
      return {
        invoice_id: inv?.id ?? p.invoice_id ?? null,
        title: inv?.title ?? "Pembayaran Tagihan",
        type: inv?.type ?? null,
        amount: p.amount,
        infaq_amount: p.infaq_amount,
        invoice_amount: inv?.amount ?? null,
        invoice_paid_amount: inv?.paid_amount ?? null,
        remaining_after: remainingAfter,
        is_lunas: isLunas,
        receipt_number: p.receipt_number ?? null,
      };
    });

    const totalAmount = sorted.reduce((sum, p) => sum + p.amount, 0);
    const totalInfaq = sorted.reduce((sum, p) => sum + p.infaq_amount, 0);
    const totalInvoiceAmount = items.reduce((sum, i) => sum + (i.invoice_amount ?? i.amount), 0);
    const totalInvoicePaid = items.reduce((sum, i) => sum + (i.invoice_paid_amount ?? i.amount), 0);
    const allLunas = items.every((i) => i.is_lunas);
    const allSpp = items.every((i) => i.type === "spp");
    const summaryTitle = allSpp
      ? `Pembayaran SPP (${items.length} Bulan)`
      : `Pembayaran ${items.length} Tagihan`;

    return {
      receipt_number: data.receiptNumber,
      batch_receipt_number: data.receiptNumber,
      is_batch: true,
      amount: totalAmount,
      infaq_amount: totalInfaq,
      method: first.method,
      created_at: first.created_at,
      confirmed_at: first.confirmed_at ?? first.created_at,
      note: first.note,
      student_name: student?.full_name ?? null,
      student_nis: student?.nis ?? null,
      student_class: student?.class_name ?? null,
      invoice_title: summaryTitle,
      invoice_type: allSpp ? "spp" : "mixed",
      invoice_amount: totalInvoiceAmount,
      invoice_paid_amount: totalInvoicePaid,
      invoice_status: allLunas ? "paid" : "partial",
      confirmed_by_name: confirmer?.full_name ?? null,
      items,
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
