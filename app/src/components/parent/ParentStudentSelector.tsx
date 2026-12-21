import { useState } from "react";
import { Check, ChevronDown, GraduationCap, Users } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { useParentPortal } from "@/contexts/ParentPortalContext";
import { cn } from "@/lib/utils";

export function ParentStudentSelector({ className }: { className?: string }) {
  const { students, selectedStudentId, setSelectedStudentId, activeStudent, isMobileLayout } =
    useParentPortal();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (students.length === 0) return null;

  if (students.length === 1 && students[0]) {
    return (
      <div
        className={cn(
          "flex min-h-[38px] max-w-[200px] sm:max-w-[260px] items-center gap-1.5 rounded-full border border-emerald-primary/20 bg-emerald-light/60 px-3 py-1.5 text-xs font-semibold text-emerald-dark",
          className,
        )}
      >
        <GraduationCap className="h-3.5 w-3.5 shrink-0 text-emerald-primary" />
        <span className="truncate">{students[0].full_name}</span>
      </div>
    );
  }

  const triggerPill = (onClick?: () => void) => (
    <button
      type="button"
      onClick={onClick}
      aria-label="Pilih santri"
      className={cn(
        "flex min-h-[40px] max-w-[210px] sm:max-w-[260px] items-center gap-1.5 rounded-full border border-emerald-primary/25 bg-emerald-light/70 py-1.5 pl-3 pr-2.5 text-xs font-semibold text-emerald-dark shadow-xs transition-all hover:bg-emerald-light active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-primary/40 cursor-pointer",
        className,
      )}
    >
      {activeStudent ? (
        <GraduationCap className="h-3.5 w-3.5 shrink-0 text-emerald-primary" />
      ) : (
        <Users className="h-3.5 w-3.5 shrink-0 text-emerald-primary" />
      )}
      <span className="truncate">
        {activeStudent ? activeStudent.full_name : `Semua Anak (${students.length})`}
      </span>
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-emerald-primary/80" />
    </button>
  );

  if (isMobileLayout) {
    return (
      <>
        {triggerPill(() => setSheetOpen(true))}
        <MobileSheet
          isOpen={sheetOpen}
          onClose={() => setSheetOpen(false)}
          isMobile={true}
          title="Pilih Santri"
          description="Filter tagihan dan riwayat berdasarkan santri."
        >
          <div className="space-y-2 pb-2">
            <button
              type="button"
              onClick={() => {
                setSelectedStudentId("all");
                setSheetOpen(false);
              }}
              className={cn(
                "flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors cursor-pointer",
                selectedStudentId === "all"
                  ? "border-emerald-primary bg-emerald-light/60"
                  : "border-slate-200 bg-white hover:bg-slate-50",
              )}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-primary/10 text-emerald-primary">
                <Users className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900">
                  Semua Anak ({students.length} santri)
                </p>
                <p className="text-xs text-slate-500">Gabungan seluruh tagihan &amp; riwayat</p>
              </div>
              {selectedStudentId === "all" && (
                <Check className="h-5 w-5 shrink-0 text-emerald-primary" />
              )}
            </button>

            {students.map((st) => {
              const selected = selectedStudentId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setSelectedStudentId(st.id);
                    setSheetOpen(false);
                  }}
                  className={cn(
                    "flex min-h-[56px] w-full items-center gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors cursor-pointer",
                    selected
                      ? "border-emerald-primary bg-emerald-light/60"
                      : "border-slate-200 bg-white hover:bg-slate-50",
                  )}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-emerald-primary">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-slate-900">{st.full_name}</p>
                    <p className="truncate text-xs text-slate-500">
                      NIS <span className="font-mono">{st.nis}</span>
                      {st.class_name ? ` · Kelas ${st.class_name}` : ""}
                    </p>
                  </div>
                  {selected && <Check className="h-5 w-5 shrink-0 text-emerald-primary" />}
                </button>
              );
            })}
          </div>
        </MobileSheet>
      </>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{triggerPill()}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-64 rounded-2xl p-1.5">
        <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Pilih Tampilan Santri
        </DropdownMenuLabel>
        <DropdownMenuItem
          onSelect={() => setSelectedStudentId("all")}
          className={cn(
            "cursor-pointer rounded-xl px-2.5 py-2.5",
            selectedStudentId === "all" && "bg-emerald-light/60 font-semibold",
          )}
        >
          <Users className="h-4 w-4 text-emerald-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900">
              Semua Anak ({students.length} santri)
            </p>
            <p className="text-[11px] text-slate-500">Gabungan tagihan &amp; riwayat</p>
          </div>
          {selectedStudentId === "all" && (
            <Check className="h-4 w-4 shrink-0 text-emerald-primary" />
          )}
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1" />
        {students.map((st) => {
          const selected = selectedStudentId === st.id;
          return (
            <DropdownMenuItem
              key={st.id}
              onSelect={() => setSelectedStudentId(st.id)}
              className={cn(
                "cursor-pointer rounded-xl px-2.5 py-2",
                selected && "bg-emerald-light/60 font-semibold",
              )}
            >
              <GraduationCap className="h-4 w-4 text-emerald-primary" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-slate-900">{st.full_name}</p>
                <p className="truncate text-[11px] text-slate-500">
                  NIS {st.nis}
                  {st.class_name ? ` · ${st.class_name}` : ""}
                </p>
              </div>
              {selected && <Check className="h-4 w-4 shrink-0 text-emerald-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
