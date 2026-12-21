import { createServerFn } from "@tanstack/react-start";
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { chunkArray, db, withTransaction } from "@/lib/db/client";
import {
  parentStudents,
  parents,
  payments,
  sessions,
  students,
  userRoles,
  users,
} from "../../../drizzle/schema";
import { requireAdmin } from "@/lib/backend/auth";
import { hashPassword } from "@/lib/backend/crypto";
import {
  deliverCredentials,
  generateTempPassword,
  type DeliveryResult,
} from "@/lib/backend/delivery";
import {
  nameSchema,
  optionalEmailSchema,
  optionalPhoneSchema,
  optionalText,
  usernameSchema,
} from "@/lib/backend/validation-schema";
import { MAX_ADDRESS, normalizePhone, USERNAME_MAX, USERNAME_MIN } from "@/lib/validation";

export interface ParentCredentialResponse {
  ok: true;
  parentId: string;
  username: string;
  delivery: DeliveryResult;
  tempPassword?: string;
  saved?: {
    full_name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    student_ids: string[];
  };
}

async function usernameTaken(username: string): Promise<boolean> {
  const row = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .get();
  return Boolean(row);
}

function usernameBase(fullName: string): string {
  const base = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/[._]{2,}/g, ".")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 24);
  if (base.length >= USERNAME_MIN) return base;
  return `wali.${Date.now().toString(36).slice(-5)}`;
}

async function uniqueUsername(base: string): Promise<string> {
  let candidate = base.slice(0, USERNAME_MAX);
  let counter = 1;
  while (await usernameTaken(candidate)) {
    const suffix = String(counter++);
    candidate = `${base.slice(0, USERNAME_MAX - suffix.length - 1)}.${suffix}`;
  }
  return candidate;
}

async function assertStudentsExist(studentIds: string[]): Promise<string[]> {
  const ids = [...new Set(studentIds)];
  if (ids.length === 0) throw new Error("Pilih minimal satu siswa untuk dihubungkan.");
  const found = (
    await Promise.all(
      chunkArray(ids, 50).map((batch) =>
        db
          .select({ id: students.id })
          .from(students)
          .where(and(inArray(students.id, batch), isNull(students.deleted_at)))
          .all(),
      ),
    )
  ).flat();
  if (found.length !== ids.length) {
    throw new Error("Ada siswa yang tidak ditemukan atau sudah dihapus.");
  }
  return ids;
}

export const listParents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db
    .select({
      id: parents.id,
      user_id: parents.user_id,
      username: parents.username,
      full_name: parents.full_name,
      phone: parents.phone,
      email: parents.email,
      address: parents.address,
      deleted_at: parents.deleted_at,
      created_at: parents.created_at,
      user_is_active: users.is_active,
    })
    .from(parents)
    .leftJoin(users, eq(parents.user_id, users.id))
    .where(isNull(parents.deleted_at))
    .orderBy(parents.full_name)
    .all();
});

export const listParentStudents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  return db.select().from(parentStudents).orderBy(parentStudents.id).all();
});

export const listParentsPortalData = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const [parentRows, studentRows, linkRows] = await Promise.all([
    db
      .select({
        id: parents.id,
        user_id: parents.user_id,
        username: parents.username,
        full_name: parents.full_name,
        phone: parents.phone,
        email: parents.email,
        address: parents.address,
        deleted_at: parents.deleted_at,
        created_at: parents.created_at,
        user_is_active: users.is_active,
      })
      .from(parents)
      .leftJoin(users, eq(parents.user_id, users.id))
      .where(isNull(parents.deleted_at))
      .orderBy(parents.full_name)
      .all(),
    db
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
      .all(),
    db.select().from(parentStudents).orderBy(parentStudents.id).all(),
  ]);
  return { parents: parentRows, students: studentRows, links: linkRows };
});

export const createParent = createServerFn({ method: "POST" })
  .validator(
    z.object({
      full_name: nameSchema,
      phone: optionalPhoneSchema,
      email: optionalEmailSchema,
      address: optionalText(MAX_ADDRESS),
      username: usernameSchema.optional().nullable(),
      student_ids: z.array(z.string().min(1)).min(1, "Pilih minimal satu siswa untuk dihubungkan."),
    }),
  )
  .handler(async ({ data }): Promise<ParentCredentialResponse> => {
    await requireAdmin();
    const studentIds = await assertStudentsExist(data.student_ids);

    const username = data.username
      ? data.username.toLowerCase()
      : await uniqueUsername(usernameBase(data.full_name));
    if (data.username && (await usernameTaken(username))) {
      throw new Error("Username sudah dipakai.");
    }

    const password = generateTempPassword();
    const phone = data.phone?.trim() ? normalizePhone(data.phone) : "";
    const email = data.email?.trim() || null;

    const created = await withTransaction(async (tx) => {
      const insertedUser = await tx
        .insert(users)
        .values({
          username,
          full_name: data.full_name,
          phone: phone || null,
          email,
          password_hash: await hashPassword(password),
        })
        .returning();
      const account = insertedUser[0];
      if (!account) throw new Error("Gagal membuat akun wali.");

      await tx.insert(userRoles).values({ user_id: account.id, role: "parent" });

      const insertedParent = await tx
        .insert(parents)
        .values({
          user_id: account.id,
          username,
          full_name: data.full_name,
          phone,
          email,
          address: data.address?.trim() || null,
        })
        .returning();
      const parent = insertedParent[0];
      if (!parent) throw new Error("Gagal menyimpan data wali.");

      for (const batch of chunkArray(studentIds, 20)) {
        await tx
          .insert(parentStudents)
          .values(batch.map((studentId) => ({ parent_id: parent.id, student_id: studentId })));
      }

      return { parentId: parent.id, fullName: account.full_name };
    });

    const delivery = await deliverCredentials({
      fullName: created.fullName,
      username,
      password,
      phone,
      email,
      roleLabel: "Wali Santri",
    });

    return {
      ok: true,
      parentId: created.parentId,
      username,
      delivery,
      tempPassword: password,
      saved: {
        full_name: created.fullName,
        phone: phone || null,
        email,
        address: data.address?.trim() || null,
        student_ids: studentIds,
      },
    };
  });

export const updateParent = createServerFn({ method: "POST" })
  .validator(
    z.object({
      id: z.string().min(1),
      full_name: nameSchema,
      phone: optionalPhoneSchema,
      email: optionalEmailSchema,
      address: optionalText(MAX_ADDRESS),
    }),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const existing = await db
      .select()
      .from(parents)
      .where(and(eq(parents.id, data.id), isNull(parents.deleted_at)))
      .get();
    if (!existing) throw new Error("Data orang tua tidak ditemukan.");

    const phone = data.phone?.trim() ? normalizePhone(data.phone) : "";
    const email = data.email?.trim() || null;
    const address = data.address?.trim() || null;

    await withTransaction(async (tx) => {
      await tx
        .update(parents)
        .set({
          full_name: data.full_name.trim(),
          phone,
          email,
          address,
        })
        .where(eq(parents.id, existing.id));

      if (existing.user_id) {
        await tx
          .update(users)
          .set({
            full_name: data.full_name.trim(),
            phone: phone || null,
            email,
            updated_at: new Date(),
          })
          .where(eq(users.id, existing.user_id));
      }
    });

    return { ok: true };
  });

export const resetParentPassword = createServerFn({ method: "POST" })
  .validator(z.object({ parentId: z.string().min(1) }))
  .handler(async ({ data }): Promise<ParentCredentialResponse> => {
    await requireAdmin();
    const parent = await db
      .select()
      .from(parents)
      .where(and(eq(parents.id, data.parentId), isNull(parents.deleted_at)))
      .get();
    if (!parent) throw new Error("Data wali tidak ditemukan.");
    if (!parent.user_id) throw new Error("Wali ini belum memiliki akun login.");

    const account = await db.select().from(users).where(eq(users.id, parent.user_id)).get();
    if (!account) throw new Error("Akun login wali tidak ditemukan.");

    const password = generateTempPassword();
    await db
      .update(users)
      .set({ password_hash: await hashPassword(password), updated_at: new Date() })
      .where(eq(users.id, account.id));
    await db.delete(sessions).where(eq(sessions.user_id, account.id));

    const delivery = await deliverCredentials({
      fullName: parent.full_name,
      username: account.username,
      password,
      phone: parent.phone || account.phone,
      email: parent.email || account.email,
      roleLabel: "Wali Santri",
    });

    return {
      ok: true,
      parentId: parent.id,
      username: account.username,
      delivery,
      ...(delivery.sent ? {} : { tempPassword: password }),
    };
  });

export const addParentStudentLink = createServerFn({ method: "POST" })
  .validator(z.object({ parentId: z.string().min(1), studentId: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    await assertStudentsExist([data.studentId]);
    const exists = await db
      .select()
      .from(parentStudents)
      .where(
        and(
          eq(parentStudents.parent_id, data.parentId),
          eq(parentStudents.student_id, data.studentId),
        ),
      )
      .get();
    if (exists) throw new Error("Hubungan sudah ada.");
    await db
      .insert(parentStudents)
      .values({ parent_id: data.parentId, student_id: data.studentId });
    return { ok: true };
  });

export const removeParentStudentLink = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    await db.delete(parentStudents).where(eq(parentStudents.id, data.id));
    return { ok: true };
  });

export const listArchivedParents = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const rows = await db
    .select({
      id: parents.id,
      user_id: parents.user_id,
      username: parents.username,
      full_name: parents.full_name,
      phone: parents.phone,
      email: parents.email,
      address: parents.address,
      deleted_at: parents.deleted_at,
      created_at: parents.created_at,
    })
    .from(parents)
    .where(isNotNull(parents.deleted_at))
    .orderBy(desc(parents.deleted_at))
    .all();

  if (rows.length === 0) return [];
  const parentIds = rows.map((r) => r.id);
  const links = (
    await Promise.all(
      chunkArray(parentIds, 50).map((batch) =>
        db
          .select({
            parent_id: parentStudents.parent_id,
            student_id: students.id,
            full_name: students.full_name,
            nis: students.nis,
            class_name: students.class_name,
          })
          .from(parentStudents)
          .innerJoin(students, eq(parentStudents.student_id, students.id))
          .where(inArray(parentStudents.parent_id, batch))
          .all(),
      ),
    )
  ).flat();

  const studentMap = new Map<
    string,
    Array<{ id: string; full_name: string; nis: string; class_name: string | null }>
  >();
  for (const l of links) {
    const list = studentMap.get(l.parent_id) ?? [];
    list.push({
      id: l.student_id,
      full_name: l.full_name,
      nis: l.nis,
      class_name: l.class_name,
    });
    studentMap.set(l.parent_id, list);
  }

  return rows.map((r) => ({
    ...r,
    students: studentMap.get(r.id) ?? [],
  }));
});

export const restoreParent = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const parent = await db
      .select()
      .from(parents)
      .where(and(eq(parents.id, data.id), isNotNull(parents.deleted_at)))
      .get();
    if (!parent) throw new Error("Data arsip orang tua tidak ditemukan.");

    await withTransaction(async (tx) => {
      await tx.update(parents).set({ deleted_at: null }).where(eq(parents.id, parent.id));
      if (parent.user_id) {
        await tx
          .update(users)
          .set({ is_active: true, updated_at: new Date() })
          .where(eq(users.id, parent.user_id));
      }
    });
    return { ok: true };
  });

export const deleteParent = createServerFn({ method: "POST" })
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const parent = await db.select().from(parents).where(eq(parents.id, data.id)).get();
    if (!parent) throw new Error("Data wali tidak ditemukan.");

    // Aturan disamakan dengan siswa: jika terhubung ke santri yang sudah punya kuitansi sah (confirmed)
    // atau transaksi dibatalkan (voided), lakukan soft delete ke Arsip.
    const links = await db
      .select({ student_id: parentStudents.student_id })
      .from(parentStudents)
      .where(eq(parentStudents.parent_id, data.id))
      .all();
    const studentIds = links.map((l) => l.student_id);

    const payCount =
      studentIds.length > 0
        ? (
            await Promise.all(
              chunkArray(studentIds, 50).map((batch) =>
                db
                  .select({ n: sql<number>`count(*)` })
                  .from(payments)
                  .where(
                    and(
                      inArray(payments.student_id, batch),
                      isNull(payments.deleted_at),
                      or(
                        and(eq(payments.status, "confirmed"), isNotNull(payments.receipt_number)),
                        eq(payments.status, "voided"),
                      ),
                    ),
                  )
                  .get(),
              ),
            )
          ).reduce((sum, row) => sum + (row?.n ?? 0), 0)
        : 0;

    if (payCount > 0) {
      await withTransaction(async (tx) => {
        await tx.update(parents).set({ deleted_at: new Date() }).where(eq(parents.id, data.id));
        if (parent.user_id) {
          await tx
            .update(users)
            .set({ is_active: false, updated_at: new Date() })
            .where(eq(users.id, parent.user_id));
          await tx.delete(sessions).where(eq(sessions.user_id, parent.user_id));
        }
      });
      return { ok: true, deleted: false };
    }

    await withTransaction(async (tx) => {
      await tx.delete(parentStudents).where(eq(parentStudents.parent_id, data.id));
      await tx.delete(parents).where(eq(parents.id, data.id));
      if (parent.user_id) {
        await tx.delete(sessions).where(eq(sessions.user_id, parent.user_id));
        await tx.delete(userRoles).where(eq(userRoles.user_id, parent.user_id));
        await tx.delete(users).where(eq(users.id, parent.user_id));
      }
    });
    return { ok: true, deleted: true };
  });

export const toggleParentUserActive = createServerFn({ method: "POST" })
  .validator(z.object({ parentId: z.string().min(1), active: z.boolean() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const parent = await db.select().from(parents).where(eq(parents.id, data.parentId)).get();
    if (!parent) throw new Error("Data orang tua tidak ditemukan.");
    if (!parent.user_id) throw new Error("Wali ini belum memiliki akun login terhubung.");

    await db
      .update(users)
      .set({ is_active: data.active, updated_at: new Date() })
      .where(eq(users.id, parent.user_id));

    if (!data.active) {
      await db.delete(sessions).where(eq(sessions.user_id, parent.user_id));
    }
    return { ok: true, active: data.active };
  });

export const linkParentAccount = createServerFn({ method: "POST" })
  .validator(z.object({ parentId: z.string().min(1), username: usernameSchema }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const username = data.username.toLowerCase();
    const account = await db.select().from(users).where(eq(users.username, username)).get();
    if (!account) throw new Error("Username tidak ditemukan.");
    const parent = await db.select().from(parents).where(eq(parents.id, data.parentId)).get();
    if (!parent) throw new Error("Orang tua tidak ditemukan.");
    await db
      .update(parents)
      .set({ user_id: account.id, username })
      .where(eq(parents.id, data.parentId));

    const hasParentRole = await db
      .select()
      .from(userRoles)
      .where(and(eq(userRoles.user_id, account.id), eq(userRoles.role, "parent")))
      .get();
    if (!hasParentRole) {
      await db.insert(userRoles).values({ user_id: account.id, role: "parent" });
    }
    return { ok: true, username: account.username };
  });
