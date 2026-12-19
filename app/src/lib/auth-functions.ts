import { createServerFn } from "@tanstack/react-start";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { parents, sessions, userRoles, users } from "../../drizzle/schema";
import {
  createSession,
  destroyOtherSessions,
  destroySession,
  getTokenFromRequest,
  requireAuth,
  requireSuperadmin,
  resolveSession,
  toAuthUser,
  type AuthUser,
} from "@/lib/backend/auth";
import { hashPassword, verifyPassword } from "@/lib/backend/crypto";
import {
  deliverCredentials,
  generateTempPassword,
  type DeliveryResult,
} from "@/lib/backend/delivery";
import {
  nameSchema,
  optionalEmailSchema,
  optionalPhoneSchema,
  usernameSchema,
} from "@/lib/backend/validation-schema";
import {
  MAX_EMAIL,
  isValidPhone,
  normalizePhone,
  USERNAME_MAX,
  USERNAME_MIN,
} from "@/lib/validation";
import type { AppRole } from "../../drizzle/schema";

export type { AuthUser } from "@/lib/backend/auth";

export interface CredentialResponse {
  ok: true;
  username: string;
  delivery: DeliveryResult;
  tempPassword?: string;
  saved?: {
    full_name: string;
    phone: string | null;
    email: string | null;
    role: "admin";
  };
}

export const toAuthEmail = (username: string) => `${username.toLowerCase()}@local.app`;

async function usernameTaken(username: string): Promise<boolean> {
  const row = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.username, username))
    .get();
  return Boolean(row);
}

async function linkParentAccount(userId: string, username: string): Promise<void> {
  const parent = await db
    .select({ id: parents.id })
    .from(parents)
    .where(and(eq(parents.username, username), isNull(parents.user_id)))
    .get();
  if (parent) {
    await db.update(parents).set({ user_id: userId }).where(eq(parents.id, parent.id));
  }
}

export interface SessionResult {
  user: AuthUser;
  token: string;
}

export const login = createServerFn({ method: "POST" })
  .validator(
    z.object({
      username: z.string().trim().min(1, "Username wajib diisi.").max(USERNAME_MAX),
      password: z.string().min(1, "Kata sandi wajib diisi.").max(72),
    }),
  )
  .handler(async ({ data }): Promise<SessionResult> => {
    const username = data.username
      .trim()
      .replace(/^['"]|['"]$/g, "")
      .toLowerCase();
    const password = data.password.trim().replace(/^['"]|['"]$/g, "");
    const user = await db.select().from(users).where(eq(users.username, username)).get();
    if (!user) throw new Error("Username tidak ditemukan.");
    if (!user.is_active) throw new Error("Akun dinonaktifkan. Hubungi administrator.");
    let ok = await verifyPassword(password, user.password_hash);
    if (!ok && password.endsWith(".")) {
      ok = await verifyPassword(password.slice(0, -1), user.password_hash);
    } else if (!ok && !password.endsWith(".")) {
      ok = await verifyPassword(password + ".", user.password_hash);
    }
    if (!ok) throw new Error("Kata sandi salah.");
    const roleRows = await db.select().from(userRoles).where(eq(userRoles.user_id, user.id)).all();
    const roles = roleRows.map((r) => r.role as AppRole);
    await db.update(users).set({ last_login_at: new Date() }).where(eq(users.id, user.id));
    const token = await createSession(user.id);
    return { user: toAuthUser(user, roles), token };
  });

export const me = createServerFn({ method: "GET" }).handler(async (): Promise<AuthUser | null> => {
  return resolveSession(getTokenFromRequest());
});

export const logout = createServerFn({ method: "POST" }).handler(async () => {
  const token = getTokenFromRequest();
  if (token) {
    await destroySession(token);
  }
  return { ok: true };
});

function adminUsernameBase(fullName: string): string {
  const base = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/[._]{2,}/g, ".")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, 24);
  if (base.length >= USERNAME_MIN) return base;
  return `admin.${Date.now().toString(36).slice(-5)}`;
}

async function uniqueAdminUsername(base: string): Promise<string> {
  let candidate = base.slice(0, USERNAME_MAX);
  let counter = 1;
  while (await usernameTaken(candidate)) {
    const suffix = String(counter++);
    candidate = `${base.slice(0, USERNAME_MAX - suffix.length - 1)}.${suffix}`;
  }
  return candidate;
}

export const createAdminUser = createServerFn({ method: "POST" })
  .validator(
    z.object({
      username: usernameSchema.optional().nullable(),
      full_name: nameSchema,
      phone: optionalPhoneSchema,
      email: optionalEmailSchema,
    }),
  )
  .handler(async ({ data }): Promise<CredentialResponse> => {
    await requireSuperadmin();
    const username = data.username?.trim()
      ? data.username.trim().toLowerCase()
      : await uniqueAdminUsername(adminUsernameBase(data.full_name));
    if (data.username?.trim() && (await usernameTaken(username))) {
      throw new Error("Username sudah dipakai.");
    }

    const password = generateTempPassword();
    const inserted = await db
      .insert(users)
      .values({
        username,
        full_name: data.full_name,
        phone: data.phone?.trim() ? normalizePhone(data.phone) : null,
        email: data.email?.trim() || null,
        password_hash: await hashPassword(password),
      })
      .returning();
    const newUser = inserted[0];
    if (!newUser) throw new Error("Gagal membuat akun.");

    await db.insert(userRoles).values({ user_id: newUser.id, role: "admin" });
    await linkParentAccount(newUser.id, username);

    const delivery = await deliverCredentials({
      fullName: newUser.full_name,
      username,
      password,
      phone: newUser.phone,
      email: newUser.email,
      roleLabel: "Admin",
    });

    return {
      ok: true,
      username,
      delivery,
      tempPassword: password,
      saved: {
        full_name: newUser.full_name,
        phone: newUser.phone,
        email: newUser.email,
        role: "admin",
      },
    };
  });

export const removeAdminUser = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const user = await requireSuperadmin();
    if (data.userId === user.id) throw new Error("Tidak bisa mencabut akses diri sendiri.");
    await db
      .delete(userRoles)
      .where(and(eq(userRoles.user_id, data.userId), eq(userRoles.role, "admin")));
    return { ok: true };
  });

export const resetAdminPassword = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().min(1) }))
  .handler(async ({ data }): Promise<CredentialResponse> => {
    const actor = await requireSuperadmin();
    if (data.userId === actor.id)
      throw new Error("Gunakan menu ganti kata sandi di profil Anda sendiri.");

    const target = await db.select().from(users).where(eq(users.id, data.userId)).get();
    if (!target) throw new Error("Pengguna tidak ditemukan.");

    const password = generateTempPassword();
    await db
      .update(users)
      .set({ password_hash: await hashPassword(password), updated_at: new Date() })
      .where(eq(users.id, target.id));
    await db.delete(sessions).where(eq(sessions.user_id, target.id));

    const delivery = await deliverCredentials({
      fullName: target.full_name,
      username: target.username,
      password,
      phone: target.phone,
      email: target.email,
      roleLabel: "Admin",
    });

    return {
      ok: true,
      username: target.username,
      delivery,
      tempPassword: password,
    };
  });

export const toggleStaffActive = createServerFn({ method: "POST" })
  .validator(z.object({ userId: z.string().min(1), active: z.boolean() }))
  .handler(async ({ data }) => {
    const user = await requireSuperadmin();
    if (data.userId === user.id) throw new Error("Tidak dapat menonaktifkan akun sendiri.");
    await db
      .update(users)
      .set({ is_active: data.active, updated_at: new Date() })
      .where(eq(users.id, data.userId));
    if (!data.active) {
      await db.delete(sessions).where(eq(sessions.user_id, data.userId));
    }
    return { ok: true, active: data.active };
  });

export const updateProfile = createServerFn({ method: "POST" })
  .validator(
    z.object({
      full_name: nameSchema.optional(),
      email: optionalEmailSchema,
      phone: optionalPhoneSchema,
      old_password: z.string().min(1).max(72).optional(),
      new_password: z.string().min(8, "Kata sandi baru minimal 8 karakter.").max(72).optional(),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireAuth();
    const row = await db.select().from(users).where(eq(users.id, user.id)).get();
    if (!row) throw new Error("Akun tidak ditemukan.");

    const updates: Record<string, unknown> = { updated_at: new Date() };

    if (data.full_name) {
      updates["full_name"] = data.full_name.trim();
    }
    if (data.email !== undefined) {
      updates["email"] = data.email?.trim() || null;
    }
    if (data.phone !== undefined) {
      updates["phone"] = data.phone?.trim() ? normalizePhone(data.phone) : null;
    }
    if (data.new_password) {
      if (!data.old_password) {
        throw new Error("Password lama wajib diisi untuk mengganti password.");
      }
      if (data.new_password === data.old_password) {
        throw new Error("Password baru harus berbeda dari password lama.");
      }
      const ok = await verifyPassword(data.old_password, row.password_hash);
      if (!ok) {
        throw new Error("Password lama salah.");
      }
      updates["password_hash"] = await hashPassword(data.new_password);
    }

    await db.update(users).set(updates).where(eq(users.id, user.id));
    if (data.full_name || data.email !== undefined || data.phone !== undefined) {
      const parentUpdates: Record<string, unknown> = {};
      if (data.full_name) parentUpdates["full_name"] = data.full_name.trim();
      if (data.email !== undefined) parentUpdates["email"] = data.email?.trim() || null;
      if (data.phone !== undefined) {
        parentUpdates["phone"] = data.phone?.trim() ? normalizePhone(data.phone) : "";
      }
      await db.update(parents).set(parentUpdates).where(eq(parents.user_id, user.id));
    }
    if (data.new_password) {
      await destroyOtherSessions(user.id, getTokenFromRequest());
    }
    return { ok: true };
  });

function maskPhone(phone: string): string {
  const clean = normalizePhone(phone);
  if (clean.length <= 6) return "***";
  return `+${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  return `${local[0] ?? "*"}***@${domain}`;
}

export const requestPasswordReset = createServerFn({ method: "POST" })
  .validator(
    z.object({
      username: z.string().trim().min(1, "Username wajib diisi.").max(USERNAME_MAX),
      contact: z.string().trim().min(5, "Nomor WhatsApp atau email wajib diisi.").max(MAX_EMAIL),
    }),
  )
  .handler(async ({ data }) => {
    const username = data.username.trim().toLowerCase();
    const contact = data.contact.trim();

    const user = await db.select().from(users).where(eq(users.username, username)).get();
    if (!user || !user.is_active) {
      throw new Error("Data akun tidak cocok atau tidak aktif.");
    }

    const isEmailInput = contact.includes("@");
    const emailMatches =
      isEmailInput && Boolean(user.email) && user.email!.toLowerCase() === contact.toLowerCase();
    const phoneMatches =
      !isEmailInput &&
      isValidPhone(contact) &&
      Boolean(user.phone) &&
      normalizePhone(contact) === normalizePhone(user.phone!);

    if (!emailMatches && !phoneMatches) {
      throw new Error("Data akun tidak cocok atau tidak aktif.");
    }

    const tempPassword = generateTempPassword();
    const delivery = await deliverCredentials({
      fullName: user.full_name,
      username: user.username,
      password: tempPassword,
      phone: phoneMatches ? user.phone : emailMatches ? null : user.phone,
      email: emailMatches ? user.email : null,
      roleLabel: "PayPTD",
    });

    if (!delivery.sent) {
      throw new Error(
        "Layanan pengiriman WhatsApp/Email otomatis belum aktif. Hubungi admin sekolah untuk reset kata sandi.",
      );
    }

    await db
      .update(users)
      .set({ password_hash: await hashPassword(tempPassword), updated_at: new Date() })
      .where(eq(users.id, user.id));
    await db.delete(sessions).where(eq(sessions.user_id, user.id));

    const maskedTarget =
      delivery.channel === "email" && user.email
        ? maskEmail(user.email)
        : user.phone
          ? maskPhone(user.phone)
          : "kontak terdaftar";

    return {
      ok: true as const,
      channel: delivery.channel,
      maskedTarget,
    };
  });
