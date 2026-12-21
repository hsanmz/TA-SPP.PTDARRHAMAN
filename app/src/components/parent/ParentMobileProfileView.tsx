import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  ChevronRight,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Phone,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { useParentPortal } from "@/contexts/ParentPortalContext";
import { logout, updateProfile } from "@/lib/auth-functions";
import { setToken } from "@/lib/session";
import { useAuth } from "@/lib/useAuth";
import { isValidPhone, MAX_NAME, onlyPhoneChars, PHONE_MAX_INPUT } from "@/lib/validation";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MobileSheet } from "@/components/ui/mobile-sheet";

export function ParentMobileProfileView() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user, loading } = useAuth();
  const { students, setSelectedStudentId, isLoading: portalLoading } = useParentPortal();

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [initialized, setInitialized] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const [showPw, setShowPw] = useState({ old: false, next: false, confirm: false });
  const [pwForm, setPwForm] = useState({
    old_password: "",
    new_password: "",
    confirm_password: "",
  });

  useEffect(() => {
    if (user && !initialized) {
      setFullName(user.full_name || "");
      setPhone(user.phone || "");
      setInitialized(true);
    }
  }, [user, initialized]);

  if (loading && !user) {
    return (
      <div className="flex min-h-[280px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-emerald-primary" />
      </div>
    );
  }

  const initials = (user?.full_name || user?.username || "W")[0]?.toUpperCase() ?? "W";

  async function submitProfile(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("Nama lengkap wajib diisi.");
      return;
    }
    if (phone.trim() && !isValidPhone(phone)) {
      toast.error("Nomor WhatsApp harus 10–15 digit, contoh: 081234567890.");
      return;
    }

    const payload: { full_name?: string; phone?: string } = {};
    if (fullName.trim() !== user?.full_name) payload.full_name = fullName.trim();
    if (phone.trim() !== (user?.phone || "")) payload.phone = phone.trim();

    if (Object.keys(payload).length === 0) {
      setEditOpen(false);
      return;
    }

    setSavingProfile(true);
    try {
      await updateProfile({ data: payload });
      await qc.invalidateQueries({ queryKey: ["auth-me"] });
      toast.success("Data diri diperbarui.");
      setEditOpen(false);
    } catch (err: unknown) {
      toast.error((err as Error).message || "Gagal menyimpan data diri.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!pwForm.old_password) {
      toast.error("Password lama wajib diisi.");
      return;
    }
    if (pwForm.new_password.length < 8) {
      toast.error("Password baru minimal 8 karakter.");
      return;
    }
    if (pwForm.new_password === pwForm.old_password) {
      toast.error("Password baru harus berbeda dari password lama.");
      return;
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      toast.error("Konfirmasi password baru tidak cocok.");
      return;
    }

    setSavingPassword(true);
    try {
      await updateProfile({
        data: {
          old_password: pwForm.old_password,
          new_password: pwForm.new_password,
        },
      });
      setPwForm({ old_password: "", new_password: "", confirm_password: "" });
      setShowPw({ old: false, next: false, confirm: false });
      setPasswordOpen(false);
      toast.success("Password berhasil diubah.");
    } catch (err: unknown) {
      toast.error((err as Error).message || "Gagal mengubah password.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    await logout().catch(() => {});
    qc.clear();
    setToken(null);
    setLogoutConfirmOpen(false);
    void navigate({ to: "/auth" });
  }

  return (
    <div className="w-full min-w-0 space-y-5">
      <div>
        <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900">Profile</h1>
        <p className="mt-0.5 text-xs text-slate-500">Informasi akun wali &amp; keamanan</p>
      </div>

      {/* Kartu Identitas Akun */}
      <section className="flex items-center gap-4 rounded-2xl border border-slate-200/80 bg-white p-4">
        <Avatar className="h-14 w-14 shrink-0 ring-2 ring-emerald-primary/15">
          <AvatarFallback className="bg-emerald-light text-lg font-bold text-emerald-primary">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1 space-y-0.5">
          <p className="truncate font-heading text-base font-bold text-slate-900">
            {fullName || user?.username || "—"}
          </p>
          <p className="truncate text-xs text-slate-500">@{user?.username}</p>
          {phone && (
            <p className="flex items-center gap-1.5 pt-0.5 truncate text-xs text-slate-600">
              <Phone className="h-3 w-3 shrink-0 text-emerald-primary" />
              <span>{phone}</span>
            </p>
          )}
          {user?.email && (
            <p className="flex items-center gap-1.5 truncate text-xs text-slate-500">
              <Mail className="h-3 w-3 shrink-0 text-slate-400" />
              <span className="truncate">{user.email}</span>
            </p>
          )}
        </div>
      </section>

      {/* Santri Terhubung (loading skeleton) */}
      {portalLoading && students.length === 0 && (
        <section className="space-y-2">
          <p className="px-1 text-xs font-semibold text-slate-500">Santri Terhubung</p>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            <div className="flex min-h-[60px] items-center gap-3 p-4">
              <div className="h-10 w-10 shrink-0 animate-pulse rounded-xl bg-slate-100" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-40 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Santri Terhubung (interaktif — ketuk untuk melihat tagihan anak) */}
      {students.length > 0 && (
        <section className="space-y-2">
          <p className="px-1 text-xs font-semibold text-slate-500">Santri Terhubung</p>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            {students.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setSelectedStudentId(st.id);
                  void navigate({ to: "/beranda" });
                }}
                className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-primary">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">{st.full_name}</p>
                    <p className="text-xs text-slate-500">
                      NIS <span className="font-mono">{st.nis}</span>
                      {st.class_name ? ` · Kelas ${st.class_name}` : ""}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Pengaturan Akun */}
      <section className="space-y-2">
        <p className="px-1 text-xs font-semibold text-slate-500">Akun &amp; Keamanan</p>
        <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <UserRound className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Data Diri</p>
                <p className="truncate text-xs text-slate-500">Ubah nama &amp; nomor WhatsApp</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => setPasswordOpen(true)}
            className="flex min-h-[60px] w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-slate-50 active:bg-slate-100 cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                <KeyRound className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900">Ganti Password</p>
                <p className="truncate text-xs text-slate-500">Perbarui kata sandi akun</p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
          </button>
        </div>
      </section>

      {/* Keluar */}
      <Button
        type="button"
        variant="outline"
        onClick={() => setLogoutConfirmOpen(true)}
        className="h-12 w-full rounded-2xl border-rose-200 bg-white font-semibold text-rose-danger hover:bg-rose-50 hover:text-rose-dark gap-2"
      >
        <LogOut className="h-4 w-4" />
        <span>Keluar dari Akun</span>
      </Button>

      {/* Bottom Sheet Edit Data Diri */}
      <MobileSheet
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        isMobile={true}
        title="Data Diri"
        description="Perbarui nama lengkap dan nomor WhatsApp aktif."
        footer={
          <div className="flex w-full items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 rounded-xl font-semibold"
              onClick={() => setEditOpen(false)}
              disabled={savingProfile}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="mobile-profile-edit-form"
              className="h-11 flex-[1.5] rounded-xl font-semibold"
              disabled={savingProfile}
            >
              {savingProfile ? "Menyimpan..." : "Simpan"}
            </Button>
          </div>
        }
      >
        <form
          id="mobile-profile-edit-form"
          onSubmit={(e) => void submitProfile(e)}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">Username</Label>
            <Input value={user?.username || ""} disabled className="h-11 rounded-xl bg-slate-100" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mob-fullname" className="text-xs font-semibold text-slate-700">
              Nama Lengkap
            </Label>
            <Input
              id="mob-fullname"
              value={fullName}
              maxLength={MAX_NAME}
              onChange={(e) => setFullName(e.target.value)}
              className="h-11 rounded-xl"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mob-phone" className="text-xs font-semibold text-slate-700">
              Nomor WhatsApp
            </Label>
            <Input
              id="mob-phone"
              type="tel"
              inputMode="tel"
              maxLength={PHONE_MAX_INPUT}
              value={phone}
              onChange={(e) => setPhone(onlyPhoneChars(e.target.value))}
              placeholder="081234567890"
              className="h-11 rounded-xl"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              <span>Email</span>
            </Label>
            <Input value={user?.email || "—"} disabled className="h-11 rounded-xl bg-slate-100" />
            <p className="flex items-center gap-1 text-[11px] text-slate-500">
              <Lock className="h-3 w-3 shrink-0" />
              <span>Hubungi admin sekolah untuk mengubah email.</span>
            </p>
          </div>
        </form>
      </MobileSheet>

      {/* Bottom Sheet Ganti Password */}
      <MobileSheet
        isOpen={passwordOpen}
        onClose={() => setPasswordOpen(false)}
        isMobile={true}
        title="Ganti Password"
        description="Minimal 8 karakter dan berbeda dari password sebelumnya."
        footer={
          <div className="flex w-full items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 rounded-xl font-semibold"
              onClick={() => setPasswordOpen(false)}
              disabled={savingPassword}
            >
              Batal
            </Button>
            <Button
              type="submit"
              form="mobile-password-form"
              className="h-11 flex-[1.5] rounded-xl font-semibold"
              disabled={savingPassword}
            >
              {savingPassword ? "Menyimpan..." : "Simpan Password"}
            </Button>
          </div>
        }
      >
        <form
          id="mobile-password-form"
          onSubmit={(e) => void submitPassword(e)}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="mob-old-pw" className="text-xs font-semibold text-slate-700">
              Password Lama
            </Label>
            <div className="relative">
              <Input
                id="mob-old-pw"
                type={showPw.old ? "text" : "password"}
                value={pwForm.old_password}
                onChange={(e) => setPwForm((f) => ({ ...f, old_password: e.target.value }))}
                placeholder="••••••••"
                autoComplete="current-password"
                className="h-11 rounded-xl pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => ({ ...s, old: !s.old }))}
                aria-label={showPw.old ? "Sembunyikan password lama" : "Tampilkan password lama"}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPw.old ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mob-new-pw" className="text-xs font-semibold text-slate-700">
              Password Baru (min. 8 karakter)
            </Label>
            <div className="relative">
              <Input
                id="mob-new-pw"
                type={showPw.next ? "text" : "password"}
                value={pwForm.new_password}
                onChange={(e) => setPwForm((f) => ({ ...f, new_password: e.target.value }))}
                placeholder="••••••••"
                autoComplete="new-password"
                className="h-11 rounded-xl pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => ({ ...s, next: !s.next }))}
                aria-label={showPw.next ? "Sembunyikan password baru" : "Tampilkan password baru"}
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPw.next ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="mob-confirm-pw" className="text-xs font-semibold text-slate-700">
              Konfirmasi Password Baru
            </Label>
            <div className="relative">
              <Input
                id="mob-confirm-pw"
                type={showPw.confirm ? "text" : "password"}
                value={pwForm.confirm_password}
                onChange={(e) => setPwForm((f) => ({ ...f, confirm_password: e.target.value }))}
                placeholder="••••••••"
                autoComplete="new-password"
                className="h-11 rounded-xl pr-11"
              />
              <button
                type="button"
                onClick={() => setShowPw((s) => ({ ...s, confirm: !s.confirm }))}
                aria-label={
                  showPw.confirm
                    ? "Sembunyikan konfirmasi password"
                    : "Tampilkan konfirmasi password"
                }
                className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPw.confirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </form>
      </MobileSheet>

      {/* Konfirmasi Keluar */}
      <MobileSheet
        isOpen={logoutConfirmOpen}
        onClose={() => setLogoutConfirmOpen(false)}
        isMobile={true}
        title="Keluar dari Akun?"
        description="Anda perlu memasukkan username dan kata sandi lagi untuk masuk kembali."
        footer={
          <div className="flex w-full items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 rounded-xl font-semibold"
              onClick={() => setLogoutConfirmOpen(false)}
              disabled={loggingOut}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-11 flex-1 rounded-xl font-semibold"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
            >
              {loggingOut ? "Keluar..." : "Ya, Keluar"}
            </Button>
          </div>
        }
      >
        <p className="text-xs leading-relaxed text-slate-600">
          Akun aktif saat ini: <strong className="text-slate-900">@{user?.username}</strong>
        </p>
      </MobileSheet>
    </div>
  );
}
