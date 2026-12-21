import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  HeartHandshake,
  Lock,
  QrCode,
  Receipt,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useParentPortal, type ParentInvoice } from "@/contexts/ParentPortalContext";
import { createParentGatewayPayment, simulateParentGatewaySuccess } from "@/lib/api/payments";
import { useAuth } from "@/lib/useAuth";
import { BULAN, rupiah } from "@/lib/format";
import { MAX_AMOUNT, MAX_NOTE } from "@/lib/validation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { PageLoader } from "@/components/ui/page-loader";
import { cn } from "@/lib/utils";

type BayarSearch = {
  studentId?: string;
  invoiceId?: string;
  sppKey?: string;
  gateway?: string;
  ref?: string;
};

export const Route = createFileRoute("/_authenticated/bayar")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>): BayarSearch => ({
    studentId: typeof search["studentId"] === "string" ? search["studentId"] : undefined,
    invoiceId: typeof search["invoiceId"] === "string" ? search["invoiceId"] : undefined,
    sppKey: typeof search["sppKey"] === "string" ? search["sppKey"] : undefined,
    gateway: typeof search["gateway"] === "string" ? search["gateway"] : undefined,
    ref: typeof search["ref"] === "string" ? search["ref"] : undefined,
  }),
  head: () => ({
    meta: [{ title: "Bayar Tagihan — PayPTD" }],
  }),
  component: BayarRoute,
});

type SimulationState = {
  externalId: string;
  total: number;
  studentName: string;
  items: { title: string; amount: number; infaq: number }[];
} | null;

function BayarRoute() {
  const { role, user, loading, isAdmin } = useAuth();

  if (loading) return <PageLoader />;

  if (isAdmin) {
    return (
      <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Bayar" user={user}>
        <EmptyState
          icon={QrCode}
          title="Halaman Pembayaran Khusus Wali Santri"
          description="Untuk mencatat pembayaran dari akun admin, gunakan menu Pembayaran > Catat Pembayaran."
        />
      </AppShell>
    );
  }

  return (
    <AppShell role="parent" title="Bayar" user={user}>
      <ParentBayarPage />
    </AppShell>
  );
}

function ParentBayarPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const search = Route.useSearch();
  const {
    students,
    invoices,
    sppTariffByStudent,
    selectedStudentId: headerStudentId,
    setSelectedStudentId,
    isMobileLayout,
    isLoading,
    refetch,
  } = useParentPortal();

  const [payStudentId, setPayStudentId] = useState<string>("");
  const [periodYear, setPeriodYear] = useState<number>(new Date().getFullYear());
  const [sppMonths, setSppMonths] = useState<string[]>([]);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [itemAmounts, setItemAmounts] = useState<Record<string, string>>({});
  const [infaq, setInfaq] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [appliedSearchKey, setAppliedSearchKey] = useState<string>("");
  const [simSheet, setSimSheet] = useState<SimulationState>(null);

  useEffect(() => {
    if (search.gateway === "failed") {
      toast.error("Pembayaran melalui Xendit dibatalkan atau kedaluwarsa. Silakan coba kembali.");
    }
  }, [search.gateway]);

  // Sinkronkan siswa aktif (di halaman Bayar selalu tepat 1 siswa)
  useEffect(() => {
    if (students.length === 0) return;

    if (search.studentId && students.some((s) => s.id === search.studentId)) {
      if (payStudentId !== search.studentId) {
        setPayStudentId(search.studentId);
      }
      return;
    }

    if (students.length === 1 && students[0]) {
      if (payStudentId !== students[0].id) {
        setPayStudentId(students[0].id);
      }
      return;
    }

    if (headerStudentId !== "all" && students.some((s) => s.id === headerStudentId)) {
      if (payStudentId !== headerStudentId) {
        setPayStudentId(headerStudentId);
        setSppMonths([]);
        setSelectedItems([]);
        setItemAmounts({});
      }
      return;
    }

    if (!payStudentId || !students.some((s) => s.id === payStudentId)) {
      setPayStudentId(students[0]!.id);
    }
  }, [students, search.studentId, headerStudentId, payStudentId]);

  // Terapkan pre-select dari link Beranda / Tagihan (?invoiceId=... atau ?sppKey=...)
  useEffect(() => {
    const sig = `${search.studentId ?? ""}|${search.invoiceId ?? ""}|${search.sppKey ?? ""}`;
    if (!payStudentId || sig === "||" || appliedSearchKey === sig) return;

    if (search.sppKey) {
      const [yStr, mStr] = search.sppKey.split("-");
      const yr = Number(yStr);
      const mo = Number(mStr);
      if (Number.isInteger(yr) && Number.isInteger(mo) && mo >= 1 && mo <= 12) {
        setPeriodYear(yr);
        setSppMonths((curr) => (curr.includes(search.sppKey!) ? curr : [...curr, search.sppKey!]));
      }
      setAppliedSearchKey(sig);
      return;
    }

    if (search.invoiceId) {
      const inv = invoices.find((i) => i.id === search.invoiceId && i.student_id === payStudentId);
      if (inv && (inv.status === "unpaid" || inv.status === "partial")) {
        if (inv.type === "spp" && inv.period_year && inv.period_month) {
          const key = `${inv.period_year}-${inv.period_month}`;
          setPeriodYear(inv.period_year);
          setSppMonths((curr) => (curr.includes(key) ? curr : [...curr, key]));
        } else {
          const remaining = Math.max(0, inv.amount - inv.paid_amount);
          setSelectedItems((curr) => (curr.includes(inv.id) ? curr : [...curr, inv.id]));
          setItemAmounts((curr) => ({ ...curr, [inv.id]: String(remaining) }));
        }
      }
      setAppliedSearchKey(sig);
    }
  }, [payStudentId, search.studentId, search.invoiceId, search.sppKey, invoices, appliedSearchKey]);

  const activeStudent = useMemo(
    () => students.find((s) => s.id === payStudentId) ?? null,
    [students, payStudentId],
  );

  const studentInvoices = useMemo(
    () => invoices.filter((i) => i.student_id === payStudentId),
    [invoices, payStudentId],
  );

  const sppByPeriod = useMemo(() => {
    const map = new Map<string, ParentInvoice>();
    for (const inv of studentInvoices) {
      if (inv.type === "spp" && inv.period_year && inv.period_month) {
        map.set(`${inv.period_year}-${inv.period_month}`, inv);
      }
    }
    return map;
  }, [studentInvoices]);

  const otherInvoices = useMemo(
    () =>
      studentInvoices.filter(
        (inv) =>
          inv.type !== "spp" &&
          (inv.status === "unpaid" || inv.status === "partial") &&
          inv.amount > inv.paid_amount,
      ),
    [studentInvoices],
  );

  const generalSppAmount = payStudentId ? (sppTariffByStudent[payStudentId] ?? null) : null;

  const monthRows = BULAN.map((label, index) => {
    const month = index + 1;
    const key = `${periodYear}-${month}`;
    const existing = sppByPeriod.get(key);
    const remaining = existing ? existing.amount - existing.paid_amount : null;
    const paid = Boolean(existing && remaining !== null && remaining <= 0);
    const hasOpenBill = Boolean(existing && !paid);
    const disabled = paid || (!existing && generalSppAmount === null);
    const amount = existing ? (remaining ?? 0) : generalSppAmount;
    return { label, month, key, existing, paid, hasOpenBill, disabled, amount };
  });

  const handleSelectStudent = (nextId: string) => {
    if (nextId === payStudentId) return;
    setPayStudentId(nextId);
    setSelectedStudentId(nextId);
    setSppMonths([]);
    setSelectedItems([]);
    setItemAmounts({});
  };

  const toggleSppMonth = (key: string) => {
    setSppMonths((curr) => (curr.includes(key) ? curr.filter((k) => k !== key) : [...curr, key]));
  };

  const selectNextSppMonths = (count: number) => {
    if (generalSppAmount === null && studentInvoices.length === 0) return;
    const now = new Date();
    const picked: string[] = [];
    let year = now.getFullYear();
    let month = now.getMonth() + 1;
    let safety = 0;
    while (picked.length < count && safety < 24) {
      const key = `${year}-${month}`;
      const existing = sppByPeriod.get(key);
      const remaining = existing ? existing.amount - existing.paid_amount : null;
      const isPaid = Boolean(existing && remaining !== null && remaining <= 0);
      const canPay = existing ? !isPaid : generalSppAmount !== null;
      if (canPay) {
        picked.push(key);
      }
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
      safety += 1;
    }
    setSppMonths((curr) => [...new Set([...curr, ...picked])]);
  };

  const toggleItem = (invoice: ParentInvoice) => {
    const remaining = Math.max(0, invoice.amount - invoice.paid_amount);
    setSelectedItems((curr) => {
      if (curr.includes(invoice.id)) {
        return curr.filter((id) => id !== invoice.id);
      }
      setItemAmounts((amounts) => ({ ...amounts, [invoice.id]: String(remaining) }));
      return [...curr, invoice.id];
    });
  };

  const sppTotal = sppMonths.reduce((sum, key) => {
    const [yStr, mStr] = key.split("-");
    const existing = sppByPeriod.get(key);
    if (existing) return sum + Math.max(0, existing.amount - existing.paid_amount);
    if (Number(yStr) === periodYear) {
      const row = monthRows.find((r) => r.month === Number(mStr));
      return sum + (row?.amount ?? 0);
    }
    return sum + (generalSppAmount ?? 0);
  }, 0);

  const itemsTotal = selectedItems.reduce(
    (sum, id) => sum + (Number(itemAmounts[id] || 0) || 0),
    0,
  );
  const infaqNumber = Number(infaq || 0);
  const grandTotal = sppTotal + itemsTotal + infaqNumber;
  const totalSelectedCount = sppMonths.length + selectedItems.length;

  const invalidItem = selectedItems.some((invoiceId) => {
    const invoice = studentInvoices.find((item) => item.id === invoiceId);
    if (!invoice) return true;
    const remaining = invoice.amount - invoice.paid_amount;
    const amount = Number(itemAmounts[invoiceId] || 0);
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) return true;
    if (!invoice.allow_installment && amount !== remaining) return true;
    const minInst = invoice.min_installment ?? 0;
    if (invoice.allow_installment && minInst > 0) {
      if (remaining <= minInst && amount !== remaining) return true;
      if (remaining > minInst && amount < minInst) return true;
    }
    return false;
  });

  const canSubmit =
    Boolean(payStudentId) &&
    totalSelectedCount > 0 &&
    !invalidItem &&
    infaqNumber >= 0 &&
    infaqNumber <= MAX_AMOUNT &&
    grandTotal > 0;

  const resetForm = () => {
    setSppMonths([]);
    setSelectedItems([]);
    setItemAmounts({});
    setInfaq("");
    setNote("");
  };

  const checkoutMutation = useMutation({
    mutationFn: async () => {
      const spp_periods = sppMonths.map((key) => {
        const [year, month] = key.split("-").map(Number);
        return { year: year!, month: month! };
      });
      const items = selectedItems.map((invoiceId) => ({
        invoice_id: invoiceId,
        amount: Number(itemAmounts[invoiceId] || 0),
        infaq_amount: 0,
      }));
      return createParentGatewayPayment({
        data: {
          student_id: payStudentId,
          infaq_amount: infaqNumber,
          note: note.trim() || undefined,
          spp_periods,
          items,
          origin: typeof window !== "undefined" ? window.location.origin : undefined,
        },
      });
    },
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["beranda-parent"] });

      if (res.mode === "xendit" && res.invoiceUrl) {
        toast.success("Membuka halaman pembayaran Xendit...");
        window.location.href = res.invoiceUrl;
        return;
      }

      setSimSheet({
        externalId: res.externalId,
        total: res.total,
        studentName: res.studentName,
        items: res.items,
      });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Gagal memproses checkout pembayaran.");
    },
  });

  const simulateSuccessMutation = useMutation({
    mutationFn: (externalId: string) => simulateParentGatewaySuccess({ data: { externalId } }),
    onSuccess: async (res) => {
      setSimSheet(null);
      resetForm();
      await Promise.all([
        refetch(),
        qc.invalidateQueries({ queryKey: ["payments"] }),
        qc.invalidateQueries({ queryKey: ["parent-recent-payments"] }),
      ]);
      toast.success("Pembayaran Xendit berhasil dikonfirmasi!", {
        action: res.receiptNumber
          ? {
              label: "Lihat Kuitansi",
              onClick: () =>
                void navigate({
                  to: "/kuitansi/$nomor",
                  params: { nomor: res.receiptNumber! },
                }),
            }
          : undefined,
      });
      void navigate({ to: "/pembayaran" });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (isLoading) return <PageLoader />;

  if (students.length === 0) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="Belum ada santri terhubung"
        description="Akun wali murid Anda belum dikaitkan dengan data santri sehingga belum dapat melakukan pembayaran."
      />
    );
  }

  return (
    <div className={cn("w-full min-w-0 space-y-4", isMobileLayout && "pb-4")}>
      <div>
        <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          Bayar Tagihan
        </h1>
        <p className="mt-0.5 text-xs text-slate-500">
          Pilih tagihan santri lalu lanjutkan ke pembayaran online.
        </p>
      </div>

      {/* Pilihan Anak: nama lengkap selalu terbaca penuh tanpa terpotong */}
      {students.length === 1 && activeStudent ? (
        <div className="flex items-center gap-3 rounded-2xl border border-emerald-primary/20 bg-white p-3.5 shadow-xs">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-light text-emerald-primary">
            <GraduationCap className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="truncate font-heading text-sm font-bold text-slate-900">
              {activeStudent.full_name}
            </p>
            <p className="text-xs text-slate-500">
              NIS <span className="font-mono">{activeStudent.nis}</span>
              {activeStudent.class_name ? ` · Kelas ${activeStudent.class_name}` : ""}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs">
          <Label className="text-xs font-semibold text-slate-700">
            Pilih Santri yang Akan Dibayar
          </Label>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {students.map((st) => {
              const active = payStudentId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSelectStudent(st.id)}
                  className={cn(
                    "flex min-h-[48px] min-w-0 items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left transition-all cursor-pointer",
                    active
                      ? "border-emerald-primary bg-emerald-light/70 text-emerald-dark ring-1 ring-emerald-primary/30"
                      : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <GraduationCap
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-emerald-primary" : "text-slate-400",
                      )}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900">{st.full_name}</p>
                      <p className="text-[11px] text-slate-500">
                        NIS <span className="font-mono">{st.nis}</span>
                        {st.class_name ? ` · Kelas ${st.class_name}` : ""}
                      </p>
                    </div>
                  </div>
                  {active && (
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-primary text-white">
                      <Check className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div
        className={cn(
          "grid min-w-0 gap-4",
          !isMobileLayout && "lg:grid-cols-[1fr_360px] lg:items-start",
        )}
      >
        <div className="min-w-0 space-y-4">
          {/* Bagian 1: Tagihan SPP */}
          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h2 className="font-heading text-sm font-bold text-slate-900">
                  Tagihan SPP Bulanan
                </h2>
                <p className="text-[11px] text-slate-500">
                  Ketuk satu atau beberapa bulan sekaligus.
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 min-w-[52px] rounded-lg px-2 text-xs"
                  onClick={() => setPeriodYear((y) => y - 1)}
                >
                  {periodYear - 1}
                </Button>
                <span className="min-w-12 text-center text-xs font-bold text-slate-900 num">
                  {periodYear}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-10 min-w-[52px] rounded-lg px-2 text-xs"
                  onClick={() => setPeriodYear((y) => y + 1)}
                >
                  {periodYear + 1}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {[1, 3, 5].map((n) => (
                <Button
                  key={n}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={generalSppAmount === null && studentInvoices.length === 0}
                  className="h-10 rounded-full border-emerald-200 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                  onClick={() => selectNextSppMonths(n)}
                >
                  +{n} Bulan
                </Button>
              ))}
              {sppMonths.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-10 rounded-full px-3 text-xs text-slate-500"
                  onClick={() => setSppMonths([])}
                >
                  Reset ({sppMonths.length})
                </Button>
              )}
            </div>

            {generalSppAmount === null && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
                Tarif SPP otomatis untuk santri ini belum diatur admin. Bulan yang sudah memiliki
                tagihan tetap bisa dipilih.
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              {monthRows.map((row) => {
                const active = sppMonths.includes(row.key);
                return (
                  <button
                    key={row.key}
                    type="button"
                    disabled={row.disabled}
                    onClick={() => toggleSppMonth(row.key)}
                    className={cn(
                      "relative flex min-h-[60px] min-w-0 flex-col items-start justify-between rounded-xl border p-2.5 text-left transition-colors",
                      active
                        ? "border-emerald-primary bg-emerald-light/70 ring-1 ring-emerald-primary/30"
                        : row.paid
                          ? "border-emerald-100 bg-emerald-50/40 text-emerald-700/70"
                          : row.hasOpenBill
                            ? "border-rose-200/80 bg-rose-light/30 hover:bg-rose-light/50"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                      row.disabled
                        ? "cursor-not-allowed opacity-65"
                        : "cursor-pointer active:scale-[0.98]",
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-1">
                      <span className="truncate text-xs font-bold text-slate-900">
                        {row.label.slice(0, 3)}
                      </span>
                      {active ? (
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-primary text-white">
                          <Check className="h-2.5 w-2.5" strokeWidth={3} />
                        </span>
                      ) : row.paid ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-primary/70" />
                      ) : row.hasOpenBill ? (
                        <span
                          className="h-2 w-2 shrink-0 rounded-full bg-rose-danger"
                          title="Tagihan sudah terbit"
                        />
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "mt-1 w-full truncate font-sans text-[10.5px] font-medium tracking-tight num",
                        row.hasOpenBill && !active ? "text-rose-dark" : "text-slate-600",
                      )}
                    >
                      {row.paid ? "Lunas" : row.amount !== null ? rupiah(row.amount) : "—"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bagian 2: Tagihan Non-SPP / Event */}
          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div>
              <h2 className="font-heading text-sm font-bold text-slate-900">
                Tagihan Non-SPP / Event
              </h2>
              <p className="text-[11px] text-slate-500">
                Centang tagihan kegiatan atau non-SPP yang ingin dibayar. Tagihan berstatus cicilan
                dapat diisi nominal sebagian.
              </p>
            </div>

            {otherInvoices.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-3.5 text-center text-xs text-slate-500">
                Tidak ada tagihan Non-SPP atau Event yang terbuka untuk santri ini.
              </div>
            ) : (
              <div className="space-y-2.5">
                {otherInvoices.map((invoice) => {
                  const selected = selectedItems.includes(invoice.id);
                  const remaining = Math.max(0, invoice.amount - invoice.paid_amount);
                  const minInst = invoice.min_installment ?? 0;
                  const mustPayAll =
                    !invoice.allow_installment || (minInst > 0 && remaining <= minInst);
                  const amountValue = mustPayAll
                    ? String(remaining)
                    : (itemAmounts[invoice.id] ?? String(remaining));
                  const amountNumber = Number(amountValue || 0);
                  const invalid =
                    selected &&
                    (amountNumber <= 0 ||
                      amountNumber > remaining ||
                      (mustPayAll && amountNumber !== remaining) ||
                      (!mustPayAll && minInst > 0 && amountNumber < minInst));

                  return (
                    <div
                      key={invoice.id}
                      className={cn(
                        "rounded-xl border p-3.5 transition-colors",
                        selected
                          ? "border-emerald-primary bg-emerald-light/40"
                          : "border-slate-200 bg-white",
                      )}
                    >
                      <label className="flex min-h-[44px] cursor-pointer items-start gap-3">
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={() => toggleItem(invoice)}
                          className="mt-0.5 h-5 w-5 shrink-0 rounded accent-emerald-600"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant="outline"
                              className={cn(
                                "rounded-md px-2 py-0 text-[10px] font-bold",
                                invoice.type === "event"
                                  ? "border-purple-200 bg-purple-50 text-purple-700"
                                  : "border-blue-200 bg-blue-50 text-blue-700",
                              )}
                            >
                              {invoice.type === "event" ? "Event" : "Non-SPP"}
                            </Badge>
                            <span className="text-xs font-bold text-slate-900">
                              {invoice.title}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-500">
                            Sisa{" "}
                            <strong className="font-sans font-semibold text-slate-800 num">
                              {rupiah(remaining)}
                            </strong>{" "}
                            dari <span className="num">{rupiah(invoice.amount)}</span>
                            {invoice.allow_installment
                              ? minInst > 0
                                ? remaining <= minInst
                                  ? " · wajib lunas"
                                  : ` · cicil min. ${rupiah(minInst)}`
                                : " · boleh dicicil"
                              : " · lunas sekaligus"}
                          </p>
                        </div>
                      </label>

                      {selected && (
                        <div className="mt-3 flex items-center gap-2 pl-8">
                          <Label
                            htmlFor={`bayar-item-${invoice.id}`}
                            className="shrink-0 text-xs font-medium text-slate-600"
                          >
                            Nominal
                          </Label>
                          <CurrencyInput
                            id={`bayar-item-${invoice.id}`}
                            className="h-10 rounded-xl bg-white font-sans text-xs font-semibold num"
                            value={amountNumber}
                            maxLength={9}
                            disabled={mustPayAll}
                            onValueChange={(val) =>
                              setItemAmounts((curr) => ({
                                ...curr,
                                [invoice.id]: val > 0 ? String(val) : "",
                              }))
                            }
                          />
                          {!mustPayAll && amountNumber !== remaining && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setItemAmounts((curr) => ({
                                  ...curr,
                                  [invoice.id]: String(remaining),
                                }))
                              }
                              className="h-10 shrink-0 rounded-xl px-2.5 text-[11px] font-semibold"
                            >
                              Lunasi
                            </Button>
                          )}
                        </div>
                      )}

                      {invalid && (
                        <p className="mt-1.5 pl-8 text-[11px] font-medium text-rose-danger">
                          {mustPayAll
                            ? "Tagihan ini harus dibayar lunas sejumlah sisa tagihan."
                            : minInst > 0
                              ? `Nominal cicilan minimal ${rupiah(minInst)} dan maksimal ${rupiah(remaining)}.`
                              : "Nominal harus lebih dari 0 dan tidak melebihi sisa tagihan."}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        <div className={cn("min-w-0 space-y-4", !isMobileLayout && "lg:sticky lg:top-20")}>
          {/* Bagian 3: Infaq Sukarela & Catatan Transaksi */}
          <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
            <div className="space-y-2">
              <Label
                htmlFor="parent-infaq"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"
              >
                <HeartHandshake className="h-4 w-4 text-emerald-primary" />
                <span>Infaq Sukarela (opsional)</span>
              </Label>
              <CurrencyInput
                id="parent-infaq"
                className="h-11 rounded-xl font-sans font-semibold num"
                placeholder="0"
                value={infaqNumber}
                maxLength={9}
                onValueChange={(val) => setInfaq(val > 0 ? String(val) : "")}
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {[10000, 25000, 50000, 100000].map((nom) => (
                  <button
                    key={nom}
                    type="button"
                    onClick={() => setInfaq(String(nom))}
                    className={cn(
                      "min-h-[40px] rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer num",
                      infaqNumber === nom
                        ? "border-emerald-primary bg-emerald-light text-emerald-dark"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
                    )}
                  >
                    +{rupiah(nom)}
                  </button>
                ))}
                {infaqNumber > 0 && (
                  <button
                    type="button"
                    onClick={() => setInfaq("")}
                    className="min-h-[40px] rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <Label htmlFor="parent-note" className="text-xs font-semibold text-slate-700">
                Catatan Transaksi (opsional)
              </Label>
              <Input
                id="parent-note"
                value={note}
                maxLength={MAX_NOTE}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Contoh: Pembayaran SPP & infaq bulan ini"
                className="h-11 rounded-xl"
              />
            </div>
          </section>

          {/* Ringkasan Rincian */}
          <section className="space-y-3 rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm">
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex items-center justify-between">
                <span>SPP dipilih ({sppMonths.length} bulan)</span>
                <span className="font-sans font-semibold text-slate-900 num">
                  {rupiah(sppTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Non-SPP / Event ({selectedItems.length} item)</span>
                <span className="font-sans font-semibold text-slate-900 num">
                  {rupiah(itemsTotal)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Infaq Sukarela</span>
                <span className="font-sans font-semibold text-slate-900 num">
                  {rupiah(infaqNumber)}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-sm font-bold text-slate-900">
                <span>Total Pembayaran</span>
                <span className="font-sans text-lg text-emerald-primary num">
                  {rupiah(grandTotal)}
                </span>
              </div>
            </div>

            {!isMobileLayout && (
              <Button
                type="button"
                disabled={!canSubmit || checkoutMutation.isPending}
                onClick={() => checkoutMutation.mutate()}
                className="h-12 w-full rounded-2xl bg-emerald-primary hover:bg-emerald-dark text-sm font-bold text-white shadow-sm gap-2"
              >
                <Lock className="h-4 w-4" />
                <span>
                  {checkoutMutation.isPending
                    ? "Memproses Pembayaran..."
                    : grandTotal > 0
                      ? `Bayar Sekarang · ${rupiah(grandTotal)}`
                      : "Pilih Tagihan Terlebih Dahulu"}
                </span>
              </Button>
            )}
          </section>
        </div>
      </div>

      {/* Sticky Mobile Checkout Dock: selalu terjangkau satu jempol saat scroll panjang */}
      {isMobileLayout && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-4 border-t border-slate-200/90 bg-white/95 px-4 py-3 backdrop-blur-md shadow-[0_-6px_20px_-8px_rgba(15,23,42,0.12)]">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">
                {totalSelectedCount > 0
                  ? `Total (${totalSelectedCount} item${infaqNumber > 0 ? " + infaq" : ""})`
                  : "Belum ada tagihan dipilih"}
              </p>
              <p className="truncate font-sans text-lg font-bold text-emerald-primary num">
                {rupiah(grandTotal)}
              </p>
            </div>
            <Button
              type="button"
              disabled={!canSubmit || checkoutMutation.isPending}
              onClick={() => checkoutMutation.mutate()}
              className="h-12 shrink-0 rounded-xl bg-emerald-primary hover:bg-emerald-dark px-5 text-xs font-bold text-white shadow-sm gap-1.5"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{checkoutMutation.isPending ? "Memproses..." : "Bayar Sekarang"}</span>
            </Button>
          </div>
        </div>
      )}

      {/* Sheet/Modal Checkout Xendit Mode Simulasi */}
      <MobileSheet
        isOpen={simSheet !== null}
        onClose={() => setSimSheet(null)}
        isMobile={isMobileLayout}
        title="Checkout Xendit (Simulasi)"
        description="Mode simulasi aktif karena XENDIT_SECRET_KEY belum dikonfigurasi di server."
        size="md"
        footer={
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-xl font-semibold"
              disabled={simulateSuccessMutation.isPending}
              onClick={() => {
                setSimSheet(null);
                resetForm();
                void navigate({ to: "/pembayaran" });
              }}
            >
              Simpan sebagai Menunggu
            </Button>
            <Button
              type="button"
              className="h-11 rounded-xl font-semibold gap-1.5"
              disabled={simulateSuccessMutation.isPending || !simSheet}
              onClick={() => simSheet && simulateSuccessMutation.mutate(simSheet.externalId)}
            >
              <Sparkles className="h-4 w-4" />
              <span>
                {simulateSuccessMutation.isPending
                  ? "Mengonfirmasi..."
                  : "Simulasikan Bayar Sukses"}
              </span>
            </Button>
          </div>
        }
      >
        {simSheet && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-light/40 p-4 text-center">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">
                Total Tagihan Xendit
              </p>
              <p className="mt-1 font-sans text-2xl font-bold text-emerald-dark num">
                {rupiah(simSheet.total)}
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500">{simSheet.externalId}</p>
            </div>

            <div className="space-y-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <p className="font-semibold text-slate-700">Santri: {simSheet.studentName}</p>
              {simSheet.items.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between text-slate-600">
                  <span className="truncate pr-2">{it.title}</span>
                  <span className="font-sans font-semibold text-slate-900 num">
                    {rupiah(it.amount + it.infaq)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1">
                QRIS
              </span>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1">
                VA BCA / BRI / BNI
              </span>
              <span className="rounded-full border border-slate-200 bg-white px-2.5 py-1">
                E-Wallet
              </span>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
              <Receipt className="h-3.5 w-3.5 shrink-0 text-emerald-primary" />
              <span>
                Saat produksi dengan <code>XENDIT_SECRET_KEY</code>, tombol Bayar langsung membuka
                halaman resmi Xendit <ExternalLink className="inline h-3 w-3" />.
              </span>
            </p>
          </div>
        )}
      </MobileSheet>
    </div>
  );
}
