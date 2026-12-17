import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, gte, isNull, lt, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { events, expenses, invoices, payments, schoolSettings } from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";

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
        .select()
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
