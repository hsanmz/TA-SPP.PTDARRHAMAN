import { createServerFn } from "@tanstack/react-start";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { sppSettings } from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
import { amountSchema } from "@/lib/backend/validation-schema";
import { academicYearLabel } from "@/lib/semester";

export const listSppSettings = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db.select().from(sppSettings).orderBy(desc(sppSettings.created_at)).all();
});

export const createSppSetting = createServerFn({ method: "POST" })
  .validator(
    z
      .object({
        amount: amountSchema,
        scope: z.enum(["all", "class", "grade"]),
        class_name: z.string().trim().max(50).nullable().optional(),
        grade_level: z.number().int().min(1).max(12).nullable().optional(),
      })
      .refine((value) => value.scope !== "class" || Boolean(value.class_name?.trim()), {
        message: "Nama kelas wajib diisi.",
        path: ["class_name"],
      })
      .refine((value) => value.scope !== "grade" || Boolean(value.grade_level), {
        message: "Tingkat wajib diisi.",
        path: ["grade_level"],
      }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    await db.insert(sppSettings).values({
      // Tahun ajaran diisi otomatis dari semester berjalan, bukan input admin.
      academic_year: academicYearLabel(),
      amount: data.amount,
      class_name: data.scope === "class" ? data.class_name?.trim() || null : null,
      grade_level: data.scope === "grade" ? (data.grade_level ?? null) : null,
      active: true,
    });
    return { ok: true };
  });

export const toggleSppSetting = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1), active: z.boolean() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    await db.update(sppSettings).set({ active: data.active }).where(eq(sppSettings.id, data.id));
    return { ok: true };
  });

export const deleteSppSetting = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    await db.delete(sppSettings).where(eq(sppSettings.id, data.id));
    return { ok: true };
  });
