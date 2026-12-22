import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Banknote,
  Building2,
  CalendarDays,
  CalendarHeart,
  Download,
  FileSpreadsheet,
  HeartHandshake,
  PieChart,
  Printer,
  QrCode,
  Scale,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { SemesterSppRecapView } from "@/components/admin/SemesterSppRecapView";
import { getReportSummary, getSemesterSppRecap } from "@/lib/api/reports";
import { useAuth } from "@/lib/useAuth";
import { rupiah, tanggal } from "@/lib/format";
import { downloadWorkbook } from "@/lib/excel";
import { currentSemester, semesterFromKey, semesterOptions } from "@/lib/semester";
import type { PaymentChannel } from "@/lib/payment-channel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import { StatCard, DonutCard, BreakdownCard } from "@/components/shared";
import { cn } from "@/lib/utils";

type LaporanSearch = {
  tab?: "ringkasan" | "spp";
};

export const Route = createFileRoute("/_authenticated/laporan")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): LaporanSearch => ({
    tab: search["tab"] === "spp" ? "spp" : "ringkasan",
  }),
  loader: ({ context }) => {
    if (context.user?.isAdmin) {
      const def = currentSemester();
      void context.queryClient.prefetchQuery({
        queryKey: ["laporan", def.key],
        queryFn: () => getReportSummary({ data: { from: def.from, to: def.to, all: false } }),
      });
      void context.queryClient.prefetchQuery({
        queryKey: ["semester-spp-recap", def.key],
        queryFn: () => getSemesterSppRecap({ data: { startYear: def.startYear, type: def.type } }),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Laporan Keuangan — PayPTD" },
      {
        name: "description",
        content:
          "Laporan keuangan lengkap: Tunai, Transfer Rekening, Payment Gateway, SPP, non-SPP, event, infaq, dan pengeluaran.",
      },
      { property: "og:title", content: "Laporan Keuangan — PayPTD" },
      {
        property: "og:description",
        content: "Laporan keuangan sekolah per semester atau keseluruhan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Laporan,
});

type ChannelStats = {
  key: PaymentChannel;
  label: string;
  shortLabel: string;
  badgeClass: string;
  count: number;
  principal: number;
  infaq: number;
  infaqCount: number;
  total: number;
  pct: number;
};

function Laporan() {
  const { tab: initialTab } = Route.useSearch();
  const { role, isAdmin, user } = useAuth();
  const options = semesterOptions();
  const defaultSemester = currentSemester();
  const [activeTab, setActiveTab] = useState<"ringkasan" | "spp">(initialTab ?? "ringkasan");
  const [key, setKey] = useState<string>(defaultSemester.key);
  const [shown, setShown] = useState(10);

  const isAll = key === "all";
  const semester = isAll ? null : semesterFromKey(key);
  const periodTitle = isAll ? "Keseluruhan (Semua Periode)" : `Semester ${semester!.label}`;

  const setPeriod = (k: string) => {
    setKey(k);
    setShown(10);
  };

  const { data, isPending } = useQuery({
    queryKey: ["laporan", key],
    queryFn: () =>
      getReportSummary({
        data: isAll ? { all: true } : { from: semester!.from, to: semester!.to, all: false },
      }),
    enabled: isAdmin,
  });

  const exportExcel = async () => {
    if (!data) return;
    await downloadWorkbook(
      [
        ["Laporan Keuangan", periodTitle],
        ["Total Transaksi Masuk", data.txCount],
        [],
        ["REKAPITULASI PER KANAL PEMBAYARAN", "", "", "", ""],
        ["Kanal", "Jumlah Transaksi", "Pokok Tagihan (Rp)", "Infaq (Rp)", "Total Masuk (Rp)"],
        ...data.channels.map((c) => [c.label, c.count, c.principal, c.infaq, c.total]),
        ["TOTAL KESELURUHAN", data.txCount, data.principalTotal, data.infaq, data.masuk],
        [],
        ["RINCIAN DANA INFAQ PER KANAL", "", ""],
        ["Kanal", "Transaksi Ber-Infaq", "Nominal Infaq (Rp)"],
        ...data.channels.map((c) => [c.label, c.infaqCount, c.infaq]),
        ["TOTAL INFAQ", data.infaqCount, data.infaq],
        [],
        ["SUMBER PEMASUKAN", "Nominal (Rp)"],
        ["SPP Bulanan", data.spp],
        ["Non-SPP", data.nonSpp],
        ["Event / Kegiatan", data.event],
        ["Infaq Sukarela", data.infaq],
        [],
        ["RINCIAN PER EVENT", "Nominal (Rp)"],
        ...data.perEvent.map((e) => [e.name, e.total]),
        [],
        ["PENGELUARAN OPERASIONAL", "", "", ""],
        ["Tanggal", "Keperluan", "Kategori", "Nominal (Rp)"],
        ...data.expenses.map((e) => [e.spent_at, e.title, e.category ?? "Umum", e.amount]),
        [],
        ["RINGKASAN KAS", "Nominal (Rp)"],
        ["Total Uang Masuk", data.masuk],
        ["Total Pengeluaran", data.keluar],
        ["Saldo Kas Bersih", data.saldo],
      ],
      "Laporan",
      `laporan-${key}.xlsx`,
    );
  };

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Laporan" user={user}>
        <EmptyState
          icon={PieChart}
          title="Halaman ini hanya untuk admin"
          description="Anda masuk sebagai orang tua. Laporan keuangan sekolah hanya bisa dilihat oleh admin."
        />
      </AppShell>
    );
  }

  return (
    <AppShell
      role={role === "superadmin" ? "superadmin" : "admin"}
      title="Laporan Keuangan"
      user={user}
    >
      <div className="space-y-6 animate-fade-in">
        {/* Header */}
        <div className="print:hidden">
          <PageHeaderCard
            title="Laporan Keuangan"
            description={`${periodTitle}. Rekapitulasi kas per kanal (Tunai, Transfer Rekening, Payment Gateway), rincian infaq, sumber tagihan, dan pengeluaran.`}
            loading={isPending}
            docKey="spp-laporan"
            blocks={[
              {
                icon: Wallet,
                label: "Total Kas Masuk",
                value: rupiah(data?.masuk),
                active: true,
              },
              {
                icon: TrendingDown,
                label: "Total Pengeluaran",
                value: rupiah(data?.keluar),
                active: true,
              },
              {
                icon: Scale,
                label: "Saldo Kas Bersih",
                value: rupiah(data?.saldo),
                active: true,
                pulse: true,
              },
            ]}
            action={
              activeTab === "ringkasan" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-full px-4 text-xs font-semibold gap-1.5 shadow-sm"
                    onClick={() => void exportExcel()}
                    disabled={!data}
                  >
                    <Download className="h-4 w-4" />
                    <span>Ekspor Excel</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10 rounded-full px-4 text-xs font-semibold gap-1.5 shadow-sm"
                    onClick={() => window.print()}
                  >
                    <Printer className="h-4 w-4" />
                    <span>Cetak / PDF</span>
                  </Button>
                </div>
              ) : undefined
            }
          />
        </div>

        {/* Mode Tabs: Ringkasan Keuangan vs Rekap SPP 1 Semester */}
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <Button
            type="button"
            size="sm"
            variant={activeTab === "ringkasan" ? "default" : "outline"}
            onClick={() => setActiveTab("ringkasan")}
            className={cn(
              "h-9 rounded-full px-4 text-xs font-semibold gap-1.5",
              activeTab === "ringkasan"
                ? "bg-emerald-primary text-white shadow-xs"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
            )}
          >
            <PieChart className="h-4 w-4" />
            <span>Ringkasan Keuangan</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant={activeTab === "spp" ? "default" : "outline"}
            onClick={() => setActiveTab("spp")}
            className={cn(
              "h-9 rounded-full px-4 text-xs font-semibold gap-1.5",
              activeTab === "spp"
                ? "bg-emerald-primary text-white shadow-xs"
                : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
            )}
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Rekap SPP 1 Semester</span>
          </Button>
        </div>

        {activeTab === "spp" ? (
          <SemesterSppRecapView />
        ) : (
          <>
            {/* Filter Periode (Semester vs Keseluruhan) */}
            <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm print:hidden flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-emerald-primary shrink-0" />
                <span className="text-xs font-semibold text-slate-700">Periode Laporan:</span>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="inline-flex rounded-full border border-slate-200 bg-slate-50 p-0.5 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => setPeriod("all")}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      isAll
                        ? "bg-emerald-primary text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900",
                    )}
                  >
                    Keseluruhan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (isAll) setPeriod(defaultSemester.key);
                    }}
                    className={cn(
                      "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer",
                      !isAll
                        ? "bg-emerald-primary text-white shadow-xs"
                        : "text-slate-600 hover:text-slate-900",
                    )}
                  >
                    Per Semester
                  </button>
                </div>

                <Select value={key} onValueChange={setPeriod}>
                  <SelectTrigger className="h-9 w-full sm:w-64 rounded-full border-slate-200 text-xs font-semibold">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Keseluruhan (Semua Periode)</SelectItem>
                    {options.map((s) => (
                      <SelectItem key={s.key} value={s.key}>
                        Semester {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Print Header */}
            <div className="hidden print:block border-b border-slate-300 pb-3">
              <h1 className="text-2xl font-bold text-slate-900">Laporan Keuangan Sekolah</h1>
              <p className="text-sm text-slate-600">Periode: {periodTitle}</p>
            </div>

            {isPending ? (
              <div className="grid place-items-center py-16">
                <Spinner size="lg" />
              </div>
            ) : (
              <>
                {/* 4 Stat Cards Utama */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard
                    label="Total Uang Masuk"
                    value={rupiah(data?.masuk)}
                    sub={`${data?.txCount ?? 0} transaksi terkonfirmasi`}
                    icon={Wallet}
                    chip="bg-emerald-500"
                    iconText="text-white"
                  />
                  <StatCard
                    label="Total Dana Infaq"
                    value={rupiah(data?.infaq)}
                    sub={`${data?.infaqCount ?? 0} transaksi ber-infaq`}
                    icon={HeartHandshake}
                    chip="bg-amber-500"
                    iconText="text-white"
                  />
                  <StatCard
                    label="Total Pengeluaran"
                    value={rupiah(data?.keluar)}
                    sub={`${data?.expenses?.length ?? 0} catatan pengeluaran`}
                    icon={TrendingDown}
                    chip="bg-rose-500"
                    iconText="text-white"
                  />
                  <StatCard
                    label="Saldo Kas Bersih"
                    value={rupiah(data?.saldo)}
                    sub="Uang masuk dikurangi pengeluaran"
                    icon={Scale}
                    chip="bg-emerald-700"
                    iconText="text-white"
                    highlight
                  />
                </div>

                {/* 3 Kartu Posisi Kas Per Kanal (Tunai, Transfer Rekening, Payment Gateway) */}
                <div className="grid gap-4 md:grid-cols-3">
                  <ChannelCard
                    icon={Banknote}
                    accentBg="bg-emerald-50 text-emerald-700 border-emerald-200"
                    stat={data!.cash}
                  />
                  <ChannelCard
                    icon={Building2}
                    accentBg="bg-blue-50 text-blue-700 border-blue-200"
                    stat={data!.transfer}
                  />
                  <ChannelCard
                    icon={QrCode}
                    accentBg="bg-amber-50 text-amber-700 border-amber-200"
                    stat={data!.paymentGateway}
                  />
                </div>

                {/* Tabel Rekapitulasi Lengkap Kanal Dana & Infaq */}
                <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
                    <CardTitle className="text-base font-bold text-slate-900">
                      Rekapitulasi Keuangan per Kanal Pembayaran
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Pemisahan saldo uang Tunai, Transfer Rekening, dan Payment Gateway termasuk
                      rincian pokok tagihan serta dana infaq masing-masing kanal.
                    </p>
                  </CardHeader>
                  <CardContent className="p-0">
                    {/* Desktop Table */}
                    <div className="hidden md:block">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <tr>
                            <th className="py-3 px-5 text-left">Kanal Pembayaran</th>
                            <th className="py-3 px-4 text-right">Transaksi</th>
                            <th className="py-3 px-4 text-right">Pokok Tagihan</th>
                            <th className="py-3 px-4 text-right">Infaq</th>
                            <th className="py-3 px-4 text-right">Total Dana Masuk</th>
                            <th className="py-3 px-5 text-right">Porsi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {(data?.channels ?? []).map((c) => (
                            <tr key={c.key} className="hover:bg-slate-50/60">
                              <td className="py-3.5 px-5">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-full",
                                    c.badgeClass,
                                  )}
                                >
                                  {c.label}
                                </Badge>
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                                {c.count} trx
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-slate-700 tabular-nums">
                                {rupiah(c.principal)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono text-emerald-700 font-medium tabular-nums">
                                {rupiah(c.infaq)}
                              </td>
                              <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {rupiah(c.total)}
                              </td>
                              <td className="py-3.5 px-5 text-right font-mono text-xs text-slate-500 tabular-nums">
                                {c.pct}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-emerald-primary/5 border-t border-emerald-100 font-bold text-slate-900">
                          <tr>
                            <td className="py-3.5 px-5 text-xs uppercase tracking-wider">
                              Total Keseluruhan
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              {data?.txCount ?? 0} trx
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                              {rupiah(data?.principalTotal)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                              {rupiah(data?.infaq)}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono text-emerald-primary tabular-nums">
                              {rupiah(data?.masuk)}
                            </td>
                            <td className="py-3.5 px-5 text-right font-mono text-xs tabular-nums">
                              {data && data.masuk > 0 ? "100%" : "0%"}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* Mobile Card View */}
                    <div className="divide-y divide-slate-100 md:hidden">
                      {(data?.channels ?? []).map((c) => (
                        <div key={c.key} className="p-4 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-full",
                                c.badgeClass,
                              )}
                            >
                              {c.label}
                            </Badge>
                            <span className="text-xs font-mono text-slate-500">
                              {c.count} trx · {c.pct}%
                            </span>
                          </div>
                          <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-xs">
                            <div>
                              <span className="block text-[10px] text-slate-400">Pokok</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {rupiah(c.principal)}
                              </span>
                            </div>
                            <div>
                              <span className="block text-[10px] text-slate-400">Infaq</span>
                              <span className="font-mono font-semibold text-emerald-700">
                                {rupiah(c.infaq)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="block text-[10px] text-slate-400">Total</span>
                              <span className="font-mono font-bold text-slate-900">
                                {rupiah(c.total)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                      <div className="p-4 bg-emerald-primary/5 flex items-center justify-between text-xs font-bold">
                        <span>Total ({data?.txCount ?? 0} trx)</span>
                        <span className="font-mono text-sm text-emerald-primary">
                          {rupiah(data?.masuk)}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Kartu Khusus Rincian Infaq Per Kanal */}
                <Card className="overflow-hidden rounded-2xl border-amber-200/70 bg-gradient-to-br from-amber-50/50 via-white to-white shadow-sm">
                  <CardHeader className="border-b border-amber-100/80 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="flex items-center gap-2 text-base font-bold text-slate-900">
                          <HeartHandshake className="h-4 w-4 text-amber-600" />
                          Rincian Dana Infaq per Kanal
                        </CardTitle>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Posisi dana infaq sukarela yang tersimpan di kas tunai, rekening transfer,
                          dan payment gateway.
                        </p>
                      </div>
                      <div className="text-left sm:text-right">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 block">
                          Total Infaq Terkumpul
                        </span>
                        <span className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                          {rupiah(data?.infaq)}
                        </span>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="p-4 sm:p-5">
                    <div className="grid gap-3 md:grid-cols-3">
                      {(data?.channels ?? []).map((c) => {
                        const infaqPct =
                          data && data.infaq > 0 ? Math.round((c.infaq / data.infaq) * 100) : 0;
                        return (
                          <div
                            key={c.key}
                            className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-700">
                                Infaq di {c.shortLabel}
                              </span>
                              <span className="text-[11px] font-mono text-slate-400">
                                {infaqPct}%
                              </span>
                            </div>
                            <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                              {rupiah(c.infaq)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Dari {c.infaqCount} transaksi ber-infaq
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>

                {/* Komposisi Sumber Dana & Penerimaan per Event */}
                <div className="grid gap-6 lg:grid-cols-2">
                  <DonutCard
                    title="Komposisi Sumber Uang Masuk"
                    description={`Distribusi penerimaan ${periodTitle}`}
                    icon={PieChart}
                    formatValue={rupiah}
                    centerValue={`${data?.txCount ?? 0} trx`}
                    centerLabel="tercatat"
                    items={[
                      { label: "SPP Bulanan", value: data?.spp ?? 0, color: "#1A6B47" },
                      { label: "Non-SPP", value: data?.nonSpp ?? 0, color: "#3B82F6" },
                      { label: "Event / Kegiatan", value: data?.event ?? 0, color: "#8B5CF6" },
                      { label: "Infaq Sukarela", value: data?.infaq ?? 0, color: "#D4A853" },
                    ]}
                    emptyText="Belum ada data uang masuk pada periode ini"
                  />
                  <BreakdownCard
                    title="Penerimaan per Event / Kegiatan"
                    description={`Rincian penerimaan kegiatan sekolah (${periodTitle})`}
                    icon={CalendarHeart}
                    formatValue={rupiah}
                    rows={(data?.perEvent ?? []).map((e) => ({
                      id: e.id,
                      label: e.name,
                      total: e.total,
                    }))}
                    total={data?.event ?? 0}
                  />
                </div>

                {/* Rincian Pengeluaran Operasional */}
                <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
                  <CardHeader className="border-b border-slate-100 bg-slate-50/50 pb-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base font-bold text-slate-900">
                          Rincian Pengeluaran Operasional
                        </CardTitle>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Catatan pengeluaran pada periode {periodTitle}.
                        </p>
                      </div>
                      <span className="font-mono text-sm font-bold text-rose-600 tabular-nums">
                        {rupiah(data?.keluar)}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="p-0">
                    {(data?.expenses ?? []).length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">
                        Belum ada pengeluaran pada periode ini.
                      </p>
                    ) : (
                      <>
                        {/* Desktop Table */}
                        <div className="hidden md:block">
                          <table className="w-full text-sm">
                            <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              <tr>
                                <th className="py-3 px-5 text-left">Tanggal</th>
                                <th className="py-3 px-4 text-left">Keperluan</th>
                                <th className="py-3 px-4 text-left">Kategori</th>
                                <th className="py-3 px-5 text-right">Nominal</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {(data?.expenses ?? []).slice(0, shown).map((e) => (
                                <tr key={e.id} className="hover:bg-slate-50/60">
                                  <td className="py-3 px-5 text-xs text-slate-500 whitespace-nowrap">
                                    {tanggal(e.spent_at)}
                                  </td>
                                  <td className="py-3 px-4">
                                    <div className="font-medium text-slate-900">{e.title}</div>
                                    {e.note && (
                                      <div className="text-xs text-slate-500">{e.note}</div>
                                    )}
                                  </td>
                                  <td className="py-3 px-4">
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] rounded-full bg-slate-50 text-slate-700"
                                    >
                                      {e.category ?? "Umum"}
                                    </Badge>
                                  </td>
                                  <td className="py-3 px-5 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                                    {rupiah(e.amount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        {/* Mobile Cards */}
                        <div className="divide-y divide-slate-100 md:hidden">
                          {(data?.expenses ?? []).slice(0, shown).map((e) => (
                            <div key={e.id} className="p-4 flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <p className="font-medium text-sm text-slate-900 truncate">
                                  {e.title}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                  <span>{tanggal(e.spent_at)}</span>
                                  <span>·</span>
                                  <span>{e.category ?? "Umum"}</span>
                                </div>
                              </div>
                              <span className="font-mono text-sm font-semibold text-slate-900 shrink-0 tabular-nums">
                                {rupiah(e.amount)}
                              </span>
                            </div>
                          ))}
                        </div>

                        {(data?.expenses ?? []).length > shown && (
                          <div className="border-t border-slate-100 p-3 text-center print:hidden">
                            <button
                              type="button"
                              className="text-xs font-semibold text-emerald-primary hover:underline cursor-pointer"
                              onClick={() => setShown((n) => n + 10)}
                            >
                              Lihat {Math.min(10, (data?.expenses ?? []).length - shown)} lagi
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function ChannelCard({
  icon: Icon,
  accentBg,
  stat,
}: {
  icon: typeof Banknote;
  accentBg: string;
  stat: ChannelStats;
}) {
  return (
    <Card className="rounded-2xl border-slate-100 bg-white shadow-sm">
      <CardContent className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              {stat.label}
            </p>
            <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums">
              {rupiah(stat.total)}
            </p>
          </div>
          <div
            className={cn(
              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border",
              accentBg,
            )}
          >
            <Icon className="h-5 w-5" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50/80 p-2.5 text-xs">
          <div>
            <span className="block text-[10px] text-slate-400">Transaksi</span>
            <span className="font-mono font-semibold text-slate-800">{stat.count} trx</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Pokok</span>
            <span className="font-mono font-semibold text-slate-800">{rupiah(stat.principal)}</span>
          </div>
          <div>
            <span className="block text-[10px] text-slate-400">Infaq</span>
            <span className="font-mono font-semibold text-emerald-700">{rupiah(stat.infaq)}</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
