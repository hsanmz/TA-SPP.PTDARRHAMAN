import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { eq, inArray, like } from "drizzle-orm";
import { fromJSON, toJSON } from "seroval";
import { defaultSerovalPlugins as serovalPlugins } from "@tanstack/router-core";
import * as XLSX from "xlsx";
import {
  billCategories,
  events,
  invoices,
  parents,
  parentStudents,
  payments,
  sessions,
  sppSettings,
  students,
  userRoles,
  users,
} from "../../drizzle/schema";
import { createSession } from "../lib/backend/auth";
import { generateSppForPeriod } from "../lib/backend/spp";
import { db } from "../lib/db/client";
import { parseStudentFile } from "../lib/excel";

// Load built server & resolver map so tests exercise the full production SSR/ServerFn pipeline
const serverDir = join(import.meta.dir, "../../.output/server");
const resolverFile = readdirSync(serverDir).find((f) =>
  f.includes("tanstack-start-server-fn-resolver"),
);
if (!resolverFile) {
  throw new Error(
    "Build output not found. Run `bun run build` before running features-e2e.test.ts",
  );
}

const resolverSource = readFileSync(join(serverDir, resolverFile), "utf8");
const fnMap = new Map<string, string>();
for (const m of resolverSource.matchAll(
  /"([a-f0-9]+)":\s*\{\s*functionName:\s*"([^"]+)_createServerFn_handler"/g,
)) {
  fnMap.set(m[2]!, m[1]!);
}

const { default: server } = (await import(join(serverDir, "index.mjs"))) as {
  default: { fetch: (req: Request, env: unknown, ctx: unknown) => Promise<Response> };
};

async function callFn<T = unknown>(
  name: string,
  method: "GET" | "POST",
  data?: unknown,
  token?: string | null,
): Promise<T> {
  const id = fnMap.get(name);
  if (!id) throw new Error(`ServerFn "${name}" not found in resolver manifest.`);

  const headers: Record<string, string> = {
    Origin: "http://localhost",
    Accept: "application/json",
    "x-tsr-serverFn": "true",
  };
  if (token) headers["Authorization"] = `Bearer ${token}`;

  let url = `http://localhost/_serverFn/${id}`;
  let body: string | undefined;

  if (method === "GET") {
    if (data !== undefined) {
      const encoded = encodeURIComponent(
        JSON.stringify(toJSON({ data }, { plugins: serovalPlugins })),
      );
      url += `?payload=${encoded}`;
    }
  } else {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(toJSON({ data }, { plugins: serovalPlugins }));
  }

  const res = await server.fetch(
    new Request(url, { method, headers, body }),
    {},
    {
      waitUntil: () => {},
    },
  );
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} on ${name}: ${text}`);
  }
  const parsed = fromJSON({ t: JSON.parse(text), f: 63, m: [] }, { plugins: serovalPlugins }) as {
    result?: T;
    error?: unknown;
  };
  if (parsed?.error) {
    const err = parsed.error as { message?: string };
    throw new Error(err.message || String(parsed.error));
  }
  return parsed?.result as T;
}

describe("COMPREHENSIVE FEATURES E2E AUDIT (via Production ServerFn Pipeline)", () => {
  let adminToken: string;
  let superadminToken: string;
  let parentToken: string | null = null;

  let studentId: string;
  const importedStudentNis = "E2E-TEST-IMP-01";
  let parentId: string;
  let sppSettingId: string;
  let categoryId: string;
  let eventId: string;
  let manualInvoiceId: string;
  let eventInvoiceId: string;
  let confirmedPaymentId: string;
  let receiptNumber: string;

  async function cleanup() {
    const testStudents = await db
      .select({ id: students.id })
      .from(students)
      .where(like(students.nis, "E2E-TEST-%"))
      .all();
    const sIds = testStudents.map((s) => s.id);
    if (sIds.length > 0) {
      await db.delete(payments).where(inArray(payments.student_id, sIds));
      await db.delete(invoices).where(inArray(invoices.student_id, sIds));
      await db.delete(parentStudents).where(inArray(parentStudents.student_id, sIds));
      await db.delete(students).where(inArray(students.id, sIds));
    }

    const testParents = await db
      .select({ id: parents.id })
      .from(parents)
      .where(like(parents.full_name, "E2E Wali %"))
      .all();
    const pIds = testParents.map((p) => p.id);
    if (pIds.length > 0) {
      await db.delete(parentStudents).where(inArray(parentStudents.parent_id, pIds));
      await db.delete(parents).where(inArray(parents.id, pIds));
    }

    const testUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(like(users.username, "e2e_wali%"))
      .all();
    const uIds = testUsers.map((u) => u.id);
    if (uIds.length > 0) {
      await db.delete(sessions).where(inArray(sessions.user_id, uIds));
      await db.delete(userRoles).where(inArray(userRoles.user_id, uIds));
      await db.delete(users).where(inArray(users.id, uIds));
    }

    await db.delete(events).where(like(events.name, "E2E Event %"));
    await db.delete(billCategories).where(eq(billCategories.code, "E2E_CAT"));
    await db.delete(sppSettings).where(eq(sppSettings.class_name, "E2E-CLASS"));
  }

  let savedXenditKey: string | undefined;

  beforeAll(async () => {
    savedXenditKey = process.env["XENDIT_SECRET_KEY"];
    delete process.env["XENDIT_SECRET_KEY"];
    await cleanup();
    const admin = await db.select().from(users).where(eq(users.username, "admin")).get();
    const superadmin = await db.select().from(users).where(eq(users.username, "superadmin")).get();
    expect(admin).toBeDefined();
    expect(superadmin).toBeDefined();
    adminToken = await createSession(admin!.id);
    superadminToken = await createSession(superadmin!.id);
  });

  afterAll(async () => {
    if (savedXenditKey !== undefined) {
      process.env["XENDIT_SECRET_KEY"] = savedXenditKey;
    }
    await cleanup();
  });

  it("1. CRUD Pengaturan (SPP Setting, Bill Category, School Profile)", async () => {
    const sppRes = await callFn<{ ok: boolean }>(
      "createSppSetting",
      "POST",
      { scope: "class", class_name: "E2E-CLASS", amount: 350000 },
      adminToken,
    );
    expect(sppRes.ok).toBe(true);

    const sppList = await callFn<Array<{ id: string; class_name: string | null }>>(
      "listSppSettings",
      "GET",
      undefined,
      adminToken,
    );
    const createdSpp = sppList.find((s) => s.class_name === "E2E-CLASS");
    expect(createdSpp).toBeDefined();
    sppSettingId = createdSpp!.id;

    await callFn("toggleSppSetting", "POST", { id: sppSettingId, active: false }, adminToken);
    await callFn("toggleSppSetting", "POST", { id: sppSettingId, active: true }, adminToken);

    const catRes = await callFn<{ ok: boolean }>(
      "saveBillCategory",
      "POST",
      { code: "E2E_CAT", name: "Kategori E2E", default_amount: 125000, is_active: true },
      adminToken,
    );
    expect(catRes.ok).toBe(true);
    const cats = await callFn<Array<{ id: string; code: string }>>(
      "listBillCategories",
      "GET",
      undefined,
      adminToken,
    );
    const createdCat = cats.find((c) => c.code === "E2E_CAT");
    expect(createdCat).toBeDefined();
    categoryId = createdCat!.id;

    const schoolRes = await callFn<{ ok: boolean }>(
      "updateSchoolProfile",
      "POST",
      {
        name: "Pesantren Terpadu Darurrahman",
        short_name: "PTD",
        tagline: "Tagline Uji",
      },
      superadminToken,
    );
    expect(schoolRes.ok).toBe(true);
  });

  it("2. Edit Profil dengan Email & Nomor HP Kosong (Opsional)", async () => {
    const res = await callFn<{ ok: boolean }>(
      "updateProfile",
      "POST",
      { email: "", phone: "" },
      superadminToken,
    );
    expect(res.ok).toBe(true);
  });

  it("3. CRUD Siswa & Import/Parse Excel", async () => {
    const saved = await callFn<{ ok: boolean }>(
      "saveStudent",
      "POST",
      {
        nis: "E2E-TEST-001",
        full_name: "E2E Santri Satu",
        gender: "L",
        class_name: "E2E-CLASS",
        grade_level: 7,
        status: "active",
        guardian_phone: "",
      },
      adminToken,
    );
    expect(saved.ok).toBe(true);
    const createdList = await callFn<Array<{ id: string; nis: string }>>(
      "listStudents",
      "GET",
      undefined,
      adminToken,
    );
    const createdStudent = createdList.find((s) => s.nis === "E2E-TEST-001");
    expect(createdStudent).toBeDefined();
    studentId = createdStudent!.id;

    const updated = await callFn<{ ok: boolean }>(
      "saveStudent",
      "POST",
      {
        id: studentId,
        nis: "E2E-TEST-001",
        full_name: "E2E Santri Satu Edited",
        gender: "L",
        class_name: "E2E-CLASS",
        grade_level: 7,
        status: "active",
        guardian_phone: "081234567890",
      },
      adminToken,
    );
    expect(updated.ok).toBe(true);

    const detail = await callFn<{ full_name: string }>(
      "getStudent",
      "POST",
      { id: studentId },
      adminToken,
    );
    expect(detail.full_name).toBe("E2E Santri Satu Edited");

    const allStudents = await callFn<Array<{ id: string; nis: string }>>(
      "listStudents",
      "GET",
      undefined,
      adminToken,
    );
    expect(allStudents.some((s) => s.id === studentId)).toBe(true);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet([
      {
        NIS: importedStudentNis,
        Nama: "E2E Santri Import",
        Gender: "P",
        Kelas: "E2E-CLASS",
        Tingkat: 7,
      },
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "Siswa");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const file = new File([buf], "students.xlsx", {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const parsed = await parseStudentFile(file);
    expect(parsed.length).toBe(1);

    const impRes = await callFn<{ imported: number }>("importStudents", "POST", parsed, adminToken);
    expect(impRes.imported).toBe(1);
  });

  it("4. CRUD Orang Tua (Phone & Email Opsional, Link/Unlink, Toggle, Reset Password)", async () => {
    const created = await callFn<{ ok: boolean; parentId: string; tempPassword?: string }>(
      "createParent",
      "POST",
      {
        full_name: "E2E Wali Satu",
        phone: "",
        email: "",
        username: "e2e_wali_01",
        student_ids: [studentId],
      },
      adminToken,
    );
    expect(created.ok).toBe(true);
    expect(created.tempPassword).toBeDefined();
    parentId = created.parentId;

    const parentsList = await callFn<Array<{ id: string; user_id: string | null }>>(
      "listParents",
      "GET",
      undefined,
      adminToken,
    );
    const found = parentsList.find((p) => p.id === parentId);
    expect(found).toBeDefined();
    expect(found!.user_id).toBeTruthy();

    const portalData = await callFn<{
      parents: Array<{ id: string; user_id: string | null }>;
      students: Array<{ id: string }>;
      links: Array<{ parent_id: string; student_id: string }>;
    }>("listParentsPortalData", "GET", undefined, adminToken);
    expect(portalData.parents.some((p) => p.id === parentId)).toBe(true);
    expect(portalData.students.some((s) => s.id === studentId)).toBe(true);
    expect(
      portalData.links.some((l) => l.parent_id === parentId && l.student_id === studentId),
    ).toBe(true);

    await callFn("toggleParentUserActive", "POST", { parentId, active: false }, adminToken);
    await callFn("toggleParentUserActive", "POST", { parentId, active: true }, adminToken);

    const resetRes = await callFn<{ ok: boolean; tempPassword?: string }>(
      "resetParentPassword",
      "POST",
      { parentId },
      adminToken,
    );
    expect(resetRes.ok).toBe(true);
    expect(resetRes.tempPassword).toBeDefined();
    parentToken = await createSession(found!.user_id!);

    const allStudents = await callFn<Array<{ id: string; nis: string }>>(
      "listStudents",
      "GET",
      undefined,
      adminToken,
    );
    const impStudent = allStudents.find((s) => s.nis === importedStudentNis)!;
    await callFn(
      "addParentStudentLink",
      "POST",
      { parentId, studentId: impStudent.id },
      adminToken,
    );
    const links = await db
      .select()
      .from(parentStudents)
      .where(eq(parentStudents.parent_id, parentId))
      .all();
    const extraLink = links.find((l) => l.student_id === impStudent.id);
    expect(extraLink).toBeDefined();
    await callFn("removeParentStudentLink", "POST", { id: extraLink!.id }, adminToken);
  });

  it("5. Tagihan (Generate SPP, Manual Non-SPP) & Event", async () => {
    const generatedCount = await generateSppForPeriod(2026, 12);
    expect(generatedCount).toBeGreaterThanOrEqual(0);

    // Tagihan Non-SPP dengan minimal cicilan (170rb, min cicil 50rb)
    const manual = await callFn<{ ok: boolean; count: number; groupId: string }>(
      "createNonSppInvoice",
      "POST",
      {
        student_ids: [studentId],
        title: "Uang Buku E2E",
        amount: 170000,
        allow_installment: true,
        min_installment: 50000,
      },
      adminToken,
    );
    expect(manual.ok).toBe(true);
    expect(manual.count).toBe(1);

    const ev = await callFn<{ count: number; eventId: string }>(
      "createEvent",
      "POST",
      {
        name: "E2E Event Rihlah",
        total_amount: 400000,
        target: "class",
        class_name: "E2E-CLASS",
      },
      adminToken,
    );
    expect(ev.count).toBeGreaterThanOrEqual(1);
    eventId = ev.eventId;

    const eventsList = await callFn<Array<{ id: string }>>(
      "listEvents",
      "GET",
      undefined,
      adminToken,
    );
    expect(eventsList.some((e) => e.id === eventId)).toBe(true);

    const invRes = await callFn<{ rows: Array<{ id: string }> }>(
      "listInvoices",
      "POST",
      { search: "E2E" },
      adminToken,
    );
    expect(invRes.rows.length).toBeGreaterThanOrEqual(2);

    const studentInvs = await callFn<Array<{ id: string; event_id: string | null; title: string }>>(
      "detailStudentInvoices",
      "POST",
      { studentId },
      adminToken,
    );
    const manInv = studentInvs.find((i) => i.title === "Uang Buku E2E");
    expect(manInv).toBeDefined();
    manualInvoiceId = manInv!.id;
    const evInv = studentInvs.find((i) => i.event_id === eventId);
    expect(evInv).toBeDefined();
    eventInvoiceId = evInv!.id;
  });

  it("6. Pembayaran (Minimal Cicilan 170rb/50rb, Sisa 20rb Wajib Lunas, Batch, Submit, Confirm, Reject, Void, Kuitansi, Monitoring)", async () => {
    // Uji minimal cicilan: 170rb min 50rb -> bayar 30rb harus ditolak
    await expect(
      callFn(
        "recordPayment",
        "POST",
        {
          invoice_id: manualInvoiceId,
          amount: 30000,
          infaq_amount: 0,
          method: "offline",
        },
        adminToken,
      ),
    ).rejects.toThrow(/minimal/i);

    // Bayar 75rb + 75rb -> sisa 20rb
    await callFn(
      "recordPayment",
      "POST",
      {
        invoice_id: manualInvoiceId,
        amount: 75000,
        infaq_amount: 0,
        method: "offline",
      },
      adminToken,
    );
    await callFn(
      "recordPayment",
      "POST",
      {
        invoice_id: manualInvoiceId,
        amount: 75000,
        infaq_amount: 0,
        method: "offline",
      },
      adminToken,
    );

    // Sisa 20rb (< 50rb): bayar 10rb harus ditolak, bayar 20rb (lunas) diterima
    await expect(
      callFn(
        "recordPayment",
        "POST",
        {
          invoice_id: manualInvoiceId,
          amount: 10000,
          infaq_amount: 0,
          method: "offline",
        },
        adminToken,
      ),
    ).rejects.toThrow(/wajib dilunasi/i);

    const rec = await callFn<{ ok: boolean }>(
      "recordPayment",
      "POST",
      {
        invoice_id: manualInvoiceId,
        amount: 20000,
        infaq_amount: 10000,
        method: "offline",
        note: "Pelunasan sisa E2E",
      },
      adminToken,
    );
    expect(rec.ok).toBe(true);

    // Cek monitoring grup tagihan (/tagihan/$tagihanId)
    const groupDetail = await callFn<{
      meta: { totalPaid: number; paidCount: number };
      students: Array<{ student_id: string }>;
      payments: Array<{ amount: number }>;
    }>("getInvoiceGroupDetail", "POST", { id: manualInvoiceId }, adminToken);
    expect(groupDetail.students.length).toBe(1);
    expect(groupDetail.payments.length).toBe(3);
    expect(groupDetail.meta.paidCount).toBe(1);

    const batch = await callFn<{ ok: boolean; receipts: string[] }>(
      "recordBatchPayment",
      "POST",
      {
        student_id: studentId,
        method: "offline",
        items: [{ invoice_id: eventInvoiceId, amount: 100000, infaq_amount: 0 }],
        spp_periods: [],
      },
      adminToken,
    );
    expect(batch.ok).toBe(true);
    expect(batch.receipts.length).toBe(1);
    receiptNumber = batch.receipts[0]!;

    const receiptData = await callFn<{ receipt_number: string }>(
      "getReceipt",
      "POST",
      { receiptNumber },
      null,
    );
    expect(receiptData.receipt_number).toBe(receiptNumber);

    const sub = await callFn<{ ok: boolean }>(
      "submitPayment",
      "POST",
      {
        invoice_id: eventInvoiceId,
        amount: 100000,
        infaq_amount: 0,
        method: "qris",
        proof_url: "https://example.com/dummy-proof.webp",
      },
      parentToken,
    );
    expect(sub.ok).toBe(true);

    const payRes = await callFn<{ rows: Array<{ id: string; invoice_id: string | null }> }>(
      "listPayments",
      "POST",
      { status: "pending", search: "E2E" },
      adminToken,
    );
    const pending = payRes.rows.find((p) => p.invoice_id === eventInvoiceId);
    expect(pending).toBeDefined();
    confirmedPaymentId = pending!.id;

    const conf = await callFn<{ ok: boolean }>(
      "confirmPayment",
      "POST",
      { paymentId: confirmedPaymentId },
      adminToken,
    );
    expect(conf.ok).toBe(true);

    const vd = await callFn<{ ok: boolean }>(
      "voidPayment",
      "POST",
      { paymentId: confirmedPaymentId, reason: "Uji pembatalan E2E" },
      adminToken,
    );
    expect(vd.ok).toBe(true);

    await callFn(
      "submitPayment",
      "POST",
      {
        invoice_id: eventInvoiceId,
        amount: 50000,
        infaq_amount: 0,
        method: "qris",
        proof_url: "https://example.com/dummy-proof-2.webp",
      },
      parentToken,
    );

    const payRes2 = await callFn<{ rows: Array<{ id: string; invoice_id: string | null }> }>(
      "listPayments",
      "POST",
      { status: "pending", search: "E2E" },
      adminToken,
    );
    const pending2 = payRes2.rows.find((p) => p.invoice_id === eventInvoiceId);
    expect(pending2).toBeDefined();
    const rej = await callFn<{ ok: boolean }>(
      "rejectPayment",
      "POST",
      { paymentId: pending2!.id, reason: "Bukti buram E2E" },
      adminToken,
    );
    expect(rej.ok).toBe(true);
  });

  it("7. Kanal Pembayaran (Tunai, Transfer, Payment Gateway) & Laporan Keseluruhan + Infaq", async () => {
    const invRes = await callFn<{ ok: boolean; count: number; groupId: string }>(
      "createNonSppInvoice",
      "POST",
      {
        student_id: studentId,
        title: "Uji Kanal Dana E2E",
        amount: 300000,
        allow_installment: true,
      },
      adminToken,
    );
    expect(invRes.ok).toBe(true);
    const invs = await callFn<Array<{ id: string; title: string }>>(
      "detailStudentInvoices",
      "POST",
      { studentId },
      adminToken,
    );
    const kanalInv = invs.find((i) => i.title === "Uji Kanal Dana E2E")!;
    expect(kanalInv).toBeDefined();

    // Admin input manual hanya boleh cash (Tunai) atau transfer (Rekening), tidak boleh payment_gateway
    await expect(
      callFn(
        "recordBatchPayment",
        "POST",
        {
          student_id: studentId,
          method: "payment_gateway",
          items: [{ invoice_id: kanalInv.id, amount: 100000, infaq_amount: 0 }],
          spp_periods: [],
        },
        adminToken,
      ),
    ).rejects.toThrow();

    // Bayar manual admin via cash (+ infaq 10rb) dan transfer (+ infaq 15rb)
    await callFn(
      "recordBatchPayment",
      "POST",
      {
        student_id: studentId,
        method: "cash",
        items: [{ invoice_id: kanalInv.id, amount: 100000, infaq_amount: 10000 }],
        spp_periods: [],
      },
      adminToken,
    );
    await callFn(
      "recordBatchPayment",
      "POST",
      {
        student_id: studentId,
        method: "transfer",
        items: [{ invoice_id: kanalInv.id, amount: 100000, infaq_amount: 15000 }],
        spp_periods: [],
      },
      adminToken,
    );

    // Pembayaran via Payment Gateway berasal dari submitPayment (portal wali / gateway) lalu dikonfirmasi
    await callFn(
      "submitPayment",
      "POST",
      {
        invoice_id: kanalInv.id,
        amount: 100000,
        infaq_amount: 25000,
        method: "payment_gateway",
      },
      parentToken,
    );
    const pgPendingList = await callFn<{
      rows: Array<{ id: string; invoice_id: string | null; method: string }>;
    }>("listPayments", "POST", { status: "pending", channel: "payment_gateway" }, adminToken);
    const pgPending = pgPendingList.rows.find((p) => p.invoice_id === kanalInv.id);
    expect(pgPending).toBeDefined();
    await callFn("confirmPayment", "POST", { paymentId: pgPending!.id }, adminToken);

    const transferFiltered = await callFn<{
      rows: Array<{ method: string; amount: number; infaq_amount: number }>;
      summary: { totalAll: number; confirmedCount: number; confirmedTotal: number };
    }>("listPayments", "POST", { channel: "transfer", search: "E2E" }, adminToken);
    expect(transferFiltered.rows.some((r) => r.method === "transfer")).toBe(true);
    expect(transferFiltered.summary.confirmedTotal).toBeGreaterThanOrEqual(115000);

    const dashAll = await callFn<{
      cash: number;
      transfer: number;
      payment_gateway: number;
      infaqCash: number;
      infaqTransfer: number;
      infaqGateway: number;
    }>("dashboardSummary", "POST", { all: true }, adminToken);
    expect(dashAll.cash).toBeGreaterThanOrEqual(110000);
    expect(dashAll.transfer).toBeGreaterThanOrEqual(115000);
    expect(dashAll.payment_gateway).toBeGreaterThanOrEqual(125000);
    expect(dashAll.infaqTransfer).toBeGreaterThanOrEqual(15000);
    expect(dashAll.infaqGateway).toBeGreaterThanOrEqual(25000);

    const dashCombined = await callFn<{
      summary: {
        cash: number;
        transfer: number;
        payment_gateway: number;
        infaqTransfer: number;
        infaqGateway: number;
      };
      trend: Array<{ month: string; total: number }>;
    }>("adminDashboardData", "POST", { all: true, months: 6 }, adminToken);
    expect(dashCombined.summary.cash).toBe(dashAll.cash);
    expect(dashCombined.summary.transfer).toBe(dashAll.transfer);
    expect(dashCombined.summary.payment_gateway).toBe(dashAll.payment_gateway);
    expect(dashCombined.trend.length).toBe(6);

    const repAll = await callFn<{
      payments: Array<{ method: string; amount: number; infaq_amount: number }>;
    }>("getReportData", "POST", { all: true }, adminToken);
    expect(repAll.payments.some((p) => p.method === "transfer")).toBe(true);
    expect(repAll.payments.some((p) => p.method === "payment_gateway")).toBe(true);

    const repSummary = await callFn<{
      txCount: number;
      cash: { total: number };
      transfer: { total: number; infaq: number };
      paymentGateway: { total: number; infaq: number };
    }>("getReportSummary", "POST", { all: true }, adminToken);
    expect(repSummary.txCount).toBeGreaterThanOrEqual(3);
    expect(repSummary.cash.total).toBe(dashAll.cash);
    expect(repSummary.transfer.total).toBe(dashAll.transfer);
    expect(repSummary.transfer.infaq).toBe(dashAll.infaqTransfer);
    expect(repSummary.paymentGateway.total).toBe(dashAll.payment_gateway);
    expect(repSummary.paymentGateway.infaq).toBe(dashAll.infaqGateway);

    // Uji soft-delete grup berbayar -> masuk Arsip -> Restore -> Archive kembali
    const archGroup = await callFn<{ ok: boolean; deleted: boolean }>(
      "archiveInvoiceGroup",
      "POST",
      { id: kanalInv.id },
      adminToken,
    );
    expect(archGroup.ok).toBe(true);
    expect(archGroup.deleted).toBe(false);

    const restGroup = await callFn<{ ok: boolean; restored: number }>(
      "restoreInvoiceGroup",
      "POST",
      { id: kanalInv.id },
      adminToken,
    );
    expect(restGroup.ok).toBe(true);
    expect(restGroup.restored).toBeGreaterThanOrEqual(1);
  });

  it("7b. Portal Wali Payment Gateway (Xendit Simulation Batch + Student History Filter)", async () => {
    const dash = await callFn<{
      students: Array<{ id: string }>;
      sppTariffByStudent: Record<string, number | null>;
    }>("parentDashboard", "GET", undefined, parentToken);
    expect(dash.students.some((s) => s.id === studentId)).toBe(true);
    expect(dash.sppTariffByStudent[studentId]).toBe(350000);

    const invRes = await callFn<{ ok: boolean }>(
      "createNonSppInvoice",
      "POST",
      {
        student_id: studentId,
        title: "Uji Xendit Parent E2E",
        amount: 75000,
        allow_installment: false,
      },
      adminToken,
    );
    expect(invRes.ok).toBe(true);

    const invs = await callFn<Array<{ id: string; title: string }>>(
      "detailStudentInvoices",
      "POST",
      { studentId },
      adminToken,
    );
    const nonSppInv = invs.find((i) => i.title === "Uji Xendit Parent E2E")!;
    expect(nonSppInv).toBeDefined();

    const checkout = await callFn<{
      ok: boolean;
      mode: string;
      externalId: string;
      total: number;
      count: number;
    }>(
      "createParentGatewayPayment",
      "POST",
      {
        student_id: studentId,
        infaq_amount: 10000,
        note: "Uji checkout wali Xendit",
        spp_periods: [{ year: 2027, month: 3 }],
        items: [{ invoice_id: nonSppInv.id, amount: 75000, infaq_amount: 0 }],
      },
      parentToken,
    );
    expect(checkout.ok).toBe(true);
    expect(checkout.mode).toBe("simulation");
    expect(checkout.externalId.startsWith("XND-")).toBe(true);
    expect(checkout.count).toBe(2);
    expect(checkout.total).toBe(350000 + 75000 + 10000);

    const simConfirm = await callFn<{
      ok: boolean;
      receiptNumber: string | null;
      receipts?: string[];
    }>("simulateParentGatewaySuccess", "POST", { externalId: checkout.externalId }, parentToken);
    expect(simConfirm.ok).toBe(true);
    expect(simConfirm.receiptNumber).toBeTruthy();

    const parentHistory = await callFn<{
      rows: Array<{
        method: string;
        batch_receipt_number: string | null;
        student_id: string | null;
      }>;
    }>("listPayments", "POST", { admin: false, studentId, page: 1, pageSize: 20 }, parentToken);
    expect(parentHistory.rows.some((r) => r.method === "payment_gateway")).toBe(true);
    expect(parentHistory.rows.some((r) => r.method === "cash")).toBe(true);
    expect(
      parentHistory.rows.some((r) => r.batch_receipt_number === simConfirm.receiptNumber),
    ).toBe(true);
  });

  it("8. Archive/Delete & Restore (Invoice, Parent, Student, Category, SPP Setting)", async () => {
    await callFn(
      "createNonSppInvoice",
      "POST",
      { student_id: studentId, title: "Uji Arsip", amount: 10000, allow_installment: false },
      adminToken,
    );
    const archiveInvs = await callFn<Array<{ id: string; title: string }>>(
      "detailStudentInvoices",
      "POST",
      { studentId },
      adminToken,
    );
    const arsipInv = archiveInvs.find((i) => i.title === "Uji Arsip");
    expect(arsipInv).toBeDefined();
    await callFn("archiveInvoice", "POST", { id: arsipInv!.id }, adminToken);
    await callFn("deleteParent", "POST", { id: parentId }, adminToken);
    const archStud = await callFn<{ ok: boolean; deleted: boolean }>(
      "archiveStudent",
      "POST",
      { id: studentId },
      adminToken,
    );
    expect(archStud.deleted).toBe(false);

    const archiveCounts = await callFn<{
      invoicesCount: number;
      studentsCount: number;
      parentsCount: number;
      voidedPaymentsCount: number;
    }>("getArchiveCounts", "GET", undefined, adminToken);
    expect(archiveCounts.studentsCount).toBeGreaterThanOrEqual(1);
    expect(archiveCounts.parentsCount).toBeGreaterThanOrEqual(1);

    const studDetail = await callFn<{
      student: { id: string };
      payments: Array<{ id: string }>;
    }>("getArchivedStudentDetail", "POST", { id: studentId }, adminToken);
    expect(studDetail.student.id).toBe(studentId);
    expect(studDetail.payments.length).toBeGreaterThanOrEqual(1);

    const restoredStud = await callFn<{ ok: boolean }>(
      "restoreStudent",
      "POST",
      { id: studentId },
      adminToken,
    );
    expect(restoredStud.ok).toBe(true);

    await callFn("archiveStudent", "POST", { id: studentId }, adminToken);
    await callFn("deleteBillCategory", "POST", { id: categoryId }, adminToken);
    await callFn("deleteSppSetting", "POST", { id: sppSettingId }, adminToken);
  });
});
