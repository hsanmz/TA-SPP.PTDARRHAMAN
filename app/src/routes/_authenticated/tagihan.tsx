import { createFileRoute, Outlet, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ParentTagihanView } from "@/components/parent/ParentTagihanView";
import { listGroupedInvoices } from "@/lib/api/invoices";
import { PageLoader } from "@/components/ui/page-loader";
import { useAuth } from "@/lib/useAuth";

const AdminTagihanView = lazy(() =>
  import("@/components/admin/AdminTagihanView").then((m) => ({
    default: m.AdminTagihanView,
  })),
);

export const Route = createFileRoute("/_authenticated/tagihan")({
  ssr: false,
  loader: ({ context }) => {
    if (context.user?.isAdmin) {
      void context.queryClient.prefetchQuery({
        queryKey: ["invoices", 1, "all", "all", ""],
        queryFn: () =>
          listGroupedInvoices({
            data: {
              page: 1,
              pageSize: 15,
              type: "all",
              excludeSpp: true,
              status: "all",
              search: undefined,
            },
          }),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Tagihan — PayPTD" },
      {
        name: "description",
        content: "Tagihan SPP otomatis dan tagihan non-SPP yang dibuat manual.",
      },
      { property: "og:title", content: "Tagihan — PayPTD" },
      { property: "og:description", content: "Tagihan SPP otomatis dan tagihan non-SPP manual." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TagihanRouteShell,
});

function TagihanRouteShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname !== "/tagihan" && pathname !== "/tagihan/") {
    return <Outlet />;
  }
  return <TagihanPage />;
}

function TagihanPage() {
  const { isAdmin, user, loading } = useAuth();

  if (loading) return <PageLoader />;

  if (!isAdmin) {
    return (
      <AppShell role="parent" title="Tagihan" user={user}>
        <ParentTagihanView />
      </AppShell>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <AdminTagihanView />
    </Suspense>
  );
}
