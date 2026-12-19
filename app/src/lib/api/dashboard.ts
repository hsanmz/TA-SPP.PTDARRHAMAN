import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, gte, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { chunkArray, db } from "@/lib/db/client";
import {
  expenses,
  invoices,
  payments,
  parentStudents,
  parents,
  students,
} from "../../../drizzle/schema";
import { requireAdmin, requireAuth } from "@/lib/backend/auth";
import { generateSppForPeriod } from "@/lib/backend/spp";
import { normalizePaymentChannel } from "@/lib/payment-channel";

function ms(dateIso: string): number {
  return new Date(dateIso).getTime();
}

export const dashboardSummary = createServerFn({ method: "POST" })
  .validator(
    z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      all: z.boolean().default(false),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const useDateFilter = !data.all && Boolean(data.from) && Boolean(data.to);
    const paymentConds: SQL[] = [eq(payments.status, "confirmed"), isNull(payments.deleted_at)];
    const expenseConds: SQL[] = [];
    if (useDateFilter && data.from && data.to) {
      paymentConds.push(
        gte(payments.created_at, new Date(ms(data.from))),
        lt(payments.created_at, new Date(ms(data.to))),
      );
      expenseConds.push(gte(expenses.spent_at, data.from), lt(expenses.spent_at, data.to));
    }

    const [studentCount, outstanding, paymentRows, expenseRows, pendingRows] = await Promise.all([
      db
        .select({ n: sql<number>`count(*)` })
        .from(students)
        .where(and(eq(students.status, "active"), isNull(students.deleted_at)))
        .get(),
      db
        .select({
          total: sql<number>`coalesce(sum(${invoices.amount} - ${invoices.paid_amount}), 0)`,
          count: sql<number>`count(*)`,
        })
        .from(invoices)
        .where(and(isNull(invoices.deleted_at), inArray(invoices.status, ["unpaid", "partial"])))
        .get(),
      db
        .select()
        .from(payments)
        .where(and(...paymentConds))
        .all(),
      expenseConds.length > 0
        ? db
            .select({ amount: expenses.amount })
            .from(expenses)
            .where(and(...expenseConds))
            .all()
        : db.select({ amount: expenses.amount }).from(expenses).all(),
      db
        .select({ n: sql<number>`count(*)` })
        .from(payments)
        .where(and(eq(payments.status, "pending"), isNull(payments.deleted_at)))
        .get(),
    ]);

    let masuk = 0;
    let cash = 0;
    let transfer = 0;
    let paymentGateway = 0;
    let infaq = 0;
    let infaqCash = 0;
    let infaqTransfer = 0;
    let infaqGateway = 0;
    for (const p of paymentRows) {
      const sum = p.amount + p.infaq_amount;
      masuk += sum;
      infaq += p.infaq_amount;
      const ch = normalizePaymentChannel(p.method);
      if (ch === "payment_gateway") {
        paymentGateway += sum;
        infaqGateway += p.infaq_amount;
      } else if (ch === "transfer") {
        transfer += sum;
        infaqTransfer += p.infaq_amount;
      } else {
        cash += sum;
        infaqCash += p.infaq_amount;
      }
    }

    return {
      students: studentCount?.n ?? 0,
      outstanding: outstanding?.total ?? 0,
      unpaidInvoicesCount: outstanding?.count ?? 0,
      masuk,
      cash,
      transfer,
      payment_gateway: paymentGateway,
      qris: paymentGateway,
      offline: cash + transfer,
      infaq,
      infaqCash,
      infaqTransfer,
      infaqGateway,
      keluar: expenseRows.reduce((s, e) => s + e.amount, 0),
      expensesCount: expenseRows.length,
      pending: pendingRows?.n ?? 0,
    };
  });

export const monthlyTrend = createServerFn({ method: "POST" })
  .validator(z.object({ months: z.number().int().min(1).max(24).default(6) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (data.months - 1), 1);
    const rows = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
          gte(payments.created_at, start),
        ),
      )
      .all();
    const byMonth = new Map<
      string,
      {
        total: number;
        cash: number;
        transfer: number;
        payment_gateway: number;
        qris: number;
        offline: number;
      }
    >();
    for (let i = 0; i < data.months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      byMonth.set(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`, {
        total: 0,
        cash: 0,
        transfer: 0,
        payment_gateway: 0,
        qris: 0,
        offline: 0,
      });
    }
    for (const p of rows) {
      const d = new Date(p.created_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const entry = byMonth.get(key);
      if (!entry) continue;
      const sum = p.amount + p.infaq_amount;
      entry.total += sum;
      const ch = normalizePaymentChannel(p.method);
      if (ch === "payment_gateway") {
        entry.payment_gateway += sum;
        entry.qris += sum;
      } else if (ch === "transfer") {
        entry.transfer += sum;
        entry.offline += sum;
      } else {
        entry.cash += sum;
        entry.offline += sum;
      }
    }
    return [...byMonth.entries()].map(([month, v]) => ({ month, ...v }));
  });

export const generateSppInvoices = createServerFn({ method: "POST" })
  .validator(z.object({ year: z.number().int(), month: z.number().int().min(1).max(12) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const created = await generateSppForPeriod(data.year, data.month);
    return created;
  });

export const parentDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireAuth();
  if (user.isAdmin) return { students: [], invoices: [] };
  const parent = await db
    .select()
    .from(parents)
    .where(and(eq(parents.user_id, user.id), isNull(parents.deleted_at)))
    .get();
  if (!parent) return { students: [], invoices: [] };
  const links = await db
    .select({ studentId: parentStudents.student_id })
    .from(parentStudents)
    .where(eq(parentStudents.parent_id, parent.id))
    .all();
  const ids = links.map((l) => l.studentId);
  if (ids.length === 0) return { students: [], invoices: [] };
  const [studentRows, invoiceRows] = await Promise.all([
    Promise.all(
      chunkArray(ids, 50).map((batch) =>
        db
          .select({
            id: students.id,
            nis: students.nis,
            full_name: students.full_name,
            class_name: students.class_name,
          })
          .from(students)
          .where(and(inArray(students.id, batch), isNull(students.deleted_at)))
          .all(),
      ),
    ).then((chunks) => chunks.flat()),
    Promise.all(
      chunkArray(ids, 50).map((batch) =>
        db
          .select()
          .from(invoices)
          .where(and(inArray(invoices.student_id, batch), isNull(invoices.deleted_at)))
          .orderBy(desc(invoices.created_at))
          .all(),
      ),
    ).then((chunks) =>
      chunks
        .flat()
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    ),
  ]);
  return { students: studentRows, invoices: invoiceRows };
});
