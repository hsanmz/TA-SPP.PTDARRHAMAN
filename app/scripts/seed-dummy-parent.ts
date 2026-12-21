import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createClient as createWebClient } from "@libsql/client/web";
import { drizzle as drizzleWeb } from "drizzle-orm/libsql/web";
import { and, eq } from "drizzle-orm";
import * as schema from "../drizzle/schema";
import { hashPassword } from "../src/lib/backend/crypto";

const url = process.env.DATABASE_URL ?? "file:./data/ta-spp.db";
const authToken = process.env.DATABASE_AUTH_TOKEN;

type LibSqlClient = { close?: () => void };
type DrizzleDb = ReturnType<typeof drizzleWeb<typeof schema>>;

let client: LibSqlClient | undefined;
let db: DrizzleDb;

if (url.startsWith("file:")) {
  if (url.startsWith("file:.")) mkdirSync(dirname(resolve(url.slice(5))), { recursive: true });
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { createClient } = require("@libsql/client");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require("drizzle-orm/libsql");
    client = createClient({ url, authToken });
    db = drizzle(client, { schema });
  } catch {
    client = createWebClient({ url, authToken });
    db = drizzleWeb(client, { schema });
  }
} else {
  client = createWebClient({ url, authToken });
  db = drizzleWeb(client, { schema });
}

async function run() {
  const username = "wali1";
  const password = "Wali123!.";

  // 1. Upsert user orang tua
  let user = await db.select().from(schema.users).where(eq(schema.users.username, username)).get();
  if (!user) {
    const inserted = await db
      .insert(schema.users)
      .values({
        username,
        full_name: "Bpk. Ahmad Fauzi",
        phone: "081234567890",
        email: "wali1@example.com",
        password_hash: await hashPassword(password),
        is_active: true,
      })
      .returning();
    user = inserted[0]!;
  } else {
    await db
      .update(schema.users)
      .set({
        full_name: "Bpk. Ahmad Fauzi",
        phone: "081234567890",
        email: "wali1@example.com",
        password_hash: await hashPassword(password),
        is_active: true,
      })
      .where(eq(schema.users.id, user.id));
  }

  const existingRole = await db
    .select()
    .from(schema.userRoles)
    .where(and(eq(schema.userRoles.user_id, user.id), eq(schema.userRoles.role, "parent")))
    .get();
  if (!existingRole) {
    await db.insert(schema.userRoles).values({ user_id: user.id, role: "parent" });
  }

  // 2. Upsert record parents
  let parent = await db
    .select()
    .from(schema.parents)
    .where(eq(schema.parents.user_id, user.id))
    .get();
  if (!parent) {
    const inserted = await db
      .insert(schema.parents)
      .values({
        user_id: user.id,
        username,
        full_name: "Bpk. Ahmad Fauzi",
        phone: "081234567890",
        email: "wali1@example.com",
        address: "Jl. Pesantren Ar-Rahman No. 12",
      })
      .returning();
    parent = inserted[0]!;
  }

  // 3. Upsert 2 siswa dummy
  async function ensureStudent(data: {
    nis: string;
    full_name: string;
    gender: string;
    class_name: string;
    grade_level: number;
  }) {
    let st = await db
      .select()
      .from(schema.students)
      .where(eq(schema.students.nis, data.nis))
      .get();
    if (!st) {
      const inserted = await db
        .insert(schema.students)
        .values({
          ...data,
          cohort: "2026",
          status: "active",
          guardian_phone: "081234567890",
        })
        .returning();
      st = inserted[0]!;
    }
    const link = await db
      .select()
      .from(schema.parentStudents)
      .where(
        and(
          eq(schema.parentStudents.parent_id, parent!.id),
          eq(schema.parentStudents.student_id, st.id),
        ),
      )
      .get();
    if (!link) {
      await db.insert(schema.parentStudents).values({
        parent_id: parent!.id,
        student_id: st.id,
        relation: "Ayah",
      });
    }
    return st;
  }

  const s1 = await ensureStudent({
    nis: "2026001",
    full_name: "Muhammad Rizki Fauzi",
    gender: "L",
    class_name: "7A",
    grade_level: 7,
  });

  const s2 = await ensureStudent({
    nis: "2026002",
    full_name: "Aisyah Putri Fauzi",
    gender: "P",
    class_name: "9B",
    grade_level: 9,
  });

  // 4. Event dummy bersama
  const eventName = "Rihlah & Haflah Akhirussanah 2026";
  let ev = await db.select().from(schema.events).where(eq(schema.events.name, eventName)).get();
  if (!ev) {
    const inserted = await db
      .insert(schema.events)
      .values({
        name: eventName,
        description: "Kegiatan akhir tahun santri dan wisuda tahfidz",
        total_amount: 300000,
        deadline: "2027-01-31",
        allow_installment: true,
        min_installment: 50000,
      })
      .returning();
    ev = inserted[0]!;
  }

  // Admin actor untuk dummy payment yang sudah lunas
  const adminUser = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.username, "admin"))
    .get();

  // Helper tagihan SPP
  async function ensureSpp(
    studentId: string,
    year: number,
    month: number,
    monthLabel: string,
    amount: number,
    paid: boolean,
    method: "cash" | "payment_gateway" = "cash",
  ) {
    const existing = await db
      .select()
      .from(schema.invoices)
      .where(
        and(
          eq(schema.invoices.student_id, studentId),
          eq(schema.invoices.type, "spp"),
          eq(schema.invoices.period_year, year),
          eq(schema.invoices.period_month, month),
        ),
      )
      .get();
    if (existing) return existing;

    const inserted = await db
      .insert(schema.invoices)
      .values({
        student_id: studentId,
        type: "spp",
        title: `SPP ${monthLabel} ${year}`,
        period_month: month,
        period_year: year,
        amount,
        paid_amount: paid ? amount : 0,
        status: paid ? "paid" : "unpaid",
        allow_installment: false,
      })
      .returning();
    const inv = inserted[0]!;

    if (paid) {
      await db.insert(schema.payments).values({
        invoice_id: inv.id,
        student_id: studentId,
        amount,
        infaq_amount: method === "payment_gateway" ? 15000 : 0,
        method,
        status: "confirmed",
        note:
          method === "cash"
            ? "Dibayar langsung di kasir TU"
            : "Pembayaran otomatis via Payment Gateway",
        receipt_number: `KWT-DUMMY-${year}${String(month).padStart(2, "0")}-${studentId.slice(0, 4).toUpperCase()}`,
        paid_by: method === "cash" ? (adminUser?.id ?? user!.id) : user!.id,
        confirmed_by: adminUser?.id ?? null,
        confirmed_at: new Date(),
      });
    }
    return inv;
  }

  // SPP Anak 1 (Kelas 7 - 350rb)
  await ensureSpp(s1.id, 2026, 10, "Oktober", 350000, true, "cash");
  await ensureSpp(s1.id, 2026, 11, "November", 350000, false);
  await ensureSpp(s1.id, 2026, 12, "Desember", 350000, false);

  // SPP Anak 2 (Kelas 9 - 450rb)
  await ensureSpp(s2.id, 2026, 11, "November", 450000, true, "payment_gateway");
  await ensureSpp(s2.id, 2026, 12, "Desember", 450000, false);

  // Non-SPP Anak 1 (cicilan sebagian sudah dibayar transfer)
  const nonSpp1Title = "Buku Paket & Seragam Semester";
  const existingNonSpp1 = await db
    .select()
    .from(schema.invoices)
    .where(
      and(eq(schema.invoices.student_id, s1.id), eq(schema.invoices.title, nonSpp1Title)),
    )
    .get();
  if (!existingNonSpp1) {
    const [inv] = await db
      .insert(schema.invoices)
      .values({
        student_id: s1.id,
        type: "non_spp",
        title: nonSpp1Title,
        description: "Seragam olahraga, batik pesantren, dan kitab tahfidz",
        amount: 250000,
        paid_amount: 100000,
        status: "partial",
        allow_installment: true,
        min_installment: 50000,
      })
      .returning();
    await db.insert(schema.payments).values({
      invoice_id: inv!.id,
      student_id: s1.id,
      amount: 100000,
      infaq_amount: 0,
      method: "transfer",
      status: "confirmed",
      note: "Cicilan tahap 1",
      receipt_number: `KWT-DUMMY-NS1-${s1.id.slice(0, 4).toUpperCase()}`,
      paid_by: adminUser?.id ?? user.id,
      confirmed_by: adminUser?.id ?? null,
      confirmed_at: new Date(),
    });
  }

  // Non-SPP Anak 2 (wajib lunas sekaligus)
  const nonSpp2Title = "Modul Ujian Akhir Kelas 9";
  const existingNonSpp2 = await db
    .select()
    .from(schema.invoices)
    .where(
      and(eq(schema.invoices.student_id, s2.id), eq(schema.invoices.title, nonSpp2Title)),
    )
    .get();
  if (!existingNonSpp2) {
    await db.insert(schema.invoices).values({
      student_id: s2.id,
      type: "non_spp",
      title: nonSpp2Title,
      description: "Modul try out & persiapan ujian akhir",
      amount: 175000,
      paid_amount: 0,
      status: "unpaid",
      allow_installment: false,
    });
  }

  // Event untuk Anak 1 & Anak 2
  for (const st of [s1, s2]) {
    const existingEvInv = await db
      .select()
      .from(schema.invoices)
      .where(and(eq(schema.invoices.student_id, st.id), eq(schema.invoices.event_id, ev.id)))
      .get();
    if (!existingEvInv) {
      await db.insert(schema.invoices).values({
        student_id: st.id,
        type: "event",
        title: eventName,
        description: ev.description,
        event_id: ev.id,
        amount: 300000,
        paid_amount: 0,
        status: "unpaid",
        due_date: ev.deadline,
        allow_installment: true,
        min_installment: 50000,
      });
    }
  }

  console.log("✅ Dummy berhasil dibuat:");
  console.log("   Akun Orang Tua : username = wali1 | password = Wali123!.");
  console.log("   Santri 1       :", s1.full_name, `(NIS ${s1.nis}, ${s1.class_name})`);
  console.log("   Santri 2       :", s2.full_name, `(NIS ${s2.nis}, ${s2.class_name})`);
}

await run();
if (client?.close) client.close();
