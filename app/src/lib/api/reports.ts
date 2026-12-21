import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { events, expenses, invoices, payments, schoolSettings } from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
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
