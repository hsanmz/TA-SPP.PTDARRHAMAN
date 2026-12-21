import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  FileText,
  History,
  LayoutDashboard,
  PieChart,
  QrCode,
  Receipt,
  Settings,
  TrendingDown,
  UserCog,
  Users,
  UserSquare2,
} from "lucide-react";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { API_BASE } from "@/api/client";
import { BRAND_ASSETS } from "@/lib/brand";
import { logout, type AuthUser } from "@/lib/auth-functions";
import { isMobileAppContext } from "@/lib/mobile-app";
import { setToken } from "@/lib/session";
import { currentSemester } from "@/lib/semester";
import { DashboardShell } from "@/components/dashboard/dashboard-shell";
import { ParentMobileShell } from "@/components/parent/ParentMobileShell";
import { ParentStudentSelector } from "@/components/parent/ParentStudentSelector";
import { ParentPortalProvider } from "@/contexts/ParentPortalContext";
import type {
  DashboardLinkComponent,
  DashboardNavGroup,
  DashboardNavItem,
} from "@/components/dashboard/types";

type Item = { to: string; label: string; icon: typeof LayoutDashboard };

const adminNav: Item[] = [
  { to: "/beranda", label: "Dashboard", icon: LayoutDashboard },
  { to: "/siswa", label: "Siswa", icon: Users },
  { to: "/orang-tua", label: "Orang Tua", icon: UserSquare2 },
  { to: "/tagihan", label: "Tagihan", icon: FileText },
  { to: "/pembayaran", label: "Pembayaran", icon: Receipt },
  { to: "/pengeluaran", label: "Pengeluaran", icon: TrendingDown },
  { to: "/laporan", label: "Laporan", icon: PieChart },
  { to: "/arsip", label: "Arsip", icon: Archive },
  { to: "/pengaturan", label: "Pengaturan", icon: Settings },
];

const superadminNav: Item[] = [...adminNav, { to: "/pengguna", label: "Pengguna", icon: UserCog }];

const parentNav: Item[] = [
  { to: "/beranda", label: "Dashboard", icon: LayoutDashboard },
  { to: "/tagihan", label: "Tagihan", icon: FileText },
  { to: "/bayar", label: "Bayar", icon: QrCode },
  { to: "/pembayaran", label: "History", icon: History },
];

const dialogLabel: Record<string, string> = {
  superadmin: "Superadmin",
  admin: "Admin",
  parent: "Orang Tua",
};

const RouterDashboardLink: DashboardLinkComponent = ({
  href,
  target,
  title,
  className,
  onClick,
  children,
}) => (
  <Link to={href ?? "#"} target={target} title={title} className={className} onClick={onClick}>
    {children}
  </Link>
);

const InsideAppShellContext = createContext(false);

function useParentMobileMode(enabled: boolean): boolean {
  const [isMobile, setIsMobile] = useState(() => {
    if (!enabled || typeof window === "undefined") return false;
    return isMobileAppContext() || window.innerWidth < 768;
  });

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      setIsMobile(false);
      return;
    }
    const check = () => setIsMobile(isMobileAppContext() || window.innerWidth < 768);
    check();
    const mql = window.matchMedia("(max-width: 767px)");
    mql.addEventListener("change", check);
    window.addEventListener("resize", check);
    return () => {
      mql.removeEventListener("change", check);
      window.removeEventListener("resize", check);
    };
  }, [enabled]);

  return isMobile;
}

type AppShellProps = {
  role: "superadmin" | "admin" | "parent";
  title?: string;
  description?: string;
  breadcrumb?: ReactNode;
  actions?: ReactNode;
  user?: AuthUser | null;
  children: ReactNode;
};

export function AppShell(props: AppShellProps) {
  const insideShell = useContext(InsideAppShellContext);
  if (insideShell) {
    return <>{props.children}</>;
  }
  return <AppShellInner {...props} />;
}

function AppShellInner({ role, breadcrumb, actions, user, children }: AppShellProps) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isParentMobile = useParentMobileMode(role === "parent");
  const items = role === "parent" ? parentNav : role === "superadmin" ? superadminNav : adminNav;
  const semester = currentSemester();

  if (role === "parent" && isParentMobile) {
    return (
      <ParentPortalProvider userId={user?.id} isMobileLayout={true}>
        <ParentMobileShell>
          <InsideAppShellContext.Provider value={true}>{children}</InsideAppShellContext.Provider>
        </ParentMobileShell>
      </ParentPortalProvider>
    );
  }

  const activeFor = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const navGroups: DashboardNavGroup[] = [
    {
      label: "Menu Utama",
      items: items.map<DashboardNavItem>((item) => ({
        key: item.to,
        label: item.label,
        icon: item.icon,
        href: item.to,
        active: activeFor(item.to),
      })),
    },
  ];

  const signOut = async () => {
    await logout().catch(() => {});
    qc.clear();
    setToken(null);
    void navigate({ to: "/auth" });
  };

  const brandSubtitle =
    role === "superadmin"
      ? "Superadmin"
      : role === "admin"
        ? `SPP Admin · ${semester.label}`
        : `Portal Wali · ${semester.label}`;

  const desktopHeaderRight =
    role === "parent" ? (
      <div className="flex items-center gap-2">
        <ParentStudentSelector />
        {actions}
      </div>
    ) : actions ? (
      <div className="flex items-center gap-2">{actions}</div>
    ) : undefined;

  const shellContent = (
    <DashboardShell
      brand={{
        name: "PTDARRAHMAN",
        subtitle: brandSubtitle,
        faviconUrl: BRAND_ASSETS.faviconUrl,
        logoUrl: BRAND_ASSETS.logoUrl,
      }}
      navGroups={navGroups}
      renderLink={RouterDashboardLink}
      apiBase={API_BASE}
      storageKey="ppdb_collapsed"
      roleLabel={dialogLabel[role] ?? role}
      breadcrumb={breadcrumb}
      user={{
        fullName: user?.full_name,
        username: user?.username,
        email: user?.email ?? undefined,
        avatarUrl: undefined,
        role: dialogLabel[role] ?? role,
      }}
      onProfile={() => void navigate({ to: "/profil" })}
      onLogout={signOut}
      showViewSite={false}
      headerRight={desktopHeaderRight}
    >
      <InsideAppShellContext.Provider value={true}>{children}</InsideAppShellContext.Provider>
    </DashboardShell>
  );

  if (role === "parent") {
    return (
      <ParentPortalProvider userId={user?.id} isMobileLayout={false}>
        {shellContent}
      </ParentPortalProvider>
    );
  }

  return shellContent;
}
