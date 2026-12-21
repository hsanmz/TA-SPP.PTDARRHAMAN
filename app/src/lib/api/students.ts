import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { chunkArray, db, withTransaction } from "@/lib/db/client";
import { invoices, payments, students } from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
import { nameSchema, optionalPhoneSchema } from "@/lib/backend/validation-schema";
import { normalizePhone } from "@/lib/validation";

export const studentPayload = z.object({
  id: z.string().optional(),
  nis: z
    .string()
    .trim()
    .min(3, "NIS minimal 3 karakter.")
    .max(20, "NIS maksimal 20 karakter.")
    .regex(/^[A-Za-z0-9.-]+$/, "NIS hanya boleh berisi angka, huruf, titik, atau strip."),
  full_name: nameSchema,
  gender: z.enum(["L", "P"]).nullable().optional(),
  class_name: z.string().trim().max(50).nullable().optional(),
  grade_level: z
    .number()
    .int()
    .min(1, "Tingkat minimal 1.")
    .max(12, "Tingkat maksimal 12.")
    .nullable()
    .optional(),
  cohort: z
    .string()
    .trim()
    .regex(/^\d{4}$/, "Tahun angkatan harus 4 digit angka.")
    .nullable()
    .optional(),
  status: z.enum(["active", "graduated", "inactive"]),
  guardian_phone: optionalPhoneSchema,
});

export const listStudents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select()
    .from(students)
    .where(isNull(students.deleted_at))
    .orderBy(students.full_name)
    .all();
});

export const listArchivedStudents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select()
    .from(students)
    .where(isNotNull(students.deleted_at))
    .orderBy(desc(students.deleted_at))
    .all();
});

export const getArchivedStudentDetail = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const student = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.id), isNotNull(students.deleted_at)))
      .get();
    if (!student) throw new Error("Data arsip siswa tidak ditemukan.");

    const [studentInvoices, studentPayments] = await Promise.all([
      db
        .select()
        .from(invoices)
        .where(eq(invoices.student_id, student.id))
        .orderBy(desc(invoices.created_at))
        .all(),
      db
        .select()
        .from(payments)
        .where(and(eq(payments.student_id, student.id), isNull(payments.deleted_at)))
        .orderBy(desc(payments.created_at))
        .all(),
    ]);

    return {
      student,
      invoices: studentInvoices,
      payments: studentPayments,
    };
  });

export const restoreStudent = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const student = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.id), isNotNull(students.deleted_at)))
      .get();
    if (!student) throw new Error("Data arsip siswa tidak ditemukan.");
    await db
      .update(students)
      .set({ deleted_at: null, deleted_by: null, status: "active" })
      .where(eq(students.id, student.id));
    return { ok: true };
  });

export const getStudent = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const row = await db
      .select()
      .from(students)
      .where(and(eq(students.id, data.id), isNull(students.deleted_at)))
      .get();
    if (!row) throw new Error("Siswa tidak ditemukan.");
    return row;
  });

export const listStudentsMin = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select({
      id: students.id,
      nis: students.nis,
      full_name: students.full_name,
      class_name: students.class_name,
      status: students.status,
    })
    .from(students)
    .where(isNull(students.deleted_at))
    .orderBy(students.full_name)
    .all();
});

export const saveStudent = createServerFn({ method: "POST" })
  .validator(studentPayload)
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    const values = {
      nis: data.nis.trim(),
      full_name: data.full_name.trim(),
      gender: data.gender || null,
      class_name: data.class_name || null,
      grade_level: data.grade_level ?? null,
      cohort: data.cohort || null,
      status: data.status,
      guardian_phone: data.guardian_phone ? normalizePhone(data.guardian_phone) : null,
    };
    if (data.id) {
      const exists = await db
        .select({ id: students.id })
        .from(students)
        .where(
          and(eq(students.nis, values.nis), ne(students.id, data.id), isNull(students.deleted_at)),
        )
        .get();
      if (exists) throw new Error("NIS sudah dipakai siswa lain.");
      await db.update(students).set(values).where(eq(students.id, data.id));
    } else {
      const exists = await db.select().from(students).where(eq(students.nis, values.nis)).get();
      if (exists) throw new Error("NIS sudah dipakai.");
      const studentId = crypto.randomUUID();
      await db.insert(students).values({ id: studentId, ...values });
    }
    return { ok: true };
  });

export const archiveStudent = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireAdmin();
    // Soft delete ke arsip hanya jika santri sudah punya kuitansi sah (confirmed) atau transaksi dibatalkan (voided).
    const payRow = await db
      .select({ n: sql<number>`count(*)` })
      .from(payments)
      .where(
        and(
          eq(payments.student_id, data.id),
          isNull(payments.deleted_at),
          or(
            and(eq(payments.status, "confirmed"), isNotNull(payments.receipt_number)),
            eq(payments.status, "voided"),
          ),
        ),
      )
      .get();
    if ((payRow?.n ?? 0) === 0) {
      await withTransaction(async (tx) => {
        // Bersihkan pembayaran non-kuitansi (pending/rejected/terhapus) agar tidak terkena FK RESTRICT
        await tx.delete(payments).where(eq(payments.student_id, data.id));
        await tx.delete(students).where(eq(students.id, data.id));
      });
      return { ok: true, deleted: true };
    }
    await db
      .update(students)
      .set({ deleted_at: new Date(), deleted_by: user.id, status: "inactive" })
      .where(eq(students.id, data.id));
    return { ok: true, deleted: false };
  });

export const importStudents = createServerFn({ method: "POST" })
  .validator(z.array(studentPayload))
  .handler(async ({ data }) => {
    await requireAdmin();
    if (data.length === 0) return { imported: 0 };

    const normalized = data.map((row) => ({
      nis: row.nis.trim(),
      full_name: row.full_name.trim(),
      gender: row.gender || null,
      class_name: row.class_name || null,
      grade_level: row.grade_level ?? null,
      cohort: row.cohort || null,
      status: row.status,
      guardian_phone: row.guardian_phone ? normalizePhone(row.guardian_phone) : null,
    }));

    const nisList = Array.from(new Set(normalized.map((r) => r.nis)));
    const existingRows = (
      await Promise.all(
        chunkArray(nisList, 50).map((batch) =>
          db
            .select({ id: students.id, nis: students.nis })
            .from(students)
            .where(inArray(students.nis, batch))
            .all(),
        ),
      )
    ).flat();
    const existingByNis = new Map(existingRows.map((r) => [r.nis, r.id]));

    const toInsert: Array<{ id: string } & (typeof normalized)[number]> = [];
    const toUpdate: Array<{ id: string; values: (typeof normalized)[number] }> = [];
    const seenNewNis = new Set<string>();

    for (const values of normalized) {
      const existingId = existingByNis.get(values.nis);
      if (existingId) {
        toUpdate.push({ id: existingId, values });
      } else if (!seenNewNis.has(values.nis)) {
        seenNewNis.add(values.nis);
        toInsert.push({ id: crypto.randomUUID(), ...values });
      }
    }

    await withTransaction(async (tx) => {
      for (const batch of chunkArray(toInsert, 10)) {
        await tx.insert(students).values(batch);
      }
      for (const item of toUpdate) {
        await tx.update(students).set(item.values).where(eq(students.id, item.id));
      }
    });

    return { imported: normalized.length };
  });
