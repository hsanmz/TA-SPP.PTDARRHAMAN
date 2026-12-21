import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ParentBerandaView } from "@/components/parent/ParentBerandaView";
import { adminDashboardData, parentDashboard } from "@/lib/api/dashboard";
import { currentSemester } from "@/lib/semester";
import { useAuth } from "@/lib/useAuth";
import { PageLoader } from "@/components/ui/page-loader";

const AdminBerandaView = lazy(() =>
  import("@/components/admin/AdminBerandaView").then((m) => ({
    default: m.AdminBerandaView,
  })),
);

export const Route = createFileRoute("/_authenticated/beranda")({
  ssr: false,
  loader: ({ context }) => {
    const user = context.user;
    if (!user) return;
    if (user.isAdmin) {
      const semester = currentSemester();
      void context.queryClient.prefetchQuery({
        queryKey: ["beranda-admin", "semester", semester.key, user.id],
        queryFn: () =>
          adminDashboardData({
            data: { from: semester.from, to: semester.to, all: false, months: 6 },
          }),
      });
    } else {
      void context.queryClient.prefetchQuery({
        queryKey: ["beranda-parent", user.id],
        queryFn: () => parentDashboard(),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Beranda — PayPTD" },
      {
        name: "description",
        content: "Ringkasan tagihan, penerimaan, dan pengeluaran sekolah dalam satu layar.",
      },
      { property: "og:title", content: "Beranda — PayPTD" },
      {
        property: "og:description",
        content: "Ringkasan tagihan, penerimaan, dan pengeluaran sekolah.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Beranda,
});

function Beranda() {
  const { role, user, loading, isAdmin } = useAuth();

  if (loading) return <PageLoader />;

  return (
    <AppShell
      role={role === "superadmin" ? "superadmin" : isAdmin ? "admin" : "parent"}
      title="Beranda"
      user={user}
    >
      <div className="space-y-6">
        {isAdmin ? (
          <Suspense fallback={<PageLoader />}>
            <AdminBerandaView role={role} userId={user?.id} />
          </Suspense>
        ) : (
          <ParentBerandaView />
        )}
      </div>
    </AppShell>
  );
}
