import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import {
  getSemesterSppRecap,
  type SemesterSppCell,
  type SemesterSppStudentRow,
} from "@/lib/api/reports";
import { exportSemesterSppXlsx } from "@/lib/xlsx-styled";
import { rupiah } from "@/lib/format";
import { currentSemester, semesterFromKey, semesterOptions } from "@/lib/semester";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { StatCard } from "@/components/shared";
import { cn } from "@/lib/utils";

type StatusFilter = "all" | "has_unpaid" | "fully_paid" | "none";

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: "Semua Status",
  has_unpaid: "Ada Tunggakan / Belum Bayar",
  fully_paid: "Lunas Penuh (6 Bulan)",
  none: "Tagihan Belum Terbit",
};

function CellBadge({ cell, compact = false }: { cell: SemesterSppCell; compact?: boolean }) {
  if (cell.status === "paid") {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-md border border-emerald-200 bg-emerald-50 font-semibold text-emerald-800",
          compact ? "px-1.5 py-0.5 text-[10px]" : "min-w-[66px] px-2 py-1 text-[10.5px]",
        )}
        title={`Lunas: ${rupiah(cell.paid_amount)}`}
      >
        LUNAS
      </span>
    );
  }
  if (cell.status === "partial") {
    return (
      <span
        className={cn(
          "inline-flex flex-col items-center justify-center rounded-md border border-amber-200 bg-amber-50 font-semibold text-amber-800 leading-tight",
          compact ? "px-1.5 py-0.5 text-[10px]" : "min-w-[66px] px-1.5 py-1 text-[10px]",
        )}
        title={`Terbayar ${rupiah(cell.paid_amount)}, sisa ${rupiah(cell.remaining)}`}
      >
        <span>CICIL</span>
        {!compact && (
          <span className="font-mono text-[9.5px] font-medium text-amber-700 num">
            -{Math.round(cell.remaining / 1000)}rb
          </span>
        )}
      </span>
    );
  }
  if (cell.status === "unpaid") {
    return (
      <span
        className={cn(
          "inline-flex flex-col items-center justify-center rounded-md border border-rose-200 bg-rose-50 font-semibold text-rose-700 leading-tight",
          compact ? "px-1.5 py-0.5 text-[10px]" : "min-w-[66px] px-1.5 py-1 text-[10px]",
        )}
        title={`Belum dibayar: ${rupiah(cell.remaining)}`}
      >
        <span>BELUM</span>
        {!compact && (
          <span className="font-mono text-[9.5px] font-medium text-rose-600 num">
            {Math.round(cell.remaining / 1000)}rb
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center justify-center rounded-md border border-slate-200/80 bg-slate-50 font-medium text-slate-400",
        compact ? "px-1.5 py-0.5 text-[10px]" : "min-w-[66px] px-2 py-1 text-[10.5px]",
      )}
      title="Tagihan bulan ini belum dibuat"
    >
      —
    </span>
  );
}

function OverallStatusBadge({ status }: { status: SemesterSppStudentRow["overallStatus"] }) {
  if (status === "paid") {
    return (
      <Badge
        variant="outline"
        className="rounded-full border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 whitespace-nowrap"
      >
        Lunas Penuh
      </Badge>
    );
  }
  if (status === "none") {
    return (
      <Badge
        variant="outline"
        className="rounded-full border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-500 whitespace-nowrap"
      >
        Belum Terbit
      </Badge>
    );
  }
  if (status === "partial") {
    return (
      <Badge
        variant="outline"
        className="rounded-full border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 whitespace-nowrap"
      >
        Sebagian
      </Badge>
    );
  }
  return (
    <Badge
      variant="outline"
      className="rounded-full border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 whitespace-nowrap"
    >
      Belum Bayar
    </Badge>
  );
}

export function SemesterSppRecapView() {
  const options = semesterOptions(4);
  const defaultSemester = currentSemester();
  const [semesterKey, setSemesterKey] = useState(defaultSemester.key);
  const [classFilter, setClassFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");

  const semester = semesterFromKey(semesterKey);

  const { data, isPending, isFetching } = useQuery({
    queryKey: ["semester-spp-recap", semester.key],
    queryFn: () =>
      getSemesterSppRecap({
        data: { startYear: semester.startYear, type: semester.type },
      }),
  });

  const filteredRows = useMemo(() => {
    const rows = data?.rows ?? [];
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (classFilter !== "all") {
        if ((r.class_name?.trim() || "") !== classFilter) return false;
      }
      if (statusFilter === "has_unpaid" && r.unpaidCount === 0 && r.partialCount === 0) {
        return false;
      }
      if (statusFilter === "fully_paid" && r.overallStatus !== "paid") return false;
      if (statusFilter === "none" && r.overallStatus !== "none") return false;
      if (q) {
        const hay = `${r.nis} ${r.full_name} ${r.class_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.rows, classFilter, statusFilter, search]);

  const filteredSummary = useMemo(() => {
    const totalStudents = filteredRows.length;
    const fullyPaid = filteredRows.filter((r) => r.overallStatus === "paid").length;
    const withUnpaid = filteredRows.filter((r) => r.unpaidCount > 0 || r.partialCount > 0).length;
    const totalCollected = filteredRows.reduce((s, r) => s + r.totalPaid, 0);
    const totalRemaining = filteredRows.reduce((s, r) => s + r.totalRemaining, 0);
    const monthPaidCounts = (data?.semester.months ?? []).map(
      (_, idx) => filteredRows.filter((r) => r.months[idx]?.status === "paid").length,
    );
    return {
      totalStudents,
      fullyPaid,
      withUnpaid,
      totalCollected,
      totalRemaining,
      monthPaidCounts,
    };
  }, [filteredRows, data?.semester.months]);

  const handleExportExcel = () => {
    if (!data) return;
    exportSemesterSppXlsx(data, {
      rows: filteredRows,
      classFilterLabel: classFilter === "all" ? "Semua Kelas" : `Kelas ${classFilter}`,
      statusFilterLabel: STATUS_LABELS[statusFilter],
    });
  };

  const printDateStr = new Date().toLocaleDateString("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-5">
      {/* Filter & Actions Bar */}
      <div className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm print:hidden space-y-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
              <CalendarDays className="h-4 w-4 text-emerald-primary shrink-0" />
              <span>Semester:</span>
            </div>
            <Select
              value={semesterKey}
              onValueChange={(v) => {
                setSemesterKey(v);
                setClassFilter("all");
              }}
            >
              <SelectTrigger className="h-9 w-52 rounded-full border-slate-200 text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    Semester {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className="h-9 w-40 rounded-full border-slate-200 text-xs font-semibold">
                <SelectValue placeholder="Semua Kelas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua Kelas</SelectItem>
                {(data?.classes ?? []).map((cls) => (
                  <SelectItem key={cls} value={cls}>
                    Kelas {cls}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
              <SelectTrigger className="h-9 w-56 rounded-full border-slate-200 text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.keys(STATUS_LABELS) as StatusFilter[]).map((k) => (
                  <SelectItem key={k} value={k}>
                    {STATUS_LABELS[k]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="h-9 rounded-full bg-emerald-primary hover:bg-emerald-dark text-white px-4 text-xs font-semibold gap-1.5 shadow-xs"
              disabled={!data || isFetching}
              onClick={handleExportExcel}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Unduh Excel (Siap Print)</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-full px-4 text-xs font-semibold gap-1.5"
              disabled={!data}
              onClick={() => window.print()}
            >
              <Printer className="h-4 w-4" />
              <span>Cetak / PDF</span>
            </Button>
          </div>
        </div>

        <div className="relative max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama santri, NIS, atau kelas..."
            className="h-9 rounded-full pl-9 text-xs"
          />
        </div>
      </div>

      {isPending ? (
        <div className="grid place-items-center py-16">
          <Spinner size="lg" />
        </div>
      ) : !data ? (
        <EmptyState
          icon={Download}
          title="Gagal memuat rekap SPP"
          description="Silakan coba muat ulang halaman beberapa saat lagi."
        />
      ) : (
        <>
          {/* KPI Summary (screen) */}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 print:hidden">
            <StatCard
              label="Santri Terdata"
              value={`${filteredSummary.totalStudents} Santri`}
              sub={`Semester ${data.semester.label}`}
              icon={Users}
              chip="bg-blue-500"
              iconText="text-white"
            />
            <StatCard
              label="Lunas Penuh (6 Bln)"
              value={`${filteredSummary.fullyPaid} Santri`}
              sub={
                filteredSummary.totalStudents > 0
                  ? `${Math.round((filteredSummary.fullyPaid / filteredSummary.totalStudents) * 100)}% dari santri terdata`
                  : "Belum ada santri"
              }
              icon={CheckCircle2}
              chip="bg-emerald-500"
              iconText="text-white"
            />
            <StatCard
              label="Ada Tunggakan"
              value={`${filteredSummary.withUnpaid} Santri`}
              sub="Belum bayar atau masih cicilan"
              icon={AlertCircle}
              chip="bg-rose-500"
              iconText="text-white"
            />
            <StatCard
              label="Sisa Belum Lunas"
              value={rupiah(filteredSummary.totalRemaining)}
              sub={`Terkumpul ${rupiah(filteredSummary.totalCollected)}`}
              icon={Wallet}
              chip="bg-amber-500"
              iconText="text-white"
            />
          </div>

          {/* Printable A4 Landscape Document Wrapper */}
          <div className="a4-document-page-landscape">
            {/* Print-only Kop Surat */}
            <div className="hidden print:block px-6 pt-5 pb-3 border-b-2 border-emerald-primary mb-3">
              <div className="text-center space-y-0.5">
                <h1 className="text-lg font-bold uppercase tracking-wide text-emerald-dark">
                  {data.school.name}
                </h1>
                <p className="text-xs font-bold uppercase text-slate-900">
                  Rekapitulasi Pembayaran SPP Semester {data.semester.label}
                </p>
                <p className="text-[10px] text-slate-600">
                  {[data.school.address, data.school.phone ? `Telp: ${data.school.phone}` : null]
                    .filter(Boolean)
                    .join("  ·  ") || "Laporan Resmi Keuangan SPP PayPTD"}
                </p>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-600 border-t border-slate-200 pt-1.5">
                <span>
                  Kelas: <strong>{classFilter === "all" ? "Semua Kelas" : classFilter}</strong> ·
                  Status: <strong>{STATUS_LABELS[statusFilter]}</strong>
                </span>
                <span>
                  Tanggal Cetak: <strong>{printDateStr}</strong>
                </span>
              </div>
            </div>

            {/* Matrix Card */}
            <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
              <CardContent className="p-0">
                {/* Desktop & Print Table */}
                <div className="hidden md:block print:block overflow-x-auto print:overflow-visible print:px-6">
                  <table className="w-full text-xs print:text-[9.5px] border-collapse">
                    <thead className="bg-emerald-primary/5 print:bg-emerald-primary border-b border-slate-200 text-[10.5px] print:text-[9px] font-bold uppercase tracking-wider text-slate-600 print:text-white">
                      <tr>
                        <th className="py-3 px-2.5 text-center w-10">No</th>
                        <th className="py-3 px-3 text-left whitespace-nowrap">Santri</th>
                        <th className="py-3 px-2 text-center whitespace-nowrap">Kelas</th>
                        {data.semester.months.map((m) => (
                          <th
                            key={`${m.year}-${m.month}`}
                            className="py-3 px-1.5 text-center whitespace-nowrap"
                          >
                            <div>{m.shortLabel}</div>
                            <div className="text-[9px] font-normal opacity-80">{m.year}</div>
                          </th>
                        ))}
                        <th className="py-3 px-2 text-center whitespace-nowrap">Lunas</th>
                        <th className="py-3 px-2.5 text-right whitespace-nowrap">Terbayar</th>
                        <th className="py-3 px-2.5 text-right whitespace-nowrap">Sisa</th>
                        <th className="py-3 px-2.5 text-center whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 print:divide-slate-200">
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td colSpan={13} className="py-12">
                            <EmptyState
                              icon={Users}
                              title="Tidak ada data santri pada filter ini"
                              description="Ubah filter kelas, status, atau kata kunci pencarian untuk melihat data lainnya."
                            />
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row, idx) => (
                          <tr
                            key={row.student_id}
                            className="hover:bg-slate-50/70 transition-colors print:break-inside-avoid"
                          >
                            <td className="py-2.5 px-2.5 text-center font-mono text-slate-500">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 min-w-[180px]">
                              <Link
                                to="/siswa/$studentId"
                                params={{ studentId: row.student_id }}
                                className="font-semibold text-slate-900 hover:text-emerald-primary transition-colors print:text-slate-900"
                              >
                                {row.full_name}
                              </Link>
                              <div className="font-mono text-[10px] text-slate-500">
                                NIS {row.nis}
                              </div>
                            </td>
                            <td className="py-2.5 px-2 text-center text-slate-600 whitespace-nowrap">
                              {row.class_name ?? "-"}
                            </td>
                            {row.months.map((cell) => (
                              <td
                                key={`${row.student_id}-${cell.year}-${cell.month}`}
                                className="py-2 px-1 text-center align-middle"
                              >
                                <CellBadge cell={cell} />
                              </td>
                            ))}
                            <td className="py-2.5 px-2 text-center font-mono font-semibold text-slate-700 whitespace-nowrap">
                              {row.paidCount}/{row.months.length}
                            </td>
                            <td className="py-2.5 px-2.5 text-right font-mono text-slate-800 whitespace-nowrap num">
                              {rupiah(row.totalPaid)}
                            </td>
                            <td
                              className={cn(
                                "py-2.5 px-2.5 text-right font-mono font-semibold whitespace-nowrap num",
                                row.totalRemaining > 0 ? "text-rose-600" : "text-slate-500",
                              )}
                            >
                              {rupiah(row.totalRemaining)}
                            </td>
                            <td className="py-2.5 px-2.5 text-center">
                              <OverallStatusBadge status={row.overallStatus} />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {filteredRows.length > 0 && (
                      <tfoot className="bg-emerald-primary/5 border-t-2 border-emerald-primary/30 font-bold text-slate-900">
                        <tr>
                          <td colSpan={3} className="py-3 px-3 text-right uppercase text-[10.5px]">
                            Ringkasan Lunas per Bulan
                          </td>
                          {filteredSummary.monthPaidCounts.map((cnt, i) => (
                            <td
                              key={i}
                              className="py-3 px-1 text-center font-mono text-[10.5px] text-emerald-800 whitespace-nowrap"
                            >
                              {cnt}/{filteredSummary.totalStudents}
                            </td>
                          ))}
                          <td className="py-3 px-2 text-center font-mono text-[10.5px] text-emerald-800">
                            {filteredSummary.fullyPaid}/{filteredSummary.totalStudents}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono text-emerald-800 whitespace-nowrap num">
                            {rupiah(filteredSummary.totalCollected)}
                          </td>
                          <td className="py-3 px-2.5 text-right font-mono text-rose-700 whitespace-nowrap num">
                            {rupiah(filteredSummary.totalRemaining)}
                          </td>
                          <td className="py-3 px-2.5 text-center text-[10.5px] text-emerald-800">
                            {filteredSummary.fullyPaid} lunas
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Mobile Card List */}
                <div className="divide-y divide-slate-100 md:hidden print:hidden">
                  {filteredRows.length === 0 ? (
                    <div className="p-6">
                      <EmptyState
                        icon={Users}
                        title="Tidak ada data santri pada filter ini"
                        description="Ubah filter kelas, status, atau kata kunci pencarian."
                      />
                    </div>
                  ) : (
                    filteredRows.map((row) => (
                      <div key={row.student_id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link
                              to="/siswa/$studentId"
                              params={{ studentId: row.student_id }}
                              className="font-semibold text-sm text-slate-900 hover:text-emerald-primary block truncate"
                            >
                              {row.full_name}
                            </Link>
                            <p className="text-[11px] font-mono text-slate-500">
                              NIS {row.nis}
                              {row.class_name ? ` · Kelas ${row.class_name}` : ""}
                            </p>
                          </div>
                          <OverallStatusBadge status={row.overallStatus} />
                        </div>

                        <div className="grid grid-cols-3 gap-1.5">
                          {row.months.map((cell, mi) => (
                            <div
                              key={`${cell.year}-${cell.month}`}
                              className="flex flex-col items-center rounded-lg border border-slate-100 bg-slate-50/70 p-1.5 gap-1"
                            >
                              <span className="text-[10px] font-medium text-slate-500">
                                {data.semester.months[mi]?.shortLabel}
                              </span>
                              <CellBadge cell={cell} compact />
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                          <span className="text-slate-500">
                            Lunas{" "}
                            <strong className="font-mono text-slate-800">
                              {row.paidCount}/{row.months.length} bln
                            </strong>
                          </span>
                          <span className="font-mono">
                            <span className="text-slate-500">Sisa: </span>
                            <strong
                              className={
                                row.totalRemaining > 0 ? "text-rose-600" : "text-emerald-700"
                              }
                            >
                              {rupiah(row.totalRemaining)}
                            </strong>
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Legend */}
            <div className="mt-3 px-1 print:px-6 text-[11px] print:text-[9px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
              <span>
                <strong className="text-emerald-800">LUNAS</strong>: sudah dibayar penuh
              </span>
              <span>
                <strong className="text-amber-800">CICIL</strong>: terbayar sebagian, masih ada sisa
              </span>
              <span>
                <strong className="text-rose-700">BELUM</strong>: tagihan terbit, belum dibayar
              </span>
              <span>
                <strong>—</strong>: tagihan bulan tersebut belum dibuat
              </span>
            </div>

            {/* Print-only Signature Block */}
            <div className="hidden print:grid grid-cols-2 gap-12 px-10 mt-8 text-center text-[10px] text-slate-800 break-inside-avoid">
              <div>
                <p>Mengetahui,</p>
                <p className="font-semibold">Kepala / Pimpinan Pesantren</p>
                <div className="h-14" />
                <p className="font-bold underline">( ___________________________ )</p>
              </div>
              <div>
                <p>
                  {data.school.short_name}, {printDateStr}
                </p>
                <p className="font-semibold">Bendahara / Tata Usaha</p>
                <div className="h-14" />
                <p className="font-bold underline">( ___________________________ )</p>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
