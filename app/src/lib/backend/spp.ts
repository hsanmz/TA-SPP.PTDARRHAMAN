import { and, eq, inArray, isNull } from "drizzle-orm";
import { chunkArray, db, withTransaction } from "@/lib/db/client";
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
  if (periods.length === 0) return { invoiceIds: [], created: 0 };

  const [student, settings] = await Promise.all([
    db
      .select()
      .from(students)
      .where(and(eq(students.id, studentId), isNull(students.deleted_at)))
      .get(),
    db.select().from(sppSettings).where(eq(sppSettings.active, true)).all(),
  ]);

  if (!student) throw new Error("Siswa tidak ditemukan.");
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

  const years = Array.from(new Set(unique.map((p) => p.year)));
  const existingRows = await db
    .select({
      id: invoices.id,
      period_year: invoices.period_year,
      period_month: invoices.period_month,
    })
    .from(invoices)
    .where(
      and(
        eq(invoices.student_id, student.id),
        eq(invoices.type, "spp"),
        inArray(invoices.period_year, years),
      ),
    )
    .all();

  const existingByPeriod = new Map<string, string>();
  for (const row of existingRows) {
    if (row.period_year !== null && row.period_month !== null) {
      existingByPeriod.set(`${row.period_year}-${row.period_month}`, row.id);
    }
  }

  const missing = unique.filter((p) => !existingByPeriod.has(`${p.year}-${p.month}`));
  let created = 0;

  if (missing.length > 0) {
    for (const batch of chunkArray(missing, 9)) {
      const inserted = await db
        .insert(invoices)
        .values(
          batch.map((period) => ({
            student_id: student.id,
            type: "spp" as const,
            title: `SPP ${BULAN[period.month - 1]} ${period.year}`,
            period_month: period.month,
            period_year: period.year,
            amount,
            allow_installment: false,
          })),
        )
        .onConflictDoNothing()
        .returning({
          id: invoices.id,
          period_year: invoices.period_year,
          period_month: invoices.period_month,
        });

      for (const row of inserted) {
        if (row.period_year !== null && row.period_month !== null) {
          existingByPeriod.set(`${row.period_year}-${row.period_month}`, row.id);
          created += 1;
        }
      }
    }

    // Re-check any concurrent conflict misses
    if (created < missing.length) {
      const refetchRows = await db
        .select({
          id: invoices.id,
          period_year: invoices.period_year,
          period_month: invoices.period_month,
        })
        .from(invoices)
        .where(
          and(
            eq(invoices.student_id, student.id),
            eq(invoices.type, "spp"),
            inArray(invoices.period_year, years),
          ),
        )
        .all();
      for (const row of refetchRows) {
        if (row.period_year !== null && row.period_month !== null) {
          existingByPeriod.set(`${row.period_year}-${row.period_month}`, row.id);
        }
      }
    }
  }

  const invoiceIds: string[] = [];
  for (const period of unique) {
    const id = existingByPeriod.get(`${period.year}-${period.month}`);
    if (id) invoiceIds.push(id);
  }

  return { invoiceIds, created };
}

export async function generateSppForPeriod(year: number, month: number): Promise<number> {
  const [activeStudents, settings, existingRows] = await Promise.all([
    db
      .select()
      .from(students)
      .where(and(eq(students.status, "active"), isNull(students.deleted_at)))
      .all(),
    db.select().from(sppSettings).where(eq(sppSettings.active, true)).all(),
    db
      .select({ student_id: invoices.student_id })
      .from(invoices)
      .where(
        and(
          eq(invoices.type, "spp"),
          eq(invoices.period_year, year),
          eq(invoices.period_month, month),
        ),
      )
      .all(),
  ]);

  if (activeStudents.length === 0) return 0;
  if (settings.length === 0) {
    throw new Error("Belum ada nominal SPP aktif. Atur dulu di menu Pengaturan.");
  }

  const existingIds = new Set(existingRows.map((r) => r.student_id));
  const title = `SPP ${BULAN[month - 1]} ${year}`;

  const toInsert: Array<{
    student_id: string;
    type: "spp";
    title: string;
    period_month: number;
    period_year: number;
    amount: number;
    allow_installment: boolean;
  }> = [];

  for (const student of activeStudents) {
    if (existingIds.has(student.id)) continue;
    const amount = sppAmountForStudent(student, settings);
    if (amount === null) continue;
    toInsert.push({
      student_id: student.id,
      type: "spp",
      title,
      period_month: month,
      period_year: year,
      amount,
      allow_installment: false,
    });
  }

  if (toInsert.length === 0) return 0;

  let created = 0;
  await withTransaction(async (tx) => {
    for (const batch of chunkArray(toInsert, 10)) {
      const inserted = await tx
        .insert(invoices)
        .values(batch)
        .onConflictDoNothing()
        .returning({ id: invoices.id });
      created += inserted.length;
    }
  });
  return created;
}
