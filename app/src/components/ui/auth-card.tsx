import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, Lock, Phone, User } from "lucide-react";
import { Button } from "./button";
import { Label } from "./label";
import { cn } from "@/lib/utils";
import { MAX_EMAIL, USERNAME_MAX } from "@/lib/validation";

const GOLD = "var(--color-gold-accent, #D4A853)";
const EMERALD = "var(--color-emerald-primary, #1A6B47)";

// Font judul dipaksa lewat inline style agar identik di ketiga app — beberapa app
// men-override h1 dengan font display (serif) di stylesheet globalnya.
const HEADING_FONT = "var(--font-heading, 'DM Sans'), system-ui, sans-serif";

const inputBaseClass =
  "flex h-11 w-full rounded-lg border border-input bg-background py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

export interface AuthCardProps {
  title: string;
  subtitle?: string;
  logoUrl?: string;
  loading?: boolean;
  success?: boolean;
  error?: string;
  successName?: string;
  onSubmit: (username: string, password: string) => void | Promise<void>;
  onResetPassword?: (
    username: string,
    contact: string,
  ) => Promise<{ channel: "whatsapp" | "email" | null; maskedTarget: string }>;
  submitText?: string;
}

export function AuthCard({
  title,
  subtitle,
  logoUrl,
  loading = false,
  success = false,
  error,
  successName,
  onSubmit,
  onResetPassword,
  submitText = "Masuk",
}: AuthCardProps) {
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [resetUsername, setResetUsername] = useState("");
  const [resetContact, setResetContact] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState("");
  const [resetSuccess, setResetSuccess] = useState<{
    channel: "whatsapp" | "email" | null;
    maskedTarget: string;
  } | null>(null);
  const [logoLoaded, setLogoLoaded] = useState(false);
  const logoRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    setLogoLoaded(false);
    const img = logoRef.current;
    if (img?.complete && img.naturalWidth > 0) setLogoLoaded(true);
  }, [logoUrl]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void onSubmit(username.trim(), password);
  }

  async function handleResetSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onResetPassword) return;
    setResetError("");
    setResetLoading(true);
    try {
      const res = await onResetPassword(resetUsername.trim(), resetContact.trim());
      setResetSuccess(res);
    } catch (err: unknown) {
      setResetError(err instanceof Error ? err.message : "Gagal memproses reset kata sandi.");
    } finally {
      setResetLoading(false);
    }
  }

  function switchMode(next: "login" | "reset") {
    setMode(next);
    setResetError("");
    setResetSuccess(null);
  }

  return (
    <section className="relative z-10 mx-auto w-full max-w-[23rem] overflow-hidden rounded-2xl border border-border bg-card px-7 py-9 shadow-xl sm:px-8 sm:py-10">
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: `linear-gradient(90deg, ${EMERALD}, ${GOLD})` }}
      />
      <div className="mb-6 flex flex-col items-center text-center">
        {logoUrl ? (
          <img
            ref={logoRef}
            src={logoUrl}
            alt="Logo"
            onLoad={() => setLogoLoaded(true)}
            className={cn("mb-4 h-16 max-w-48 object-contain", !logoLoaded && "hidden")}
          />
        ) : null}
        <h1 className="text-2xl font-bold tracking-tight" style={{ fontFamily: HEADING_FONT }}>
          {mode === "reset" ? "Reset Kata Sandi" : title}
        </h1>
        {subtitle ? (
          <p className="mt-1 text-sm text-muted-foreground" style={{ fontFamily: HEADING_FONT }}>
            {subtitle}
          </p>
        ) : null}
      </div>

      {success ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center text-sm text-emerald-800"
        >
          <p className="font-semibold">Login berhasil</p>
          {successName ? <p className="mt-1">Selamat datang, {successName}.</p> : null}
        </div>
      ) : (
        <div className="overflow-hidden">
          <div
            className="flex w-[200%] transition-transform duration-300 ease-out"
            style={{ transform: mode === "login" ? "translateX(0%)" : "translateX(-50%)" }}
          >
            {/* Panel 1: Login */}
            <div className="w-1/2 pr-1">
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                {error ? (
                  <p
                    role="alert"
                    className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    {error}
                  </p>
                ) : null}
                <div className="flex flex-col gap-2">
                  <Label htmlFor="auth-username">Username</Label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="auth-username"
                      autoComplete="username"
                      required
                      maxLength={USERNAME_MAX}
                      placeholder="Masukkan username"
                      value={username}
                      onChange={(event) => setUsername(event.target.value)}
                      className={cn(inputBaseClass, "rounded-[10px] pl-10 pr-3")}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="auth-password">Kata Sandi</Label>
                    {onResetPassword ? (
                      <button
                        type="button"
                        onClick={() => switchMode("reset")}
                        className="text-xs font-medium text-emerald-primary hover:underline cursor-pointer"
                      >
                        Lupa kata sandi?
                      </button>
                    ) : null}
                  </div>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <input
                      id="auth-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      required
                      maxLength={72}
                      placeholder="Masukkan kata sandi"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className={cn(inputBaseClass, "rounded-[10px] pl-10 pr-10")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button
                  type="submit"
                  className="h-11 w-full rounded-[10px]"
                  loading={loading}
                  disabled={loading}
                >
                  {loading ? "Memproses…" : submitText}
                </Button>
              </form>
            </div>

            {/* Panel 2: Reset Kata Sandi */}
            <div className="w-1/2 pl-1">
              {resetSuccess ? (
                <div className="space-y-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>Kata sandi sementara terkirim</span>
                    </div>
                    <p className="mt-1.5 text-xs text-emerald-800">
                      Kata sandi baru telah dikirim ke{" "}
                      <strong>
                        {resetSuccess.channel === "email" ? "Email" : "WhatsApp"}{" "}
                        {resetSuccess.maskedTarget}
                      </strong>
                      . Gunakan kata sandi tersebut untuk masuk, lalu ubah di menu Profil.
                    </p>
                  </div>
                  <Button
                    type="button"
                    className="h-11 w-full rounded-[10px]"
                    onClick={() => switchMode("login")}
                  >
                    Kembali ke Halaman Masuk
                  </Button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleResetSubmit(e)} className="flex flex-col gap-3.5">
                  <button
                    type="button"
                    onClick={() => switchMode("login")}
                    className="inline-flex w-fit items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Kembali ke Masuk</span>
                  </button>
                  {resetError ? (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                    >
                      {resetError}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground">
                    Masukkan username dan nomor WhatsApp atau email yang terdaftar. Kata sandi
                    sementara akan dibuat sistem dan dikirim otomatis.
                  </p>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="reset-username">Username</Label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="reset-username"
                        required
                        maxLength={USERNAME_MAX}
                        placeholder="Masukkan username Anda"
                        value={resetUsername}
                        onChange={(e) => setResetUsername(e.target.value)}
                        className={cn(inputBaseClass, "rounded-[10px] pl-10 pr-3")}
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="reset-contact">Nomor WhatsApp / Email Terdaftar</Label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <input
                        id="reset-contact"
                        required
                        maxLength={MAX_EMAIL}
                        placeholder="081234567890 atau email@domain.com"
                        value={resetContact}
                        onChange={(e) => setResetContact(e.target.value)}
                        className={cn(inputBaseClass, "rounded-[10px] pl-10 pr-3")}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    className="h-11 w-full rounded-[10px] gap-1.5"
                    loading={resetLoading}
                    disabled={resetLoading}
                  >
                    <KeyRound className="h-4 w-4" />
                    <span>{resetLoading ? "Mengirim…" : "Kirim Kata Sandi Sementara"}</span>
                  </Button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
