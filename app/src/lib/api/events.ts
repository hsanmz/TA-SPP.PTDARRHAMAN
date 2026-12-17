import { createServerFn } from "@tanstack/react-start";
import { desc, eq, inArray, isNull, and } from "drizzle-orm";
import { z } from "zod";
import { chunkArray, db, withTransaction } from "@/lib/db/client";
import { events, invoices, students } from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";

export const listEvents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select()
    .from(events)
    .where(isNull(events.deleted_at))
    .orderBy(desc(events.created_at))
    .all();
});

function addMonths(date: string, months: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export const createEvent = createServerFn({ method: "POST" })
  .validator(
    z.object({
      name: z.string().min(1).max(200),
      description: z.string().max(500).nullable().optional(),
      total_amount: z.number().int().positive(),
      deadline: z.string().nullable().optional(),
      target: z.enum(["all", "class"]).default("all"),
      class_name: z.string().nullable().optional(),
      class_names: z.array(z.string()).optional(),
      allow_installment: z.boolean().default(true),
      min_installment: z.number().int().positive().nullable().optional(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const classFilter =
      data.target === "all"
        ? undefined
        : data.class_names && data.class_names.length > 0
          ? inArray(students.class_name, data.class_names)
          : eq(students.class_name, data.class_name ?? "");
    const targets = await db
      .select()
      .from(students)
      .where(and(eq(students.status, "active"), isNull(students.deleted_at), classFilter))
      .all();
    if (targets.length === 0) throw new Error("Tidak ada siswa yang jadi target");
    const grace = data.deadline ? addMonths(data.deadline, 3) : null;
    const minInst =
      data.allow_installment && data.min_installment && data.min_installment > 0
        ? data.min_installment
        : null;
    return withTransaction(async (tx) => {
      const inserted = await tx
        .insert(events)
        .values({
          name: data.name.trim(),
          description: data.description?.trim() || null,
          total_amount: data.total_amount,
          deadline: data.deadline || null,
          allow_installment: data.allow_installment,
          min_installment: minInst,
          grace_months: 3,
        })
        .returning();
      const eventRow = inserted[0];
      if (!eventRow) throw new Error("Gagal membuat event.");
      const eventId = eventRow.id;
      for (const batch of chunkArray(targets, 5)) {
        await tx
          .insert(invoices)
          .values(
            batch.map((s) => ({
              student_id: s.id,
              type: "event" as const,
              title: data.name.trim(),
              description: data.description?.trim() || null,
              event_id: eventId,
              amount: data.total_amount,
              allow_installment: data.allow_installment,
              min_installment: minInst,
              grace_until: grace,
              due_date: data.deadline || null,
            })),
          )
          .onConflictDoNothing();
      }
      return { count: targets.length, eventId };
    });
  });
