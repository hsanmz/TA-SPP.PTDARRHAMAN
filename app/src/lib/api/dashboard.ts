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
  sppSettings,
  students,
} from "../../../drizzle/schema";
import { requireAdmin, requireAuth } from "@/lib/backend/auth";
import { generateSppForPeriod, sppAmountForStudent } from "@/lib/backend/spp";
import { normalizePaymentChannel } from "@/lib/payment-channel";

function ms(dateIso: string): number {
  return new Date(dateIso).getTime();
}

async function computeDashboardSummary(data: { from?: string; to?: string; all: boolean }) {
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

  const [studentCount, outstanding, paymentBuckets, expenseSummary, pendingBuckets] =
    await Promise.all([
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
        .select({
          method: payments.method,
          totalAmount: sql<number>`coalesce(sum(${payments.amount}), 0)`,
          totalInfaq: sql<number>`coalesce(sum(${payments.infaq_amount}), 0)`,
        })
        .from(payments)
        .where(and(...paymentConds))
        .groupBy(payments.method)
        .all(),
      expenseConds.length > 0
        ? db
            .select({
              n: sql<number>`count(*)`,
              total: sql<number>`coalesce(sum(${expenses.amount}), 0)`,
            })
            .from(expenses)
            .where(and(...expenseConds))
            .get()
        : db
            .select({
              n: sql<number>`count(*)`,
              total: sql<number>`coalesce(sum(${expenses.amount}), 0)`,
            })
            .from(expenses)
            .get(),
      db
        .select({
          method: payments.method,
          n: sql<number>`count(*)`,
        })
        .from(payments)
        .where(and(eq(payments.status, "pending"), isNull(payments.deleted_at)))
        .groupBy(payments.method)
        .all(),
    ]);

  let masuk = 0;
  let cash = 0;
  let transfer = 0;
  let paymentGateway = 0;
  let infaq = 0;
  let infaqCash = 0;
  let infaqTransfer = 0;
  let infaqGateway = 0;
  for (const p of paymentBuckets) {
    const amount = Number(p.totalAmount ?? 0);
    const infaqAmount = Number(p.totalInfaq ?? 0);
    const sum = amount + infaqAmount;
    masuk += sum;
    infaq += infaqAmount;
    const ch = normalizePaymentChannel(p.method);
    if (ch === "payment_gateway") {
      paymentGateway += sum;
      infaqGateway += infaqAmount;
    } else if (ch === "transfer") {
      transfer += sum;
      infaqTransfer += infaqAmount;
    } else {
      cash += sum;
      infaqCash += infaqAmount;
    }
  }

  let pending = 0;
  let pendingGateway = 0;
  let pendingManual = 0;
  for (const row of pendingBuckets) {
    const cnt = Number(row.n ?? 0);
    pending += cnt;
    const ch = normalizePaymentChannel(row.method);
    if (ch === "payment_gateway") {
      pendingGateway += cnt;
    } else {
      pendingManual += cnt;
    }
  }

  return {
    students: Number(studentCount?.n ?? 0),
    outstanding: Number(outstanding?.total ?? 0),
    unpaidInvoicesCount: Number(outstanding?.count ?? 0),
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
    keluar: Number(expenseSummary?.total ?? 0),
    expensesCount: Number(expenseSummary?.n ?? 0),
    pending,
    pendingGateway,
    pendingManual,
  };
}

async function computeMonthlyTrend(months: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);

  const buckets: Array<{ key: string; startMs: number; endMs: number }> = [];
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

  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({ key, startMs: d.getTime(), endMs: nextD.getTime() });
    byMonth.set(key, {
      total: 0,
      cash: 0,
      transfer: 0,
      payment_gateway: 0,
      qris: 0,
      offline: 0,
    });
  }

  const caseClauses = buckets.map(
    (b) =>
      sql`WHEN ${payments.created_at} >= ${b.startMs} AND ${payments.created_at} < ${b.endMs} THEN ${b.key}`,
  );
  const monthKeyExpr = sql<string>`CASE ${sql.join(caseClauses, sql` `)} ELSE '' END`;

  const rows = await db
    .select({
      monthKey: monthKeyExpr,
      method: payments.method,
      totalSum: sql<number>`coalesce(sum(${payments.amount} + ${payments.infaq_amount}), 0)`,
    })
    .from(payments)
    .where(
      and(
        eq(payments.status, "confirmed"),
        isNull(payments.deleted_at),
        gte(payments.created_at, start),
      ),
    )
    .groupBy(monthKeyExpr, payments.method)
    .all();

  for (const r of rows) {
    const entry = byMonth.get(r.monthKey);
    if (!entry) continue;
    const sum = Number(r.totalSum ?? 0);
    entry.total += sum;
    const ch = normalizePaymentChannel(r.method);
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
    return computeDashboardSummary(data);
  });

export const monthlyTrend = createServerFn({ method: "POST" })
  .validator(z.object({ months: z.number().int().min(1).max(24).default(6) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    return computeMonthlyTrend(data.months);
  });

export const adminDashboardData = createServerFn({ method: "POST" })
  .validator(
    z.object({
      from: z.string().optional(),
      to: z.string().optional(),
      all: z.boolean().default(false),
      months: z.number().int().min(1).max(24).default(6),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const [summary, trend] = await Promise.all([
      computeDashboardSummary(data),
      computeMonthlyTrend(data.months),
    ]);
    return { summary, trend };
  });

export const generateSppInvoices = createServerFn({ method: "POST" })
  .validator(z.object({ year: z.number().int(), month: z.number().int().min(1).max(12) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const created = await generateSppForPeriod(data.year, data.month);
    return created;
  });

export const parentDashboard = createServerFn({ method: "GET" }).handler(async () => {
  const user = await requireAuth();
  if (user.isAdmin) {
    return {
      students: [],
      invoices: [],
      sppTariffByStudent: {} as Record<string, number | null>,
      pendingPaymentsCount: 0,
      recentPayments: [],
    };
  }
  const links = await db
    .select({ studentId: parentStudents.student_id })
    .from(parentStudents)
    .innerJoin(parents, eq(parentStudents.parent_id, parents.id))
    .where(and(eq(parents.user_id, user.id), isNull(parents.deleted_at)))
    .all();

  const ids = Array.from(new Set(links.map((l) => l.studentId)));
  if (ids.length === 0) {
    return {
      students: [],
      invoices: [],
      sppTariffByStudent: {} as Record<string, number | null>,
      pendingPaymentsCount: 0,
      recentPayments: [],
    };
  }
  const [studentRows, invoiceRows, activeSppSettings, pendingRows, recentPaymentRows] =
    await Promise.all([
      Promise.all(
        chunkArray(ids, 50).map((batch) =>
          db
            .select({
              id: students.id,
              nis: students.nis,
              full_name: students.full_name,
              class_name: students.class_name,
              grade_level: students.grade_level,
            })
            .from(students)
            .where(and(inArray(students.id, batch), isNull(students.deleted_at)))
            .all(),
        ),
      ).then((chunks) => chunks.flat()),
      Promise.all(
        chunkArray(ids, 50).map((batch) =>
          db
            .select({
              id: invoices.id,
              student_id: invoices.student_id,
              type: invoices.type,
              title: invoices.title,
              description: invoices.description,
              event_id: invoices.event_id,
              group_id: invoices.group_id,
              period_month: invoices.period_month,
              period_year: invoices.period_year,
              amount: invoices.amount,
              paid_amount: invoices.paid_amount,
              status: invoices.status,
              due_date: invoices.due_date,
              grace_until: invoices.grace_until,
              allow_installment: invoices.allow_installment,
              min_installment: invoices.min_installment,
              created_at: invoices.created_at,
            })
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
      db.select().from(sppSettings).where(eq(sppSettings.active, true)).all(),
      Promise.all(
        chunkArray(ids, 50).map((batch) =>
          db
            .select({ n: sql<number>`count(*)` })
            .from(payments)
            .where(
              and(
                inArray(payments.student_id, batch),
                eq(payments.status, "pending"),
                isNull(payments.deleted_at),
              ),
            )
            .get(),
        ),
      ),
      Promise.all(
        chunkArray(ids, 50).map((batch) =>
          db
            .select({
              id: payments.id,
              student_id: payments.student_id,
              amount: payments.amount,
              infaq_amount: payments.infaq_amount,
              method: payments.method,
              status: payments.status,
              receipt_number: payments.receipt_number,
              batch_receipt_number: payments.batch_receipt_number,
              created_at: payments.created_at,
              student_name: students.full_name,
              invoice_title: invoices.title,
            })
            .from(payments)
            .leftJoin(students, eq(payments.student_id, students.id))
            .leftJoin(invoices, eq(payments.invoice_id, invoices.id))
            .where(and(inArray(payments.student_id, batch), isNull(payments.deleted_at)))
            .orderBy(desc(payments.created_at))
            .limit(10)
            .all(),
        ),
      ).then((chunks) =>
        chunks
          .flat()
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
          .slice(0, 10),
      ),
    ]);

  const sppTariffByStudent: Record<string, number | null> = {};
  for (const st of studentRows) {
    sppTariffByStudent[st.id] =
      activeSppSettings.length > 0
        ? sppAmountForStudent(st as typeof students.$inferSelect, activeSppSettings)
        : null;
  }

  const pendingPaymentsCount = pendingRows.reduce((sum, r) => sum + Number(r?.n ?? 0), 0);

  return {
    students: studentRows,
    invoices: invoiceRows,
    sppTariffByStudent,
    pendingPaymentsCount,
    recentPayments: recentPaymentRows,
  };
});
