import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { login, requestPasswordReset } from "@/lib/auth-functions";
import { adminDashboardData, parentDashboard } from "@/lib/api/dashboard";
import { currentSemester } from "@/lib/semester";
import { getToken, setToken } from "@/lib/session";
import { AuthCard } from "@/components/ui/auth-card";
import { BRAND_ASSETS } from "@/lib/brand";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Masuk - PayPTD" },
      {
        name: "description",
        content: "Masuk untuk mengakses sistem informasi dan administrasi.",
      },
      { property: "og:title", content: "Masuk - PayPTD" },
      {
        property: "og:description",
        content: "Masuk untuk mengakses sistem informasi dan administrasi.",
      },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [successName, setSuccessName] = useState("");

  // Logo statis dari public/logo.png (lihat lib/brand.ts).
  const { logoUrl } = BRAND_ASSETS;

  useEffect(() => {
    if (getToken()) {
      void navigate({ to: "/beranda" });
    }
  }, [navigate]);

  const handleLogin = async (username: string, password: string) => {
    setError("");
    setLoading(true);
    try {
      const cleanUsername = username
        .trim()
        .replace(/^['"]|['"]$/g, "")
        .toLowerCase();
      const cleanPassword = password.trim().replace(/^['"]|['"]$/g, "");
      const result = await login({ data: { username: cleanUsername, password: cleanPassword } });
      setToken(result.token);
      qc.setQueryData(["auth-me", result.token], result.user);
      setSuccessName(result.user.full_name || username);
      setSuccess(true);

      // Hangatkan route & data beranda selama transisi agar halaman langsung terbuka tanpa loading tambahan
      void router.preloadRoute({ to: "/beranda" });
      if (result.user.isAdmin) {
        const semester = currentSemester();
        void qc.prefetchQuery({
          queryKey: ["beranda-admin", "semester", semester.key, result.user.id],
          queryFn: () =>
            adminDashboardData({
              data: { from: semester.from, to: semester.to, all: false, months: 6 },
            }),
        });
      } else {
        void qc.prefetchQuery({
          queryKey: ["beranda-parent", result.user.id],
          queryFn: () => parentDashboard(),
        });
      }

      setTimeout(() => void navigate({ to: "/beranda" }), 300);
    } catch (err: unknown) {
      setSuccess(false);
      const msg = err instanceof Error ? err.message : "Login gagal";
      setError(msg || "Login gagal");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh flex items-center justify-center bg-[var(--bg)] px-4 py-8 relative overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[var(--color-emerald-subtle)] via-transparent to-[var(--color-gold-subtle)] opacity-60" />
      <div className="pointer-events-none absolute inset-0 bg-pattern-dots opacity-[0.35]" />
      <div className="pointer-events-none absolute top-20 right-20 w-72 h-72 rounded-full bg-[var(--color-emerald-subtle)] opacity-40 blur-3xl" />
      <div className="pointer-events-none absolute bottom-20 left-20 w-96 h-96 rounded-full bg-[var(--color-gold-subtle)] opacity-30 blur-3xl" />

      <AuthCard
        title="PAYPTDARRAHMAN"
        subtitle="Masukkan akun untuk melanjutkan."
        logoUrl={logoUrl}
        loading={loading}
        success={success}
        error={error}
        successName={successName}
        onSubmit={handleLogin}
        onResetPassword={(username, contact) =>
          requestPasswordReset({ data: { username, contact } })
        }
        submitText="Masuk"
        forgotText="Lupa username/password?"
      />
    </div>
  );
}
