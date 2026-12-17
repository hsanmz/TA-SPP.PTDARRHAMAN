import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Building2, CalendarDays, Plus, Tags, Trash2, Wallet } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  listSppSettings,
  createSppSetting,
  toggleSppSetting,
  deleteSppSetting,
} from "@/lib/api/settings";
import { listBillCategories, saveBillCategory, deleteBillCategory } from "@/lib/api/entities";
import { getSchoolProfile } from "@/lib/api/payments";
import { updateSchoolProfile } from "@/lib/api/reports";
import { useAuth } from "@/lib/useAuth";
import { rupiah } from "@/lib/format";
import { currentSemester } from "@/lib/semester";
import {
  MAX_AMOUNT,
  MAX_NAME,
  PHONE_MAX_INPUT,
  onlyDigits,
  onlyPhoneChars,
} from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { TabsTrigger } from "@/components/ui/tabs";
import TabsBarCard from "@/components/shared/TabsBarCard";
import PageHeaderCard from "@/components/shared/PageHeaderCard";

export const Route = createFileRoute("/_authenticated/pengaturan")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Pengaturan - PayPTD" },
      {
        name: "description",
        content: "Atur profil sekolah, tarif SPP, dan kategori tagihan non-SPP.",
      },
      { property: "og:title", content: "Pengaturan - PayPTD" },
      {
        property: "og:description",
        content: "Atur profil sekolah, tarif SPP, dan kategori tagihan.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pengaturan,
});

const card = "rounded-2xl border border-slate-100 bg-white p-5 shadow-sm";
const rowAction =
  "rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 transition-colors hover:bg-emerald-light/40 hover:text-emerald-primary";
const deleteBtn =
  "grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-rose-danger transition-colors hover:bg-rose-danger/10";

const emptySpp = {
  amount: "",
  scope: "all" as "all" | "class" | "grade",
  class_name: "",
  grade_level: "",
};

function Pengaturan() {
  const { role, isAdmin, user } = useAuth();
  const [activeTab, setActiveTab] = useState("profil");
  const semester = currentSemester();

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Pengaturan" user={user}>
        <EmptyState
          icon={Building2}
          title="Halaman ini hanya untuk admin"
          description="Anda masuk sebagai orang tua. Pengaturan hanya bisa diakses oleh admin sekolah."
        />
      </AppShell>
    );
  }

  const tabClass =
    "flex-1 sm:flex-initial gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-slate-600 transition-all data-[state=active]:bg-white data-[state=active]:text-emerald-primary data-[state=active]:shadow-sm sm:text-sm";

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Pengaturan" user={user}>
      <div className="space-y-5">
        <PageHeaderCard
          title="Pengaturan Sistem"
          description="Profil sekolah, tarif SPP bulanan, dan kategori tagihan non-SPP. Tahun ajaran mengikuti semester berjalan secara otomatis."
          blocks={[
            {
              icon: CalendarDays,
              label: "Tahun Ajaran Aktif (Otomatis)",
              value: `Semester ${semester.label}`,
              active: true,
            },
          ]}
        />

        <TabsBarCard value={activeTab} onValueChange={setActiveTab}>
          <TabsTrigger value="profil" className={tabClass}>
            <Building2 className="h-3.5 w-3.5" />
            <span>Profil Sekolah</span>
          </TabsTrigger>
          <TabsTrigger value="spp" className={tabClass}>
            <Wallet className="h-3.5 w-3.5" />
            <span>Tarif SPP</span>
          </TabsTrigger>
          <TabsTrigger value="kategori" className={tabClass}>
            <Tags className="h-3.5 w-3.5" />
            <span>Kategori Tagihan</span>
          </TabsTrigger>
        </TabsBarCard>

        {activeTab === "profil" && <SchoolProfilePanel />}
        {activeTab === "spp" && <SppPanel empty={emptySpp} />}
        {activeTab === "kategori" && <BillCategoriesPanel />}
      </div>
    </AppShell>
  );
}

function PanelHeader({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: typeof Building2;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-light text-emerald-primary ring-1 ring-emerald-primary/10">
          <Icon className="h-4 w-4" strokeWidth={1.7} />
        </div>
        <div>
          <h2 className="font-heading text-sm font-bold">{title}</h2>
          {description && <p className="text-xs text-slate-500">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

type SchoolProfile = {
  name: string;
  short_name: string;
  address: string;
  phone: string;
  email: string;
  tagline: string;
};

const emptyProfile: SchoolProfile = {
  name: "PayPTD",
  short_name: "PayPTD",
  address: "",
  phone: "",
  email: "",
  tagline: "",
};

function SchoolProfilePanel() {
  const qc = useQueryClient();
  const { data: profile } = useQuery({
    queryKey: ["school-profile"],
    queryFn: () => getSchoolProfile(),
  });
  const [form, setForm] = useState<SchoolProfile>(emptyProfile);

  useEffect(() => {
    if (!profile) return;
    setForm({
      name: profile.name ?? emptyProfile.name,
      short_name: profile.short_name ?? emptyProfile.short_name,
      address: profile.address ?? "",
      phone: profile.phone ?? "",
      email: profile.email ?? "",
      tagline: profile.tagline ?? "",
    });
  }, [profile]);

  const save = useMutation({
    mutationFn: () =>
      updateSchoolProfile({
        data: {
          name: form.name.trim() || "PayPTD",
          short_name: form.short_name.trim() || "PayPTD",
          address: form.address.trim() || null,
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          tagline: form.tagline.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success("Profil sekolah disimpan");
      void qc.invalidateQueries({ queryKey: ["school-profile"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const emailInvalid = Boolean(form.email.trim()) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email);

  return (
    <div className={card}>
      <PanelHeader
        icon={Building2}
        title="Profil sekolah"
        description="Nama sekolah tampil pada kuitansi dan portal wali santri."
      />

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="profile-name">Nama resmi</Label>
          <Input
            id="profile-name"
            value={form.name}
            maxLength={MAX_NAME}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-short">Nama singkat</Label>
          <Input
            id="profile-short"
            value={form.short_name}
            maxLength={60}
            onChange={(e) => setForm({ ...form, short_name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="profile-tagline">Tagline</Label>
          <Input
            id="profile-tagline"
            value={form.tagline}
            maxLength={255}
            placeholder="Contoh: Sekolah Islam Terpadu"
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
          />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label htmlFor="profile-address">Alamat</Label>
          <Input
            id="profile-address"
            value={form.address}
            maxLength={255}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-phone">Telepon sekolah</Label>
          <Input
            id="profile-phone"
            type="tel"
            inputMode="tel"
            value={form.phone}
            maxLength={PHONE_MAX_INPUT}
            placeholder="081234567890"
            onChange={(e) => setForm({ ...form, phone: onlyPhoneChars(e.target.value) })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="profile-email">Email sekolah</Label>
          <Input
            id="profile-email"
            type="email"
            value={form.email}
            maxLength={120}
            placeholder="admin@sekolah.sch.id"
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            aria-invalid={emailInvalid}
          />
          {emailInvalid && (
            <p className="text-[11px] text-rose-danger">Format email tidak valid.</p>
          )}
        </div>
      </div>
      <div className="mt-4 flex justify-end">
        <Button
          onClick={() => save.mutate()}
          disabled={save.isPending || !profile || emailInvalid || !form.name.trim()}
        >
          {save.isPending ? "Menyimpan..." : "Simpan profil"}
        </Button>
      </div>
    </div>
  );
}

function SppPanel({ empty }: { empty: typeof emptySpp }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...empty });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const { data: settings = [] } = useQuery({
    queryKey: ["spp-settings"],
    queryFn: () => listSppSettings(),
  });

  const create = useMutation({
    mutationFn: () =>
      createSppSetting({
        data: {
          amount: Number(form.amount || 0),
          scope: form.scope,
          class_name: form.scope === "class" ? form.class_name.trim() || null : null,
          grade_level: form.scope === "grade" ? Number(form.grade_level) || null : null,
        },
      }),
    onSuccess: () => {
      toast.success("Nominal SPP disimpan");
      setOpen(false);
      setForm({ ...empty });
      void qc.invalidateQueries({ queryKey: ["spp-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggle = async (id: string, active: boolean) => {
    try {
      await toggleSppSetting({ data: { id, active } });
      void qc.invalidateQueries({ queryKey: ["spp-settings"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const remove = useMutation({
    mutationFn: (id: string) => deleteSppSetting({ data: { id } }),
    onSuccess: () => {
      toast.success("Nominal SPP dihapus");
      setDeleteId(null);
      void qc.invalidateQueries({ queryKey: ["spp-settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const amountNumber = Number(form.amount || 0);
  const invalidAmount = amountNumber <= 0 || amountNumber > MAX_AMOUNT;
  const invalidClass = form.scope === "class" && form.class_name.trim().length < 1;
  const invalidGrade =
    form.scope === "grade" && (Number(form.grade_level) < 1 || Number(form.grade_level) > 12);

  return (
    <div className="space-y-4">
      <div className={card}>
        <PanelHeader
          icon={Wallet}
          title="Tarif SPP bulanan"
          description="Tarif dipakai untuk membuat tagihan SPP setiap bulan. Tahun ajaran mengikuti semester berjalan otomatis."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setForm({ ...empty });
                setOpen(true);
              }}
            >
              <Plus className="mr-1.5 h-4 w-4" strokeWidth={1.6} />
              Tarif baru
            </Button>
          }
        />

        <div className="mt-4 space-y-3">
          {settings.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="Belum ada tarif SPP"
              description="Tambahkan tarif agar tagihan SPP bulanan bisa dibuat otomatis untuk siswa."
              actionLabel="Tambah tarif"
              onAction={() => setOpen(true)}
            />
          ) : (
            settings.map((setting) => (
              <div
                key={setting.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/40 p-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold tabular-nums text-slate-900">
                    {rupiah(setting.amount)}
                    <span className="ml-1 text-xs font-normal text-slate-500">/ bulan</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {setting.class_name
                      ? `Kelas ${setting.class_name}`
                      : setting.grade_level
                        ? `Tingkat ${setting.grade_level}`
                        : "Semua siswa"}
                    {" - "}
                    {setting.active ? "aktif" : "nonaktif"}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    className={rowAction}
                    onClick={() => void toggle(setting.id, !setting.active)}
                  >
                    {setting.active ? "Nonaktifkan" : "Aktifkan"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Hapus tarif ${rupiah(setting.amount)}`}
                    className={deleteBtn}
                    onClick={() => setDeleteId(setting.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Tambah tarif SPP"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={create.isPending}>
              Batal
            </Button>
            <Button
              onClick={() => create.mutate()}
              disabled={create.isPending || invalidAmount || invalidClass || invalidGrade}
            >
              {create.isPending ? "Menyimpan..." : "Simpan tarif"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="spp-amount">Nominal per bulan (Rp)</Label>
            <Input
              id="spp-amount"
              inputMode="numeric"
              className="font-mono"
              placeholder="0"
              value={form.amount}
              maxLength={9}
              onChange={(e) => setForm({ ...form, amount: onlyDigits(e.target.value, 9) })}
            />
            {form.amount && <p className="text-[11px] text-emerald-700">{rupiah(amountNumber)}</p>}
            {invalidAmount && form.amount && (
              <p className="text-[11px] text-rose-danger">
                Nominal harus antara Rp1 dan {rupiah(MAX_AMOUNT)}.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="spp-scope">Berlaku untuk</Label>
            <Select
              value={form.scope}
              onValueChange={(v) => setForm({ ...form, scope: v as typeof form.scope })}
            >
              <SelectTrigger id="spp-scope">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua siswa</SelectItem>
                <SelectItem value="class">Kelas tertentu</SelectItem>
                <SelectItem value="grade">Tingkat tertentu</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {form.scope === "class" && (
            <div className="space-y-1.5">
              <Label htmlFor="spp-class">Nama kelas</Label>
              <Input
                id="spp-class"
                value={form.class_name}
                maxLength={50}
                placeholder="Contoh: 7A"
                onChange={(e) => setForm({ ...form, class_name: e.target.value })}
              />
            </div>
          )}
          {form.scope === "grade" && (
            <div className="space-y-1.5">
              <Label htmlFor="spp-grade">Tingkat (1-12)</Label>
              <Input
                id="spp-grade"
                type="number"
                inputMode="numeric"
                min={1}
                max={12}
                value={form.grade_level}
                onChange={(e) => setForm({ ...form, grade_level: onlyDigits(e.target.value, 2) })}
              />
              {invalidGrade && form.grade_level && (
                <p className="text-[11px] text-rose-danger">Tingkat harus 1 sampai 12.</p>
              )}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && remove.mutate(deleteId)}
        title="Hapus tarif SPP?"
        message="Tagihan yang sudah dibuat tidak berubah. Tarif ini tidak akan dipakai lagi untuk tagihan baru."
        confirmLabel="Hapus"
        variant="destructive"
        loading={remove.isPending}
      />
    </div>
  );
}

const emptyCategory = {
  id: "",
  code: "",
  name: "",
  default_amount: "",
  is_active: true,
};

function BillCategoriesPanel() {
  const qc = useQueryClient();
  const { data: categories = [] } = useQuery({
    queryKey: ["bill-categories"],
    queryFn: () => listBillCategories(),
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyCategory });
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      saveBillCategory({
        data: {
          id: form.id || undefined,
          code: form.code.trim(),
          name: form.name.trim(),
          default_amount: form.default_amount ? Number(form.default_amount) : null,
          is_active: form.is_active,
        },
      }),
    onSuccess: () => {
      toast.success(form.id ? "Kategori diperbarui" : "Kategori ditambahkan");
      setOpen(false);
      setForm({ ...emptyCategory });
      void qc.invalidateQueries({ queryKey: ["bill-categories"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteBillCategory({ data: { id } }),
    onSuccess: () => {
      toast.success("Kategori dihapus");
      setDeleteId(null);
      void qc.invalidateQueries({ queryKey: ["bill-categories"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const codeValid = /^[A-Za-z0-9._-]{1,20}$/.test(form.code.trim());
  const amountNumber = Number(form.default_amount || 0);
  const invalidAmount =
    Boolean(form.default_amount) && (amountNumber <= 0 || amountNumber > MAX_AMOUNT);

  return (
    <div className={card}>
      <PanelHeader
        icon={Tags}
        title="Kategori tagihan"
        description="Referensi kategori untuk tagihan non-SPP, misalnya kegiatan atau seragam."
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setForm({ ...emptyCategory });
              setOpen(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" strokeWidth={1.6} />
            Tambah
          </Button>
        }
      />

      <div className="mt-4 divide-y divide-slate-100">
        {categories.map((category) => (
          <div key={category.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900">
                {category.name}{" "}
                <span className="text-xs font-normal text-slate-500">({category.code})</span>
              </p>
              <p className="text-xs text-slate-500">
                {category.default_amount ? `${rupiah(category.default_amount)} default - ` : ""}
                {category.is_active ? "aktif" : "nonaktif"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                className={rowAction}
                onClick={() => {
                  setForm({
                    id: category.id,
                    code: category.code,
                    name: category.name,
                    default_amount: category.default_amount ? String(category.default_amount) : "",
                    is_active: category.is_active,
                  });
                  setOpen(true);
                }}
              >
                Ubah
              </button>
              <button
                type="button"
                aria-label={`Hapus kategori ${category.name}`}
                className={deleteBtn}
                onClick={() => setDeleteId(category.id)}
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
              </button>
            </div>
          </div>
        ))}
        {categories.length === 0 && (
          <p className="py-4 text-center text-sm text-slate-500">Belum ada kategori.</p>
        )}
      </div>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={form.id ? "Ubah kategori" : "Tambah kategori"}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={save.isPending}>
              Batal
            </Button>
            <Button
              onClick={() => save.mutate()}
              disabled={save.isPending || !codeValid || !form.name.trim() || invalidAmount}
            >
              {save.isPending ? "Menyimpan..." : "Simpan"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="cat-code">Kode</Label>
            <Input
              id="cat-code"
              value={form.code}
              maxLength={20}
              placeholder="OLAHRAGA"
              onChange={(e) =>
                setForm({
                  ...form,
                  code: e.target.value.toUpperCase().replace(/[^A-Za-z0-9._-]/g, ""),
                })
              }
            />
            {form.code && !codeValid && (
              <p className="text-[11px] text-rose-danger">
                Maksimal 20 karakter: huruf, angka, titik, garis bawah, atau strip.
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cat-amount">Nominal default (Rp, opsional)</Label>
            <Input
              id="cat-amount"
              inputMode="numeric"
              className="font-mono"
              value={form.default_amount}
              maxLength={9}
              onChange={(e) => setForm({ ...form, default_amount: onlyDigits(e.target.value, 9) })}
            />
            {invalidAmount && (
              <p className="text-[11px] text-rose-danger">
                Nominal harus antara Rp1 dan {rupiah(MAX_AMOUNT)}.
              </p>
            )}
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cat-name">Nama kategori</Label>
            <Input
              id="cat-name"
              value={form.name}
              maxLength={MAX_NAME}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
            />
            Kategori aktif
          </label>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => setDeleteId(null)}
        onConfirm={() => deleteId && remove.mutate(deleteId)}
        title="Hapus kategori?"
        message="Kategori ini akan dihapus permanen."
        confirmLabel="Hapus"
        variant="destructive"
        loading={remove.isPending}
      />
    </div>
  );
}
