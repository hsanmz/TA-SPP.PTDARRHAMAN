import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { me } from "@/lib/auth-functions";
import { getToken, setToken } from "@/lib/session";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const token = getToken();
    if (!token) throw redirect({ to: "/auth" });
    const user = await context.queryClient
      .ensureQueryData({
        queryKey: ["auth-me", token],
        queryFn: () => me(),
        staleTime: 5 * 60_000,
        gcTime: 15 * 60_000,
      })
      .catch(() => null);
    if (!user) {
      context.queryClient.removeQueries({ queryKey: ["auth-me"] });
      setToken(null);
      throw redirect({ to: "/auth" });
    }
    return { user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { user } = Route.useRouteContext();
  const role = user.role === "superadmin" ? "superadmin" : user.isAdmin ? "admin" : "parent";
  return (
    <AppShell role={role} user={user}>
      <Outlet />
    </AppShell>
  );
}
