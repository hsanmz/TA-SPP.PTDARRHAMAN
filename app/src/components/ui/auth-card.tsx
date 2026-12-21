import { useEffect, useRef, useState, type FormEvent } from "react";
import { Eye, EyeOff, Lock, User } from "lucide-react";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";
import { cn } from "@/lib/utils";
import { MAX_EMAIL, USERNAME_MAX } from "@/lib/validation";

const GOLD = "var(--color-gold-accent, #D4A853)";
const EMERALD = "var(--color-emerald-primary, #1A6B47)";

// Font judul dipaksa lewat inline style agar identik dengan project-ppdb.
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
  forgotText?: string;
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
  forgotText = "Lupa username/password?",
}: AuthCardProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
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

  const canRecover = Boolean(onResetPassword);
  const recovering = canRecover && showRecovery;

  function resetRecoveryForm() {
    setResetUsername("");
    setResetContact("");
    setResetError("");
    setResetSuccess(null);
  }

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
      setResetError(err instanceof Error ? err.message : "Permintaan gagal.");
    } finally {
      setResetLoading(false);
    }
  }

  return (
    <section className="relative z-10 mx-auto w-full max-w-[22rem] overflow-hidden rounded-2xl border border-border bg-card px-5 py-7 shadow-xl sm:px-8 sm:py-10">
      <div
        className="absolute inset-x-0 top-0 h-1"
        style={{ background: `linear-gradient(90deg, ${EMERALD}, ${GOLD})` }}
      />
      <div className="-mx-1 overflow-hidden">
        <div
          className={cn(
            "flex transition-transform duration-300 ease-out",
            canRecover ? "w-[200%]" : "w-full",
          )}
          style={
            canRecover
              ? { transform: recovering ? "translateX(-50%)" : "translateX(0)" }
              : undefined
          }
        >
          {/* ── Panel: Login ── */}
          <div
            className={cn("shrink-0 px-1", canRecover ? "w-1/2" : "w-full")}
            aria-hidden={recovering}
            inert={recovering ? true : undefined}
          >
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
              <h1
                className="text-2xl font-bold tracking-tight"
                style={{ fontFamily: HEADING_FONT }}
              >
                {title}
              </h1>
              {subtitle ? (
                <p
                  className="mt-1 text-sm text-muted-foreground"
                  style={{ fontFamily: HEADING_FONT }}
                >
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
                  <Label htmlFor="auth-password">Kata Sandi</Label>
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
                      className={cn(inputBaseClass, "rounded-[10px] pl-10 pr-11")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                      className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground transition-colors hover:text-foreground cursor-pointer"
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
                {canRecover && forgotText ? (
                  <button
                    type="button"
                    onClick={() => setShowRecovery(true)}
                    className="flex min-h-[44px] w-full items-center justify-center text-center text-sm text-muted-foreground hover:underline cursor-pointer"
                  >
                    {forgotText}
                  </button>
                ) : null}
              </form>
            )}
          </div>

          {/* ── Panel: Pemulihan akun (geser) ──
              Saat tidak aktif, panel ini dikeluarkan dari perhitungan tinggi kartu
              (grid-template-rows 0fr) supaya tinggi kartu mengikuti panel yang terlihat. */}
          {canRecover ? (
            <div
              className="grid w-1/2 shrink-0 px-1 transition-[grid-template-rows] duration-300 ease-out"
              style={{ gridTemplateRows: recovering ? "1fr" : "0fr" }}
              aria-hidden={!recovering}
              inert={!recovering ? true : undefined}
            >
              <div className="min-h-0 overflow-hidden">
                <h2 id="auth-recovery-title" className="font-heading text-xl font-semibold">
                  Pulihkan akun
                </h2>
                <p className="mt-2 text-sm text-muted-foreground">
                  Masukkan username dan nomor WhatsApp atau email yang terdaftar. Kata sandi
                  sementara dikirim otomatis.
                </p>
                <form
                  onSubmit={(event) => void handleResetSubmit(event)}
                  className="mt-5 space-y-4"
                >
                  {resetSuccess ? (
                    <p
                      role="status"
                      className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
                    >
                      Kata sandi sementara telah dikirim ke{" "}
                      <strong>
                        {resetSuccess.channel === "email" ? "Email" : "WhatsApp"}{" "}
                        {resetSuccess.maskedTarget}
                      </strong>
                      . Gunakan kata sandi tersebut untuk masuk, lalu ubah di menu Profil.
                    </p>
                  ) : null}
                  {resetError ? (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                    >
                      {resetError}
                    </p>
                  ) : null}
                  {!resetSuccess ? (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="reset-username">Username</Label>
                        <Input
                          id="reset-username"
                          className="h-11 rounded-[10px]"
                          required
                          maxLength={USERNAME_MAX}
                          autoComplete="username"
                          placeholder="Masukkan username"
                          value={resetUsername}
                          onChange={(event) => setResetUsername(event.target.value)}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="reset-contact">Nomor WhatsApp / Email</Label>
                        <Input
                          id="reset-contact"
                          className="h-11 rounded-[10px]"
                          required
                          maxLength={MAX_EMAIL}
                          placeholder="081234567890 atau email@domain.com"
                          value={resetContact}
                          onChange={(event) => setResetContact(event.target.value)}
                        />
                      </div>
                      <Button
                        type="submit"
                        className="h-11 w-full rounded-[10px]"
                        loading={resetLoading}
                        disabled={resetLoading}
                      >
                        {resetLoading ? "Memproses…" : "Kirim kata sandi sementara"}
                      </Button>
                    </>
                  ) : null}
                </form>
                <button
                  type="button"
                  className="mt-2 flex min-h-[44px] w-full items-center justify-center text-center text-sm text-muted-foreground hover:underline cursor-pointer"
                  onClick={() => {
                    setShowRecovery(false);
                    resetRecoveryForm();
                  }}
                >
                  Kembali ke login
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
