import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ParentHistoryView } from "@/components/parent/ParentHistoryView";
import { listPayments } from "@/lib/api/payments";
import { PageLoader } from "@/components/ui/page-loader";
import { useAuth } from "@/lib/useAuth";

const AdminPembayaranView = lazy(() =>
  import("@/components/admin/AdminPembayaranView").then((m) => ({
    default: m.AdminPembayaranView,
  })),
);

type PembayaranSearch = {
  gateway?: string;
  ref?: string;
  status?: "all" | "pending" | "confirmed" | "rejected" | "voided";
};

const VALID_PAY_STATUSES = new Set(["all", "pending", "confirmed", "rejected", "voided"]);

export const Route = createFileRoute("/_authenticated/pembayaran")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): PembayaranSearch => {
    const rawStatus = typeof search["status"] === "string" ? search["status"] : undefined;
    return {
      gateway: typeof search["gateway"] === "string" ? search["gateway"] : undefined,
      ref: typeof search["ref"] === "string" ? search["ref"] : undefined,
      status:
        rawStatus && VALID_PAY_STATUSES.has(rawStatus)
          ? (rawStatus as PembayaranSearch["status"])
          : undefined,
    };
  },
  loader: ({ context }) => {
    if (context.user?.isAdmin) {
      void context.queryClient.prefetchQuery({
        queryKey: ["payments", "all", "all", 1, "", true],
        queryFn: () =>
          listPayments({
            data: {
              admin: true,
              status: undefined,
              channel: "all",
              page: 1,
              pageSize: 15,
              search: undefined,
            },
          }),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Pembayaran — PayPTD" },
      {
        name: "description",
        content:
          "Kelola pembayaran Tunai, Transfer Rekening, dan Payment Gateway (Xendit) lengkap dengan infaq dan kuitansi bernomor.",
      },
      { property: "og:title", content: "Pembayaran — PayPTD" },
      {
        property: "og:description",
        content: "Kelola pembayaran dan terbitkan kuitansi bernomor.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PembayaranPage,
});

function PembayaranPage() {
  const searchParams = Route.useSearch();
  const { isAdmin, user, loading } = useAuth();

  if (loading) return <PageLoader />;

  if (!isAdmin) {
    return (
      <AppShell role="parent" title="History" user={user}>
        <ParentHistoryView gatewayStatus={searchParams.gateway} gatewayRef={searchParams.ref} />
      </AppShell>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <AdminPembayaranView initialStatus={searchParams.status} />
    </Suspense>
  );
}
