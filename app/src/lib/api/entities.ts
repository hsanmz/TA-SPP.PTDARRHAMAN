import { createServerFn } from "@tanstack/react-start";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { billCategories } from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
import { amountSchema } from "@/lib/backend/validation-schema";

export const listBillCategories = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db.select().from(billCategories).orderBy(asc(billCategories.code)).all();
});

export const saveBillCategory = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().optional(),
      code: z
        .string()
        .trim()
        .min(1, "Kode wajib diisi.")
        .max(20, "Kode maksimal 20 karakter.")
        .regex(
          /^[A-Za-z0-9._-]+$/,
          "Kode hanya boleh huruf, angka, titik, garis bawah, atau strip.",
        ),
      name: z.string().trim().min(1, "Nama wajib diisi.").max(100, "Nama maksimal 100 karakter."),
      default_amount: amountSchema.nullable().optional(),
      is_active: z.boolean(),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const values = {
      code: data.code.trim().toUpperCase(),
      name: data.name.trim(),
      default_amount: data.default_amount ?? null,
      is_active: data.is_active,
    };
    if (data.id) {
      await db.update(billCategories).set(values).where(eq(billCategories.id, data.id));
    } else {
      const exists = await db
        .select({ id: billCategories.id })
        .from(billCategories)
        .where(eq(billCategories.code, values.code))
        .get();
      if (exists) throw new Error("Kode kategori sudah dipakai.");
      await db.insert(billCategories).values(values);
    }
    return { ok: true };
  });

export const deleteBillCategory = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    await db.delete(billCategories).where(eq(billCategories.id, data.id));
    return { ok: true };
  });
