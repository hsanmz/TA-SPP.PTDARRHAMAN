import { useEffect, type ReactNode } from "react";
import { Link, useRouter, useRouterState } from "@tanstack/react-router";
import { FileText, History, Home, QrCode, UserRound } from "lucide-react";
import { BrandMark } from "@/components/dashboard/brand-mark";
import { ParentStudentSelector } from "@/components/parent/ParentStudentSelector";
import { BRAND_ASSETS } from "@/lib/brand";
import { useParentPortal } from "@/contexts/ParentPortalContext";
import { cn } from "@/lib/utils";

interface ParentMobileShellProps {
  children: ReactNode;
}

export function ParentMobileShell({ children }: ParentMobileShellProps) {
  const router = useRouter();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { invoices } = useParentPortal();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        router.preloadRoute({ to: "/beranda" }),
        router.preloadRoute({ to: "/tagihan" }),
        router.preloadRoute({ to: "/bayar" }),
        router.preloadRoute({ to: "/pembayaran" }),
        router.preloadRoute({ to: "/profil" }),
      ]);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [router]);

  const isActive = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const showStudentSelector = !isActive("/profil") && !isActive("/bayar");
  const unpaidCount = invoices.filter(
    (inv) => inv.status === "unpaid" || inv.status === "partial",
  ).length;

  return (
    <div className="flex h-dvh w-full max-w-full flex-col overflow-hidden bg-ivory">
      {/* Compact Sticky Header */}
      <header className="z-30 shrink-0 border-b border-slate-200/80 bg-white pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-14 w-full max-w-lg items-center justify-between gap-3 px-4">
          <Link to="/beranda" className="flex min-h-[44px] shrink-0 items-center gap-2.5 pr-1">
            <BrandMark
              faviconUrl={BRAND_ASSETS.faviconUrl}
              logoUrl={BRAND_ASSETS.logoUrl}
              name="PayPTD"
              size="sm"
            />
            <span className="font-heading text-base font-bold tracking-tight text-slate-900">
              PayPTD
            </span>
          </Link>

          {showStudentSelector && <ParentStudentSelector className="min-w-0 max-w-[60%]" />}
        </div>
      </header>

      {/* Scrollable Content Area */}
      <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
        <div className="mx-auto w-full max-w-lg px-4 pt-4 pb-10">{children}</div>
      </main>

      {/* Fixed Bottom Mobile Navbar: 5 Tab dengan Tombol Tengah Kontras (Bayar) */}
      <nav
        aria-label="Navigasi Utama"
        className="relative z-30 shrink-0 border-t border-slate-200/90 bg-white pb-[env(safe-area-inset-bottom)]"
      >
        <div className="mx-auto grid h-16 w-full max-w-lg grid-cols-5 items-center px-1">
          {/* 1. Beranda */}
          <Link
            to="/beranda"
            className={cn(
              "flex h-full min-w-0 flex-col items-center justify-center gap-1 text-[11px] transition-colors",
              isActive("/beranda")
                ? "font-semibold text-emerald-primary"
                : "font-medium text-slate-500 hover:text-slate-800",
            )}
          >
            <Home className="h-5 w-5 shrink-0" strokeWidth={isActive("/beranda") ? 2.2 : 1.8} />
            <span className="truncate">Beranda</span>
          </Link>

          {/* 2. Tagihan */}
          <Link
            to="/tagihan"
            className={cn(
              "relative flex h-full min-w-0 flex-col items-center justify-center gap-1 text-[11px] transition-colors",
              isActive("/tagihan")
                ? "font-semibold text-emerald-primary"
                : "font-medium text-slate-500 hover:text-slate-800",
            )}
          >
            <span className="relative">
              <FileText
                className="h-5 w-5 shrink-0"
                strokeWidth={isActive("/tagihan") ? 2.2 : 1.8}
              />
              {unpaidCount > 0 && (
                <span className="absolute -right-2 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-danger px-1 text-[9px] font-bold leading-none text-white ring-2 ring-white">
                  {unpaidCount > 9 ? "9+" : unpaidCount}
                </span>
              )}
            </span>
            <span className="truncate">Tagihan</span>
          </Link>

          {/* 3. Bayar (Tombol Tengah Kontras) */}
          <Link
            to="/bayar"
            className="group flex h-full min-w-0 flex-col items-center justify-end pb-1.5"
          >
            <span
              className={cn(
                "-mt-4 flex h-11 w-11 items-center justify-center rounded-full bg-emerald-primary text-white shadow-md shadow-emerald-primary/25 ring-4 ring-white transition-transform duration-150 group-active:scale-95",
                isActive("/bayar") && "bg-emerald-dark ring-emerald-light",
              )}
            >
              <QrCode className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <span
              className={cn(
                "mt-0.5 text-[11px]",
                isActive("/bayar")
                  ? "font-bold text-emerald-primary"
                  : "font-semibold text-slate-800",
              )}
            >
              Bayar
            </span>
          </Link>

          {/* 4. History */}
          <Link
            to="/pembayaran"
            className={cn(
              "flex h-full min-w-0 flex-col items-center justify-center gap-1 text-[11px] transition-colors",
              isActive("/pembayaran")
                ? "font-semibold text-emerald-primary"
                : "font-medium text-slate-500 hover:text-slate-800",
            )}
          >
            <History
              className="h-5 w-5 shrink-0"
              strokeWidth={isActive("/pembayaran") ? 2.2 : 1.8}
            />
            <span className="truncate">History</span>
          </Link>

          {/* 5. Profile */}
          <Link
            to="/profil"
            className={cn(
              "flex h-full min-w-0 flex-col items-center justify-center gap-1 text-[11px] transition-colors",
              isActive("/profil")
                ? "font-semibold text-emerald-primary"
                : "font-medium text-slate-500 hover:text-slate-800",
            )}
          >
            <UserRound className="h-5 w-5 shrink-0" strokeWidth={isActive("/profil") ? 2.2 : 1.8} />
            <span className="truncate">Profile</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
