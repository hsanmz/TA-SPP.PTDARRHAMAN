import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { parentDashboard } from "@/lib/api/dashboard";

export type ParentStudent = {
  id: string;
  nis: string;
  full_name: string;
  class_name: string | null;
  grade_level: number | null;
};

export type ParentInvoice = {
  id: string;
  student_id: string;
  type: "spp" | "non_spp" | "event";
  title: string;
  description: string | null;
  event_id: string | null;
  group_id: string | null;
  period_month: number | null;
  period_year: number | null;
  amount: number;
  paid_amount: number;
  status: "unpaid" | "partial" | "paid" | "cancelled";
  due_date: string | null;
  grace_until: string | null;
  allow_installment: boolean;
  min_installment: number | null;
  created_at: Date;
};

export type ParentRecentPayment = {
  id: string;
  student_id: string | null;
  amount: number;
  infaq_amount: number;
  method: string;
  status: string;
  receipt_number: string | null;
  batch_receipt_number: string | null;
  created_at: Date;
  student_name: string | null;
  invoice_title: string | null;
};

interface ParentPortalContextValue {
  isMobileLayout: boolean;
  students: ParentStudent[];
  invoices: ParentInvoice[];
  recentPayments: ParentRecentPayment[];
  sppTariffByStudent: Record<string, number | null>;
  pendingPaymentsCount: number;
  selectedStudentId: string;
  setSelectedStudentId: (id: string) => void;
  activeStudent: ParentStudent | null;
  filteredStudents: ParentStudent[];
  filteredInvoices: ParentInvoice[];
  filteredRecentPayments: ParentRecentPayment[];
  isLoading: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

const ParentPortalContext = createContext<ParentPortalContextValue | null>(null);

export function ParentPortalProvider({
  userId,
  isMobileLayout = false,
  children,
}: {
  userId?: string;
  isMobileLayout?: boolean;
  children: ReactNode;
}) {
  const [rawSelectedId, setRawSelectedId] = useState<string>("all");

  const query = useQuery({
    queryKey: ["beranda-parent", userId],
    queryFn: () => parentDashboard(),
    enabled: Boolean(userId),
  });

  const value = useMemo<ParentPortalContextValue>(() => {
    const students = (query.data?.students ?? []) as ParentStudent[];
    const invoices = (query.data?.invoices ?? []) as ParentInvoice[];
    const recentPayments = (query.data?.recentPayments ?? []) as ParentRecentPayment[];
    const sppTariffByStudent = (query.data?.sppTariffByStudent ?? {}) as Record<
      string,
      number | null
    >;
    const pendingPaymentsCount = query.data?.pendingPaymentsCount ?? 0;

    let selectedStudentId = rawSelectedId;
    if (students.length === 1 && students[0]) {
      selectedStudentId = students[0].id;
    } else if (selectedStudentId !== "all" && !students.some((s) => s.id === selectedStudentId)) {
      selectedStudentId = "all";
    }

    const activeStudent =
      selectedStudentId !== "all"
        ? (students.find((s) => s.id === selectedStudentId) ?? null)
        : null;

    const filteredStudents = activeStudent ? [activeStudent] : students;
    const filteredInvoices = activeStudent
      ? invoices.filter((inv) => inv.student_id === activeStudent.id)
      : invoices;
    const filteredRecentPayments = activeStudent
      ? recentPayments.filter((p) => p.student_id === activeStudent.id)
      : recentPayments;

    return {
      isMobileLayout,
      students,
      invoices,
      recentPayments,
      sppTariffByStudent,
      pendingPaymentsCount,
      selectedStudentId,
      setSelectedStudentId: setRawSelectedId,
      activeStudent,
      filteredStudents,
      filteredInvoices,
      filteredRecentPayments,
      isLoading: query.isPending,
      isFetching: query.isFetching,
      refetch: query.refetch,
    };
  }, [isMobileLayout, query.data, query.isPending, query.isFetching, query.refetch, rawSelectedId]);

  return <ParentPortalContext.Provider value={value}>{children}</ParentPortalContext.Provider>;
}

export function useParentPortal(): ParentPortalContextValue {
  const ctx = useContext(ParentPortalContext);
  if (!ctx) {
    return {
      isMobileLayout: false,
      students: [],
      invoices: [],
      recentPayments: [],
      sppTariffByStudent: {},
      pendingPaymentsCount: 0,
      selectedStudentId: "all",
      setSelectedStudentId: () => {},
      activeStudent: null,
      filteredStudents: [],
      filteredInvoices: [],
      filteredRecentPayments: [],
      isLoading: false,
      isFetching: false,
      refetch: async () => {},
    };
  }
  return ctx;
}
