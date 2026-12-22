import { createServerFn } from "@tanstack/react-start";
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import {
  events,
  expenses,
  invoices,
  payments,
  schoolSettings,
  sppSettings,
  students,
} from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
import { sppAmountForStudent } from "@/lib/backend/spp";
import { BULAN } from "@/lib/format";
import { buildSemester } from "@/lib/semester";
import {
  PAYMENT_CHANNELS,
  normalizePaymentChannel,
  type PaymentChannel,
} from "@/lib/payment-channel";

function ms(dateIso: string): number {
  return new Date(dateIso).getTime();
}

export const getReportData = createServerFn({ method: "POST" })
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

    const [paymentsRows, invoiceRows, eventRows, expenseRows] = await Promise.all([
      db
        .select({
          id: payments.id,
          invoice_id: payments.invoice_id,
          amount: payments.amount,
          infaq_amount: payments.infaq_amount,
          method: payments.method,
          created_at: payments.created_at,
        })
        .from(payments)
        .where(and(...paymentConds))
        .orderBy(desc(payments.created_at))
        .all(),
      db
        .select({
          id: invoices.id,
          type: invoices.type,
          event_id: invoices.event_id,
          title: invoices.title,
        })
        .from(invoices)
        .all(),
      db.select({ id: events.id, name: events.name }).from(events).all(),
      expenseConds.length > 0
        ? db
            .select()
            .from(expenses)
            .where(and(...expenseConds))
            .orderBy(desc(expenses.spent_at))
            .all()
        : db.select().from(expenses).orderBy(desc(expenses.spent_at)).all(),
    ]);
    return {
      payments: paymentsRows,
      invoices: invoiceRows,
      events: eventRows,
      expenses: expenseRows,
    };
  });

export const getReportSummary = createServerFn({ method: "POST" })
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

    const [channelBuckets, sourceBuckets, eventRows, expenseRows] = await Promise.all([
      db
        .select({
          method: payments.method,
          txCount: sql<number>`count(*)`,
          principal: sql<number>`coalesce(sum(${payments.amount}), 0)`,
          infaq: sql<number>`coalesce(sum(${payments.infaq_amount}), 0)`,
          infaqCount: sql<number>`coalesce(sum(case when ${payments.infaq_amount} > 0 then 1 else 0 end), 0)`,
        })
        .from(payments)
        .where(and(...paymentConds))
        .groupBy(payments.method)
        .all(),
      db
        .select({
          invoiceType: invoices.type,
          eventId: invoices.event_id,
          principal: sql<number>`coalesce(sum(${payments.amount}), 0)`,
        })
        .from(payments)
        .leftJoin(invoices, eq(payments.invoice_id, invoices.id))
        .where(and(...paymentConds))
        .groupBy(invoices.type, invoices.event_id)
        .all(),
      db.select({ id: events.id, name: events.name }).from(events).all(),
      expenseConds.length > 0
        ? db
            .select()
            .from(expenses)
            .where(and(...expenseConds))
            .orderBy(desc(expenses.spent_at))
            .all()
        : db.select().from(expenses).orderBy(desc(expenses.spent_at)).all(),
    ]);

    const channelMap = new Map<
      PaymentChannel,
      { count: number; principal: number; infaq: number; infaqCount: number }
    >([
      ["cash", { count: 0, principal: 0, infaq: 0, infaqCount: 0 }],
      ["transfer", { count: 0, principal: 0, infaq: 0, infaqCount: 0 }],
      ["payment_gateway", { count: 0, principal: 0, infaq: 0, infaqCount: 0 }],
    ]);

    let txCount = 0;
    let principalTotal = 0;
    let infaq = 0;
    let infaqCount = 0;

    for (const row of channelBuckets) {
      const ch = normalizePaymentChannel(row.method);
      const bucket = channelMap.get(ch)!;
      const cnt = Number(row.txCount ?? 0);
      const princ = Number(row.principal ?? 0);
      const inf = Number(row.infaq ?? 0);
      const infCnt = Number(row.infaqCount ?? 0);
      bucket.count += cnt;
      bucket.principal += princ;
      bucket.infaq += inf;
      bucket.infaqCount += infCnt;
      txCount += cnt;
      principalTotal += princ;
      infaq += inf;
      infaqCount += infCnt;
    }

    let spp = 0;
    let nonSpp = 0;
    let event = 0;
    const eventTotals = new Map<string, number>();

    for (const row of sourceBuckets) {
      const princ = Number(row.principal ?? 0);
      if (row.invoiceType === "spp") {
        spp += princ;
      } else if (row.invoiceType === "non_spp") {
        nonSpp += princ;
      } else if (row.invoiceType === "event") {
        event += princ;
        if (row.eventId) {
          eventTotals.set(row.eventId, (eventTotals.get(row.eventId) ?? 0) + princ);
        }
      }
    }

    const masuk = principalTotal + infaq;
    const keluar = expenseRows.reduce((s, e) => s + e.amount, 0);

    const channels = PAYMENT_CHANNELS.map((meta) => {
      const b = channelMap.get(meta.key)!;
      const total = b.principal + b.infaq;
      const pct = masuk > 0 ? Math.round((total / masuk) * 100) : 0;
      return {
        key: meta.key,
        label: meta.label,
        shortLabel: meta.shortLabel,
        badgeClass: meta.badgeClass,
        count: b.count,
        principal: b.principal,
        infaq: b.infaq,
        infaqCount: b.infaqCount,
        total,
        pct,
      };
    });

    const perEvent = eventRows
      .map((ev) => ({
        id: ev.id,
        name: ev.name,
        total: eventTotals.get(ev.id) ?? 0,
      }))
      .filter((ev) => ev.total > 0 || !data.all);

    const cashStat = channels.find((c) => c.key === "cash")!;
    const transferStat = channels.find((c) => c.key === "transfer")!;
    const gatewayStat = channels.find((c) => c.key === "payment_gateway")!;

    return {
      txCount,
      channels,
      cash: { ...cashStat },
      transfer: { ...transferStat },
      paymentGateway: { ...gatewayStat },
      principalTotal,
      spp,
      nonSpp,
      event,
      infaq,
      infaqCount,
      perEvent,
      keluar,
      masuk,
      saldo: masuk - keluar,
      expenses: expenseRows,
    };
  });

export const updateSchoolProfile = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().trim().min(1, "Nama sekolah wajib diisi.").max(100),
      short_name: z.string().trim().min(1, "Nama singkat wajib diisi.").max(60),
      address: z.string().trim().max(255).nullable().optional(),
      phone: z
        .string()
        .trim()
        .max(20, "Telepon maksimal 20 karakter.")
        .regex(/^[+\d]*$/, "Telepon hanya boleh angka dan tanda +.")
        .nullable()
        .optional(),
      email: z.string().trim().max(120).email("Format email tidak valid.").nullable().optional(),
      tagline: z.string().trim().max(255).nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await db.update(schoolSettings).set({
      name: data.name.trim(),
      short_name: data.short_name.trim(),
      address: data.address?.trim() || null,
      phone: data.phone?.trim() || null,
      email: data.email?.trim() || null,
      tagline: data.tagline?.trim() || null,
      updated_at: new Date(),
    });
    return { ok: true };
  });

export type SemesterSppCellStatus = "paid" | "partial" | "unpaid" | "not_generated";

export interface SemesterSppMonthMeta {
  year: number;
  month: number;
  label: string;
  shortLabel: string;
}

export interface SemesterSppCell {
  year: number;
  month: number;
  status: SemesterSppCellStatus;
  invoice_id: string | null;
  amount: number;
  paid_amount: number;
  remaining: number;
}

export interface SemesterSppStudentRow {
  student_id: string;
  nis: string;
  full_name: string;
  class_name: string | null;
  grade_level: number | null;
  student_status: "active" | "graduated" | "inactive";
  tariff: number | null;
  months: SemesterSppCell[];
  paidCount: number;
  partialCount: number;
  unpaidCount: number;
  notGeneratedCount: number;
  totalAmount: number;
  totalPaid: number;
  totalRemaining: number;
  overallStatus: "paid" | "partial" | "unpaid" | "none";
}

export interface SemesterSppRecap {
  semester: {
    key: string;
    label: string;
    startYear: number;
    type: "ganjil" | "genap";
    months: SemesterSppMonthMeta[];
  };
  school: {
    name: string;
    short_name: string;
    address: string | null;
    phone: string | null;
    tagline: string | null;
  };
  classes: string[];
  rows: SemesterSppStudentRow[];
  summary: {
    totalStudents: number;
    fullyPaidStudents: number;
    withUnpaidStudents: number;
    notGeneratedStudents: number;
    totalBilled: number;
    totalCollected: number;
    totalOutstanding: number;
    monthlyTotals: Array<{
      year: number;
      month: number;
      label: string;
      paidCount: number;
      partialCount: number;
      unpaidCount: number;
      notGeneratedCount: number;
      collected: number;
      outstanding: number;
    }>;
  };
}

export const getSemesterSppRecap = createServerFn({ method: "POST" })
  .validator(
    z.object({
      startYear: z.number().int().min(2000).max(2100),
      type: z.enum(["ganjil", "genap"]),
    }),
  )
  .handler(async ({ data }): Promise<SemesterSppRecap> => {
    await requireAdmin();
    const sem = buildSemester(data.startYear, data.type);
    const monthMeta: SemesterSppMonthMeta[] = sem.months.map((m) => {
      const name = BULAN[m.month - 1] ?? String(m.month);
      return {
        year: m.year,
        month: m.month,
        label: `${name} ${m.year}`,
        shortLabel: name.slice(0, 3),
      };
    });
    const periodKeys = new Set(sem.months.map((m) => `${m.year}-${m.month}`));
    const years = Array.from(new Set(sem.months.map((m) => m.year)));

    const [allStudents, sppInvoices, activeSettings, schoolRow] = await Promise.all([
      db
        .select()
        .from(students)
        .where(isNull(students.deleted_at))
        .orderBy(asc(students.class_name), asc(students.full_name))
        .all(),
      years.length > 0
        ? db
            .select({
              id: invoices.id,
              student_id: invoices.student_id,
              period_year: invoices.period_year,
              period_month: invoices.period_month,
              amount: invoices.amount,
              paid_amount: invoices.paid_amount,
              status: invoices.status,
            })
            .from(invoices)
            .where(
              and(
                eq(invoices.type, "spp"),
                isNull(invoices.deleted_at),
                inArray(invoices.period_year, years),
              ),
            )
            .all()
        : Promise.resolve([]),
      db.select().from(sppSettings).where(eq(sppSettings.active, true)).all(),
      db.select().from(schoolSettings).where(eq(schoolSettings.id, 1)).get(),
    ]);

    const invoiceMap = new Map<string, (typeof sppInvoices)[number]>();
    const studentsWithInvoice = new Set<string>();
    for (const inv of sppInvoices) {
      if (!inv.period_year || !inv.period_month) continue;
      if (inv.status === "cancelled") continue;
      const pk = `${inv.period_year}-${inv.period_month}`;
      if (!periodKeys.has(pk)) continue;
      invoiceMap.set(`${inv.student_id}|${pk}`, inv);
      studentsWithInvoice.add(inv.student_id);
    }

    const relevantStudents = allStudents.filter(
      (s) => s.status === "active" || studentsWithInvoice.has(s.id),
    );

    const monthlyTotals = monthMeta.map((m) => ({
      year: m.year,
      month: m.month,
      label: m.label,
      paidCount: 0,
      partialCount: 0,
      unpaidCount: 0,
      notGeneratedCount: 0,
      collected: 0,
      outstanding: 0,
    }));

    const rows: SemesterSppStudentRow[] = relevantStudents.map((st) => {
      const tariff = activeSettings.length > 0 ? sppAmountForStudent(st, activeSettings) : null;
      let paidCount = 0;
      let partialCount = 0;
      let unpaidCount = 0;
      let notGeneratedCount = 0;
      let totalAmount = 0;
      let totalPaid = 0;
      let totalRemaining = 0;

      const months: SemesterSppCell[] = sem.months.map((m, idx) => {
        const pk = `${m.year}-${m.month}`;
        const inv = invoiceMap.get(`${st.id}|${pk}`);
        const mt = monthlyTotals[idx]!;

        if (!inv) {
          notGeneratedCount += 1;
          mt.notGeneratedCount += 1;
          return {
            year: m.year,
            month: m.month,
            status: "not_generated",
            invoice_id: null,
            amount: tariff ?? 0,
            paid_amount: 0,
            remaining: 0,
          };
        }

        const amount = Number(inv.amount ?? 0);
        const paid = Math.min(amount, Number(inv.paid_amount ?? 0));
        const remaining = Math.max(0, amount - paid);
        const status: SemesterSppCellStatus =
          inv.status === "paid" || remaining === 0 ? "paid" : paid > 0 ? "partial" : "unpaid";

        totalAmount += amount;
        totalPaid += paid;
        totalRemaining += remaining;
        mt.collected += paid;
        mt.outstanding += remaining;

        if (status === "paid") {
          paidCount += 1;
          mt.paidCount += 1;
        } else if (status === "partial") {
          partialCount += 1;
          mt.partialCount += 1;
        } else {
          unpaidCount += 1;
          mt.unpaidCount += 1;
        }

        return {
          year: m.year,
          month: m.month,
          status,
          invoice_id: inv.id,
          amount,
          paid_amount: paid,
          remaining,
        };
      });

      const overallStatus: SemesterSppStudentRow["overallStatus"] =
        paidCount === sem.months.length
          ? "paid"
          : unpaidCount === 0 && partialCount === 0
            ? "none"
            : paidCount > 0 || partialCount > 0
              ? "partial"
              : "unpaid";

      return {
        student_id: st.id,
        nis: st.nis,
        full_name: st.full_name,
        class_name: st.class_name,
        grade_level: st.grade_level,
        student_status: st.status,
        tariff,
        months,
        paidCount,
        partialCount,
        unpaidCount,
        notGeneratedCount,
        totalAmount,
        totalPaid,
        totalRemaining,
        overallStatus,
      };
    });

    const classes = Array.from(
      new Set(rows.map((r) => r.class_name?.trim()).filter((c): c is string => Boolean(c))),
    ).sort((a, b) => a.localeCompare(b, "id"));

    const fullyPaidStudents = rows.filter((r) => r.overallStatus === "paid").length;
    const withUnpaidStudents = rows.filter((r) => r.unpaidCount > 0 || r.partialCount > 0).length;
    const notGeneratedStudents = rows.filter((r) => r.overallStatus === "none").length;
    const totalBilled = rows.reduce((s, r) => s + r.totalAmount, 0);
    const totalCollected = rows.reduce((s, r) => s + r.totalPaid, 0);
    const totalOutstanding = rows.reduce((s, r) => s + r.totalRemaining, 0);

    return {
      semester: {
        key: sem.key,
        label: sem.label,
        startYear: sem.startYear,
        type: sem.type,
        months: monthMeta,
      },
      school: {
        name: schoolRow?.name ?? "Pesantren Tahfidz Qur'an dan Digital Ar-Rahman",
        short_name: schoolRow?.short_name ?? "Ar-Rahman",
        address: schoolRow?.address ?? null,
        phone: schoolRow?.phone ?? null,
        tagline: schoolRow?.tagline ?? null,
      },
      classes,
      rows,
      summary: {
        totalStudents: rows.length,
        fullyPaidStudents,
        withUnpaidStudents,
        notGeneratedStudents,
        totalBilled,
        totalCollected,
        totalOutstanding,
        monthlyTotals,
      },
    };
  });
