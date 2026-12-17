import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Plus,
  Shield,
  ShieldCheck,
  UserCog,
  UserMinus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/lib/useAuth";
import {
  createAdminUser,
  removeAdminUser,
  resetAdminPassword,
  toggleStaffActive,
} from "@/lib/auth-functions";
import { listStaff } from "@/lib/api/staff";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import PageHero from "@/components/shared/PageHero";
import ToolbarCard from "@/components/shared/ToolbarCard";
import { cn } from "@/lib/utils";
import {
  MAX_EMAIL,
  MAX_NAME,
  USERNAME_HINT,
  USERNAME_MAX,
  USERNAME_MIN,
  isValidPhone,
  isValidUsername,
  normalizeUsername,
  onlyPhoneChars,
} from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/pengguna")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Pengguna — PayPTD" },
      { name: "description", content: "Kelola user admin oleh superadmin." },
      { property: "og:title", content: "Pengguna — PayPTD" },
      { property: "og:description", content: "Kelola user admin oleh superadmin." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pengguna,
});

type StaffWithProfile = {
  user_id: string;
  role: "superadmin" | "admin";
  username: string | null;
  full_name: string | null;
  is_active?: boolean;
};

function Pengguna() {
  const { role, user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    username: "",
    full_name: "",
    phone: "",
    email: "",
  });
  const [credential, setCredential] = useState<{
    username: string;
    delivery: {
      sent: boolean;
      channel: "whatsapp" | "email" | null;
      reason?: string;
      waLink?: string;
    };
    tempPassword?: string;
  } | null>(null);

  const {
    data: staff = [],
    isPending,
    refetch,
    isFetching,
  } = useQuery<StaffWithProfile[]>({
    queryKey: ["staff-users"],
    queryFn: () => listStaff(),
  });

  const create = useMutation({
    mutationFn: async () =>
      createAdminUser({
        data: {
          username: form.username.trim().toLowerCase(),
          full_name: form.full_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
        },
      }),
    onSuccess: (result) => {
      toast.success("User admin berhasil dibuat");
      setCredential({
        username: result.username,
        delivery: result.delivery,
        tempPassword: result.tempPassword ?? undefined,
      });
      setOpen(false);
      setForm({ username: "", full_name: "", phone: "", email: "" });
      void qc.invalidateQueries({ queryKey: ["staff-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [removeTarget, setRemoveTarget] = useState<{ id: string; username: string } | null>(null);

  const remove = useMutation({
    mutationFn: async (userId: string) => removeAdminUser({ data: { userId } }),
    onSuccess: () => {
      toast.success("Akses admin dicabut");
      setRemoveTarget(null);
      void qc.invalidateQueries({ queryKey: ["staff-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [resetTarget, setResetTarget] = useState<{
    id: string;
    username: string;
  } | null>(null);

  const resetPw = useMutation({
    mutationFn: async (userId: string) => resetAdminPassword({ data: { userId } }),
    onSuccess: (result) => {
      toast.success("Kata sandi baru dibuat");
      setResetTarget(null);
      setCredential({
        username: result.username,
        delivery: result.delivery,
        tempPassword: result.tempPassword ?? undefined,
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleToggleStaff = async (userId: string, active: boolean) => {
    try {
      await toggleStaffActive({ data: { userId, active } });
      toast.success(active ? "Akun staf diaktifkan" : "Akun staf dinonaktifkan");
      void qc.invalidateQueries({ queryKey: ["staff-users"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal mengubah status staf");
    }
  };

  if (role && role !== "superadmin") {
    return (
      <AppShell role="parent" title="Pengguna" user={user}>
        <EmptyState
          icon={UserCog}
          title="Halaman ini hanya untuk superadmin"
          description="Kelola user admin hanya bisa dilakukan oleh superadmin sekolah."
        />
      </AppShell>
    );
  }

  const filteredStaff = staff.filter((s) =>
    [s.full_name ?? "", s.username ?? ""].join(" ").toLowerCase().includes(search.toLowerCase()),
  );

  const superadminCount = staff.filter((s) => s.role === "superadmin").length;
  const adminCount = staff.filter((s) => s.role === "admin").length;

  const formUsernameValid = isValidUsername(form.username.trim().toLowerCase());
  const formPhoneValid = !form.phone.trim() || isValidPhone(form.phone);
  const formEmailValid = !form.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const canCreate =
    form.full_name.trim().length > 0 && formUsernameValid && formPhoneValid && formEmailValid;

  return (
    <AppShell role="superadmin" title="Kelola Pengguna" user={user}>
      <div className="space-y-5 animate-fade-in">
        {/* PageHero ala Superadmin */}
        <PageHero
          eyebrow="Akses & Keamanan Sekolah"
          title="Manajemen Pengguna & Staf"
          description="Kelola akun pengguna, hak akses staf tata usaha, dan kredensial administratif sekolah."
          chips={[
            { icon: Users, label: `${staff.length} Pengguna Terdaftar` },
            { icon: ShieldCheck, label: `${superadminCount} Superadmin` },
            { icon: Shield, label: `${adminCount} Admin Aktif` },
          ]}
          actions={
            <Button
              onClick={() => setOpen(true)}
              className="gap-1.5 rounded-full bg-white text-emerald-900 shadow-md hover:bg-emerald-50"
            >
              <Plus className="h-4 w-4" />
              Admin Baru
            </Button>
          }
        />

        {/* Toolbar Pencarian */}
        <ToolbarCard
          searchValue={search}
          onSearchChange={setSearch}
          onSearchSubmit={(e) => e.preventDefault()}
          searchPlaceholder="Cari username atau nama staf..."
          onRefresh={() => void refetch()}
          refreshing={isFetching}
        />

        {/* Tabel Data Staf */}
        <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
          {isPending ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={UserCog}
                title={search ? "Tidak ada pengguna yang cocok" : "Belum ada user staf"}
                description="Buat user admin baru untuk membantu mengelola operasional SPP sekolah."
                actionLabel={search ? undefined : "Buat User Admin"}
                onAction={search ? undefined : () => setOpen(true)}
              />
            </div>
          ) : (
            <>
              {/* Desktop View */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader className="bg-emerald-primary/5 border-b border-slate-100 [&_tr]:border-slate-200">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500 w-[320px]">
                        Staf / Pengguna
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Username
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Peran Akses
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                        Aksi
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {filteredStaff.map((s) => {
                      const initials = (s.full_name ?? s.username ?? "?").slice(0, 2).toUpperCase();
                      const isSuperadmin = s.role === "superadmin";
                      return (
                        <TableRow
                          key={`${s.user_id}-${s.role}`}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                        >
                          <TableCell className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <Avatar className="h-10 w-10 text-xs">
                                <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                                  {initials}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                                  {s.full_name || "—"}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  ID: {s.user_id.slice(0, 8)}...
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              @{s.username || "—"}
                            </span>
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            {isSuperadmin ? (
                              <Badge className="gap-1 border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-50 rounded-full px-2.5 py-0.5">
                                <ShieldCheck className="h-3 w-3" /> Superadmin
                              </Badge>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="success"
                                  className="gap-1 rounded-full px-2.5 py-0.5"
                                >
                                  <Shield className="h-3 w-3" /> Admin
                                </Badge>
                                {s.is_active === false ? (
                                  <Badge className="border-rose-200 bg-rose-50 text-rose-700 rounded-full text-[10px] px-2 py-0.5">
                                    Nonaktif
                                  </Badge>
                                ) : (
                                  <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 rounded-full text-[10px] px-2 py-0.5">
                                    Aktif
                                  </Badge>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-right">
                            {!isSuperadmin ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className={cn(
                                    "h-8 gap-1 px-2.5 text-xs rounded-lg",
                                    s.is_active === false
                                      ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                      : "border-slate-200 text-slate-600 hover:bg-slate-50",
                                  )}
                                  onClick={() =>
                                    void handleToggleStaff(s.user_id, s.is_active === false)
                                  }
                                >
                                  {s.is_active === false ? "Aktifkan" : "Nonaktifkan"}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 gap-1 px-2.5 text-xs text-slate-600 hover:text-emerald-primary rounded-lg"
                                  onClick={() =>
                                    setResetTarget({
                                      id: s.user_id,
                                      username: s.username ?? "-",
                                    })
                                  }
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                  Reset Sandi
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 gap-1 border-rose-200 px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-lg"
                                  onClick={() =>
                                    setRemoveTarget({ id: s.user_id, username: s.username ?? "-" })
                                  }
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  Cabut Akses
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic pr-2">
                                Akses Utama
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile View */}
              <div className="divide-y divide-slate-100 md:hidden">
                {filteredStaff.map((s) => {
                  const initials = (s.full_name ?? s.username ?? "?").slice(0, 2).toUpperCase();
                  const isSuperadmin = s.role === "superadmin";
                  return (
                    <div key={`${s.user_id}-${s.role}`} className="p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10 text-xs">
                            <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {s.full_name || "—"}
                            </p>
                            <p className="font-mono text-xs text-slate-500">@{s.username || "—"}</p>
                          </div>
                        </div>
                        {isSuperadmin ? (
                          <Badge className="border-purple-200 bg-purple-50 text-purple-700">
                            SA
                          </Badge>
                        ) : (
                          <Badge variant="success">Admin</Badge>
                        )}
                      </div>
                      {!isSuperadmin && (
                        <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs"
                            onClick={() =>
                              setResetTarget({
                                id: s.user_id,
                                username: s.username ?? "-",
                              })
                            }
                          >
                            <KeyRound className="mr-1 h-3.5 w-3.5" />
                            Reset Sandi
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                            onClick={() =>
                              setRemoveTarget({ id: s.user_id, username: s.username ?? "-" })
                            }
                          >
                            <UserMinus className="mr-1 h-3.5 w-3.5" />
                            Cabut Akses
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Modal Admin Baru */}
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Buat Akun Staf Admin"
        description="Tambahkan pengguna baru dengan hak akses admin tata usaha sekolah."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={create.isPending}>
              Batal
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending || !canCreate}>
              {create.isPending ? "Membuat..." : "Buat Akun Admin"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="sa-name" className="text-xs">
              Nama Lengkap Staf <span className="text-rose-danger">*</span>
            </Label>
            <Input
              id="sa-name"
              placeholder="Contoh: Ahmad Fauzi, S.Pd"
              value={form.full_name}
              maxLength={MAX_NAME}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sa-phone" className="text-xs">
              Nomor WhatsApp / HP (opsional)
            </Label>
            <Input
              id="sa-phone"
              type="tel"
              inputMode="tel"
              placeholder="081234567890"
              className="font-mono"
              value={form.phone}
              maxLength={16}
              onChange={(e) => setForm({ ...form, phone: onlyPhoneChars(e.target.value) })}
              aria-invalid={form.phone.length > 0 && !formPhoneValid}
            />
            <p className="text-[11px] text-muted-foreground">
              10–15 digit. Kredensial akun dikirim ke nomor ini.
            </p>
            {form.phone.length > 0 && !formPhoneValid && (
              <p className="text-[11px] text-rose-danger">Nomor WhatsApp/HP tidak valid.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sa-username" className="text-xs">
              Username <span className="text-rose-danger">*</span>
            </Label>
            <Input
              id="sa-username"
              placeholder="contoh: ahmad.fauzi"
              value={form.username}
              autoCapitalize="none"
              onChange={(e) => setForm({ ...form, username: normalizeUsername(e.target.value) })}
              maxLength={USERNAME_MAX}
              aria-invalid={form.username.length > 0 && !formUsernameValid}
              required
            />
            <p className="text-[11px] text-muted-foreground">{USERNAME_HINT}</p>
            {form.username.length > 0 && form.username.length < USERNAME_MIN && (
              <p className="text-[11px] text-rose-danger">
                Username minimal {USERNAME_MIN} karakter.
              </p>
            )}
            {!formUsernameValid && form.username.length >= USERNAME_MIN && (
              <p className="text-[11px] text-rose-danger">Format username tidak valid.</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sa-email" className="text-xs">
              Email (opsional)
            </Label>
            <Input
              id="sa-email"
              type="email"
              placeholder="staf@sekolah.sch.id"
              value={form.email}
              maxLength={MAX_EMAIL}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              aria-invalid={!formEmailValid}
            />
            {!formEmailValid && (
              <p className="text-[11px] text-rose-danger">Format email tidak valid.</p>
            )}
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
            Kata sandi dibuat otomatis oleh sistem dan dikirim ke WhatsApp/email staf. Admin tidak
            perlu dan tidak boleh mengetik kata sandi manual.
          </div>
        </div>
      </Modal>

      {/* Modal Reset Sandi */}
      <Modal
        isOpen={resetTarget !== null}
        onClose={() => setResetTarget(null)}
        title={`Reset Kata Sandi @${resetTarget?.username ?? ""}`}
        description="Sistem akan membuat kata sandi baru secara otomatis."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setResetTarget(null)}
              disabled={resetPw.isPending}
            >
              Batal
            </Button>
            <Button
              disabled={resetPw.isPending || !resetTarget}
              onClick={() => resetTarget && resetPw.mutate(resetTarget.id)}
            >
              {resetPw.isPending ? "Memproses..." : "Buat & Kirim Sandi"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-slate-600">
          <p>Kata sandi lama akan langsung tidak berlaku dan semua sesi login staf ini diakhiri.</p>
          <p>
            Kata sandi baru dikirim ke WhatsApp/email staf yang terdaftar. Jika pengiriman otomatis
            gagal, kredensial akan ditampilkan untuk diteruskan secara manual.
          </p>
        </div>
      </Modal>

      {/* Modal Kredensial */}
      <Modal
        isOpen={credential !== null}
        onClose={() => setCredential(null)}
        title="Kredensial Akun Staf"
        description="Sampaikan data ini hanya kepada staf yang bersangkutan."
        footer={<Button onClick={() => setCredential(null)}>Selesai</Button>}
      >
        {credential && (
          <div className="space-y-3">
            {credential.delivery.sent ? (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Kredensial berhasil dikirim via{" "}
                  {credential.delivery.channel === "email" ? "email" : "WhatsApp"}.
                </span>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">Pengiriman otomatis belum berhasil.</p>
                <p>
                  {credential.delivery.reason ||
                    "Provider WhatsApp/email belum dikonfigurasi. Kirim kredensial berikut secara manual."}
                </p>
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">Username</span>
                <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                  {credential.username}
                  <button
                    type="button"
                    className="text-slate-400 hover:text-emerald-700"
                    onClick={() => {
                      void navigator.clipboard.writeText(credential.username);
                      toast.success("Username disalin");
                    }}
                    title="Salin username"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </span>
              </div>
              {credential.tempPassword && (
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                  <span className="text-xs text-slate-500">Kata sandi sementara</span>
                  <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                    {credential.tempPassword}
                    <button
                      type="button"
                      className="text-slate-400 hover:text-emerald-700"
                      onClick={() => {
                        void navigator.clipboard.writeText(credential.tempPassword ?? "");
                        toast.success("Kata sandi disalin");
                      }}
                      title="Salin kata sandi"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </div>
              )}
            </div>

            {credential.delivery.waLink && (
              <Button asChild className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700">
                <a href={credential.delivery.waLink} target="_blank" rel="noreferrer">
                  Kirim via WhatsApp
                </a>
              </Button>
            )}

            <p className="text-[11px] text-muted-foreground">
              Staf wajib mengganti kata sandi setelah login pertama melalui menu Profil.
            </p>
          </div>
        )}
      </Modal>

      {/* Dialog Konfirmasi Cabut Akses */}
      <ConfirmDialog
        isOpen={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && remove.mutate(removeTarget.id)}
        title={`Cabut akses admin @${removeTarget?.username ?? ""}?`}
        message="User tersebut akan kehilangan hak akses administratif dan hanya berstatus sebagai pengguna reguler."
        confirmLabel="Cabut Akses Admin"
        variant="destructive"
        loading={remove.isPending}
      />
    </AppShell>
  );
}
