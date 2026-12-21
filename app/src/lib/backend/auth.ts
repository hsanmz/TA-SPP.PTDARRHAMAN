import { AsyncLocalStorage } from "node:async_hooks";
import { getRequest } from "@tanstack/react-start/server";
import { and, eq, gt, ne } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { sessions, userRoles, users, type AppRole } from "../../../drizzle/schema";
import { randomToken, sha256Hex } from "./crypto";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export const testAuthStorage = new AsyncLocalStorage<{ token: string | null }>();

export function setTestAuthToken<T>(token: string | null, fn: () => T): T {
  return testAuthStorage.run({ token }, fn);
}

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  phone: string | null;
  email: string | null;
  roles: AppRole[];
  role: AppRole | null;
  isAdmin: boolean;
  isSuperadmin: boolean;
}

export async function createSession(userId: string): Promise<string> {
  const token = randomToken();
  await db.insert(sessions).values({
    user_id: userId,
    token_hash: await sha256Hex(token),
    expires_at: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

export async function destroySession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.token_hash, await sha256Hex(token)));
}

/**
 * Cabut semua sesi milik user kecuali sesi yang sedang dipakai. Dipanggil setelah
 * kata sandi berubah agar perangkat lain yang masih login otomatis ter-logout.
 */
export async function destroyOtherSessions(
  userId: string,
  keepToken: string | null,
): Promise<void> {
  if (!keepToken) {
    await db.delete(sessions).where(eq(sessions.user_id, userId));
    return;
  }
  const keepHash = await sha256Hex(keepToken);
  await db
    .delete(sessions)
    .where(and(eq(sessions.user_id, userId), ne(sessions.token_hash, keepHash)));
}

export async function resolveSession(token: string | null): Promise<AuthUser | null> {
  if (!token) return null;
  const rows = await db
    .select({
      sessionId: sessions.id,
      expiresAt: sessions.expires_at,
      user: {
        id: users.id,
        username: users.username,
        full_name: users.full_name,
        phone: users.phone,
        email: users.email,
        is_active: users.is_active,
      },
      role: userRoles.role,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.user_id, users.id))
    .leftJoin(userRoles, eq(users.id, userRoles.user_id))
    .where(eq(sessions.token_hash, await sha256Hex(token)))
    .all();

  if (rows.length === 0) return null;
  const first = rows[0]!;
  if (first.expiresAt.getTime() <= Date.now()) {
    await db.delete(sessions).where(eq(sessions.id, first.sessionId));
    return null;
  }
  if (!first.user.is_active) return null;

  const roleSet = new Set<AppRole>();
  for (const r of rows) {
    if (r.role) roleSet.add(r.role as AppRole);
  }
  return toAuthUser(first.user, Array.from(roleSet));
}

export function toAuthUser(
  user: Pick<typeof users.$inferSelect, "id" | "username" | "full_name" | "phone" | "email">,
  roleList: AppRole[] = [],
): AuthUser {
  const sorted = [...roleList].sort();
  const role = sorted.includes("superadmin")
    ? ("superadmin" as const)
    : sorted.includes("admin")
      ? ("admin" as const)
      : sorted.includes("parent")
        ? ("parent" as const)
        : null;
  return {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    phone: user.phone,
    email: user.email,
    roles: sorted,
    role,
    isAdmin: role === "admin" || role === "superadmin",
    isSuperadmin: role === "superadmin",
  };
}

export function getTokenFromRequest(): string | null {
  const testStore = testAuthStorage.getStore();
  if (testStore) return testStore.token;

  try {
    const request = getRequest();
    if (!request?.headers) return null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice(7).trim();
      if (token) return token;
    }
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader) {
      const match = cookieHeader.match(/(?:^|; )spp_session=([^;]*)/);
      if (match && match[1]) {
        return decodeURIComponent(match[1]).trim() || null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

async function requireUserInternal(required: AppRole[] | null): Promise<AuthUser> {
  const user = await resolveSession(getTokenFromRequest());
  if (!user) throw new Error("Unauthorized: sesi tidak valid atau sudah kedaluwarsa");
  if (required && required.length > 0 && (!user.role || !required.includes(user.role))) {
    throw new Error("Akses ditolak: Anda tidak memiliki izin.");
  }
  return user;
}

export function requireAuth(): Promise<AuthUser> {
  return requireUserInternal(null);
}

export function requireAdmin(): Promise<AuthUser> {
  return requireUserInternal(["admin", "superadmin"]);
}

export function requireSuperadmin(): Promise<AuthUser> {
  return requireUserInternal(["superadmin"]);
}

export function requireRoles(roles: AppRole[]): Promise<AuthUser> {
  return requireUserInternal(roles);
}

export async function fetchUserRoles(userId: string): Promise<AppRole[]> {
  const roles = await db.select().from(userRoles).where(eq(userRoles.user_id, userId)).all();
  return roles.map((r) => r.role as AppRole);
}

export async function hasActiveSession(token: string | null): Promise<boolean> {
  if (!token) return false;
  const row = await db
    .select({ expiresAt: sessions.expires_at })
    .from(sessions)
    .where(
      and(eq(sessions.token_hash, await sha256Hex(token)), gt(sessions.expires_at, new Date())),
    )
    .get();
  return Boolean(row);
}
