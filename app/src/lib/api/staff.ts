import { createServerFn } from "@tanstack/react-start";
import { inArray } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { userRoles, users } from "../../../drizzle/schema";
import { requireSuperadmin } from "@/lib/backend/auth";

export const listStaff = createServerFn({ method: "GET" }).handler(async () => {
  await requireSuperadmin();
  const roles = await db
    .select()
    .from(userRoles)
    .where(inArray(userRoles.role, ["admin", "superadmin"]))
    .all();
  if (roles.length === 0) return [];
  const ids = [...new Set(roles.map((r) => r.user_id))];
  const profiles = await db
    .select({
      id: users.id,
      username: users.username,
      full_name: users.full_name,
      phone: users.phone,
      email: users.email,
      is_active: users.is_active,
      last_login_at: users.last_login_at,
      created_at: users.created_at,
      updated_at: users.updated_at,
    })
    .from(users)
    .where(inArray(users.id, ids))
    .all();
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return roles
    .map((r) => {
      const profile = byId.get(r.user_id);
      return {
        user_id: r.user_id,
        role: r.role as "admin" | "superadmin",
        username: profile?.username ?? null,
        full_name: profile?.full_name ?? null,
        phone: profile?.phone ?? null,
        email: profile?.email ?? null,
        is_active: profile?.is_active ?? true,
        last_login_at: profile?.last_login_at ? profile.last_login_at.toISOString() : null,
        created_at: profile?.created_at ? profile.created_at.toISOString() : null,
        updated_at: profile?.updated_at ? profile.updated_at.toISOString() : null,
      };
    })
    .sort((a, b) =>
      a.role === b.role
        ? (a.username ?? "").localeCompare(b.username ?? "")
        : a.role < b.role
          ? -1
          : 1,
    );
});
