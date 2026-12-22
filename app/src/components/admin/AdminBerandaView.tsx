import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  CalendarDays,
  CalendarSync,
  Clock,
  CreditCard,
  FileText,
  Scale,
  TrendingDown,
  Users,
  Wallet,
} from "lucide-react";
import { adminDashboardData, generateSppInvoices } from "@/lib/api/dashboard";
import { rupiah, BULAN } from "@/lib/format";
import { currentSemester } from "@/lib/semester";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  PageHeaderCard,
  StatCard,
  AttentionCard,
  BreakdownCard,
  type AttentionItem,
  type DonutItem,
  type BreakdownRow,
} from "@/components/shared";

const GrowthChartCard = lazy(() => import("@/components/shared/GrowthChartCard"));
const DonutCard = lazy(() => import("@/components/shared/DonutCard"));

type DashboardSummary = {
  students: number;
  outstanding: number;
  unpaidInvoicesCount?: number;
  masuk: number;
  cash: number;
  transfer: number;
  payment_gateway: number;
  infaq: number;
  keluar: number;
  expensesCount?: number;
  pending?: number;
  pendingGateway?: number;
  pendingManual?: number;
};

export function AdminBerandaView({ role, userId }: { role: string | null; userId?: string }) {
  const semester = currentSemester();
  const qc = useQueryClient();
  const [generating, setGenerating] = useState(false);
  const [periodMode, setPeriodMode] = useState<"semester" | "all">("semester");

  const admin = useQuery({
    queryKey: ["beranda-admin", periodMode, semester.key, userId],
    queryFn: async () => {
      const res = await adminDashboardData({
        data:
          periodMode === "all"
            ? { all: true, months: 6 }
            : { from: semester.from, to: semester.to, all: false, months: 6 },
      });
      return {
        summary: res.summary as unknown as DashboardSummary,
        trend: res.trend,
      };
    },
  });

  const generateSpp = async () => {
    setGenerating(true);
    const now = new Date();
    try {
      const count = await generateSppInvoices({
        data: { year: now.getFullYear(), month: now.getMonth() + 1 },
      });
      toast.success(`${count ?? 0} tagihan SPP bulan ini dibuat`);
      void admin.refetch();
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["beranda-parent"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    } catch (e) {
      toast.error("Gagal membuat tagihan: " + (e as Error).message);
    } finally {
      setGenerating(false);
    }
  };

  const growthData = (admin.data?.trend ?? []).map((t) => ({
    date: `${BULAN[Number(t.month.slice(5, 7)) - 1] ?? t.month} ${t.month.slice(0, 4)}`,
    total: t.total,
  }));

  const rawTrend = admin.data?.trend ?? [];
  let deltaPct: number | null = null;
  if (rawTrend.length >= 2) {
    const curr = rawTrend[rawTrend.length - 1]?.total ?? 0;
    const prev = rawTrend[rawTrend.length - 2]?.total ?? 0;
    if (prev > 0) {
      deltaPct = Math.round(((curr - prev) / prev) * 100);
    }
  }

  const masuk = admin.data?.summary.masuk ?? 0;
  const infaq = admin.data?.summary.infaq ?? 0;
  const keluar = admin.data?.summary.keluar ?? 0;
  const saldo = masuk - keluar;
  const pendingCount = admin.data?.summary.pending ?? 0;
  const pendingGateway = admin.data?.summary.pendingGateway ?? 0;
  const pendingManual = admin.data?.summary.pendingManual ?? 0;

  const pendingLabel =
    pendingManual > 0 && pendingGateway === 0
      ? "Menunggu Verifikasi"
      : pendingGateway > 0 && pendingManual === 0
        ? "Menunggu Gateway"
        : pendingCount > 0
          ? "Transaksi Menunggu"
          : "Menunggu Pembayaran";

  const pendingSub =
    pendingManual > 0 && pendingGateway === 0
      ? "Bukti manual butuh konfirmasi admin"
      : pendingGateway > 0 && pendingManual === 0
        ? "Checkout Xendit belum diselesaikan wali"
        : pendingCount > 0
          ? `${pendingGateway} gateway · ${pendingManual} manual`
          : "Semua transaksi sudah terproses";

  const pendingActionText = pendingManual > 0 ? "Perlu Konfirmasi" : "Cek Status";

  const attentionItems: AttentionItem[] = [
    {
      label:
        pendingManual > 0 && pendingGateway > 0
          ? `Transaksi menunggu (${pendingGateway} gateway, ${pendingManual} manual)`
          : pendingGateway > 0
            ? "Checkout Payment Gateway menunggu"
            : "Pembayaran manual menunggu verifikasi",
      value: pendingCount,
      icon: Clock,
      tone: "amber",
      href: "/pembayaran",
      search: { status: "pending" },
    },
    {
      label: "Tagihan santri belum lunas (semua periode)",
      value: admin.data?.summary.unpaidInvoicesCount ?? 0,
      icon: FileText,
      tone: "blue",
      href: "/tagihan",
    },
    {
      label:
        periodMode === "all"
          ? "Pengeluaran kas tercatat (keseluruhan)"
          : "Pengeluaran kas tercatat (semester ini)",
      value: admin.data?.summary.expensesCount ?? 0,
      icon: TrendingDown,
      tone: "red",
      href: "/pengeluaran",
    },
    {
      label: "Santri aktif terdaftar",
      value: admin.data?.summary.students ?? 0,
      icon: Users,
      tone: "emerald",
      href: "/siswa",
    },
  ];

  const donutItems: DonutItem[] = [
    {
      label: "Tunai",
      value: admin.data?.summary.cash ?? 0,
      color: "#1A6B47",
    },
    {
      label: "Transfer",
      value: admin.data?.summary.transfer ?? 0,
      color: "#3B82F6",
    },
    {
      label: "Payment Gateway",
      value: admin.data?.summary.payment_gateway ?? 0,
      color: "#D4A853",
    },
  ];

  const breakdownBase = Math.max(masuk, keluar, 1);
  const breakdownRows: BreakdownRow[] = [
    {
      id: "masuk",
      label: "Penerimaan Kas Masuk",
      sub: infaq > 0 ? `Termasuk Infaq ${rupiah(infaq)}` : "Tunai + Transfer + Payment Gateway",
      total: masuk,
    },
    {
      id: "keluar",
      label: "Pengeluaran Kas",
      sub: "Biaya operasional & kegiatan",
      total: keluar,
    },
    {
      id: "saldo",
      label: saldo < 0 ? "Defisit Kas Bersih" : "Saldo Kas Bersih",
      sub: "Penerimaan dikurangi pengeluaran",
      total: saldo,
    },
  ];

  return (
    <>
      <PageHeaderCard
        title={role === "superadmin" ? "Dashboard Superadmin" : "Dashboard Admin"}
        description="Ringkasan operasional keuangan SPP, santri aktif, dan arus kas pesantren."
        docKey="spp-beranda"
        loading={admin.isPending}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5">
              <button
                type="button"
                onClick={() => setPeriodMode("semester")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  periodMode === "semester"
                    ? "bg-white text-emerald-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Semester Ini
              </button>
              <button
                type="button"
                onClick={() => setPeriodMode("all")}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  periodMode === "all"
                    ? "bg-white text-emerald-800 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Keseluruhan
              </button>
            </div>
            <Button
              onClick={generateSpp}
              disabled={generating}
              className="h-10 rounded-full bg-primary hover:bg-emerald-dark px-4 text-xs sm:text-sm font-semibold gap-1.5 shadow-sm text-white"
            >
              <CalendarSync className="h-4 w-4" />
              <span>Buat Tagihan SPP</span>
            </Button>
          </div>
        }
        blocks={[
          {
            icon: CalendarDays,
            label: "Cakupan Data",
            value:
              periodMode === "all" ? "Keseluruhan (Semua Periode)" : `Semester ${semester.label}`,
            active: true,
          },
          {
            icon: Activity,
            label: "Status Kas Operasional",
            value:
              masuk === 0 && keluar === 0
                ? "Belum Ada Transaksi"
                : saldo > 0
                  ? "Surplus Kas"
                  : saldo === 0
                    ? "Kas Seimbang"
                    : "Defisit Kas",
            active: true,
            pulse: masuk > 0 || keluar > 0,
          },
          {
            icon: Users,
            label: "Santri Terdaftar",
            value: `${admin.data?.summary.students ?? 0} Santri`,
            active: true,
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Santri Aktif"
          value={String(admin.data?.summary.students ?? 0)}
          icon={Users}
          chip="bg-blue-500"
          iconText="text-white"
          to="/siswa"
        />
        <StatCard
          label={periodMode === "all" ? "Kas Masuk (Keseluruhan)" : "Kas Masuk (Semester Ini)"}
          value={rupiah(masuk)}
          sub={`Tunai ${rupiah(admin.data?.summary.cash)} · Transfer ${rupiah(admin.data?.summary.transfer)} · Gateway ${rupiah(admin.data?.summary.payment_gateway)}`}
          icon={Wallet}
          chip="bg-emerald-500"
          iconText="text-white"
          to="/pembayaran"
        />
        <StatCard
          label={pendingLabel}
          value={`${pendingCount} Transaksi`}
          sub={pendingSub}
          icon={Clock}
          chip="bg-amber-500"
          iconText="text-white"
          actionable={pendingCount > 0}
          actionableText={pendingActionText}
          to="/pembayaran"
          search={{ status: "pending" }}
        />
        <StatCard
          label="Tagihan Belum Lunas"
          value={rupiah(admin.data?.summary.outstanding)}
          icon={FileText}
          chip="bg-rose-500"
          iconText="text-white"
          to="/tagihan"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Suspense fallback={<Skeleton className="h-[360px] w-full rounded-2xl" />}>
            <GrowthChartCard
              title="Trend Penerimaan 6 Bulan"
              description="Total pembayaran terkonfirmasi termasuk infaq santri"
              data={growthData}
              deltaPct={deltaPct}
              deltaLabel="vs bulan sebelumnya"
              loading={admin.isPending}
            />
          </Suspense>
        </div>
        <div className="lg:col-span-1">
          <AttentionCard
            title="Perlu Perhatian"
            description="Item yang membutuhkan tindakan admin"
            items={attentionItems}
            loading={admin.isPending}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Suspense fallback={<Skeleton className="h-[240px] w-full rounded-2xl" />}>
          <DonutCard
            title="Komposisi Kas Masuk per Kanal"
            description="Distribusi penerimaan Tunai, Transfer Rekening, dan Payment Gateway"
            icon={CreditCard}
            items={donutItems}
            formatValue={rupiah}
            centerValue={`${donutItems.filter((d) => d.value > 0).length} kanal`}
            centerLabel="aktif"
            emptyText="Belum ada data penerimaan kas."
          />
        </Suspense>
        <BreakdownCard
          title="Arus Kas Keuangan"
          description={
            periodMode === "all"
              ? "Perbandingan penerimaan, pengeluaran, dan saldo bersih (keseluruhan)"
              : `Perbandingan penerimaan, pengeluaran, dan saldo bersih (Semester ${semester.label})`
          }
          icon={Scale}
          rows={breakdownRows}
          total={masuk === 0 && keluar === 0 ? 0 : breakdownBase}
          formatValue={rupiah}
        />
      </div>
    </>
  );
}
