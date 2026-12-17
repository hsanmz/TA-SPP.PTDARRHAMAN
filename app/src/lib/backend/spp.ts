import { and, eq, isNull } from "drizzle-orm";
import { db, withTransaction } from "@/lib/db/client";
import { invoices, sppSettings, students } from "../../../drizzle/schema";
import { BULAN } from "@/lib/format";

type Student = typeof students.$inferSelect;
type SppSetting = typeof sppSettings.$inferSelect;

export function sppAmountForStudent(student: Student, settings: SppSetting[]): number | null {
  const classMatch = settings.find((s) => s.class_name && s.class_name === student.class_name);
  if (classMatch) return classMatch.amount;

  const gradeMatch = settings.find(
    (s) => s.class_name === null && s.grade_level !== null && s.grade_level === student.grade_level,
  );
  if (gradeMatch) return gradeMatch.amount;

  const general = settings.find((s) => s.class_name === null && s.grade_level === null);
  return general?.amount ?? null;
}

export async function generateSppForStudentPeriods(
  studentId: string,
  periods: { year: number; month: number }[],
): Promise<{ invoiceIds: string[]; created: number }> {
  const student = await db
    .select()
    .from(students)
    .where(and(eq(students.id, studentId), isNull(students.deleted_at)))
    .get();
  if (!student) throw new Error("Siswa tidak ditemukan.");
  if (periods.length === 0) return { invoiceIds: [], created: 0 };

  const settings = await db.select().from(sppSettings).where(eq(sppSettings.active, true)).all();
  if (settings.length === 0) {
    throw new Error("Belum ada nominal SPP aktif. Atur dulu di menu Pengaturan.");
  }
  const amount = sppAmountForStudent(student, settings);
  if (amount === null) {
    throw new Error(
      `Nominal SPP untuk ${student.full_name} belum diatur. Tambahkan tarif untuk kelas/tingkatnya di Pengaturan.`,
    );
  }

  const unique = [...new Map(periods.map((p) => [`${p.year}-${p.month}`, p])).values()].sort(
    (a, b) => a.year - b.year || a.month - b.month,
  );

  const invoiceIds: string[] = [];
  let created = 0;

  for (const period of unique) {
    const title = `SPP ${BULAN[period.month - 1]} ${period.year}`;
    const existing = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.student_id, student.id),
          eq(invoices.type, "spp"),
          eq(invoices.period_year, period.year),
          eq(invoices.period_month, period.month),
        ),
      )
      .get();

    if (existing) {
      invoiceIds.push(existing.id);
      continue;
    }

    const inserted = await db
      .insert(invoices)
      .values({
        student_id: student.id,
        type: "spp",
        title,
        period_month: period.month,
        period_year: period.year,
        amount,
        allow_installment: false,
      })
      .onConflictDoNothing()
      .returning({ id: invoices.id });

    if (inserted[0]) {
      invoiceIds.push(inserted[0].id);
      created += 1;
    } else {
      const fallback = await db
        .select({ id: invoices.id })
        .from(invoices)
        .where(
          and(
            eq(invoices.student_id, student.id),
            eq(invoices.type, "spp"),
            eq(invoices.period_year, period.year),
            eq(invoices.period_month, period.month),
          ),
        )
        .get();
      if (fallback) invoiceIds.push(fallback.id);
    }
  }

  return { invoiceIds, created };
}

export async function generateSppForPeriod(year: number, month: number): Promise<number> {
  const activeStudents = await db
    .select()
    .from(students)
    .where(and(eq(students.status, "active"), isNull(students.deleted_at)))
    .all();
  if (activeStudents.length === 0) return 0;

  const settings = await db.select().from(sppSettings).where(eq(sppSettings.active, true)).all();
  if (settings.length === 0) {
    throw new Error("Belum ada nominal SPP aktif. Atur dulu di menu Pengaturan.");
  }

  const title = `SPP ${BULAN[month - 1]} ${year}`;
  let created = 0;
  await withTransaction(async (tx) => {
    for (const student of activeStudents) {
      const amount = sppAmountForStudent(student, settings);
      if (amount === null) continue;
      const inserted = await tx
        .insert(invoices)
        .values({
          student_id: student.id,
          type: "spp",
          title,
          period_month: month,
          period_year: year,
          amount,
          allow_installment: false,
        })
        .onConflictDoNothing()
        .returning({ id: invoices.id });
      if (inserted.length > 0) created += 1;
    }
  });
  return created;
}
