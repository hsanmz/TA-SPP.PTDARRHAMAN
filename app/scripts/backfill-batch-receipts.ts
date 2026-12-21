import { createClient } from "@libsql/client";
import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

type PaymentCandidate = {
  id: string;
  student_id: string;
  student_name?: string | null;
  invoice_id: string | null;
  amount: number;
  infaq_amount: number;
  method: string;
  note: string | null;
  proof_url: string | null;
  paid_by: string | null;
  confirmed_by: string | null;
  receipt_number: string | null;
  batch_receipt_number: string | null;
  created_at: number;
};

const WINDOW_MS = 5000;

function formatDateYmd(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}${m}${day}`;
}

function randomSuffix(length = 6): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < length; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export function groupBatchPayments(rows: PaymentCandidate[]): PaymentCandidate[][] {
  const sorted = [...rows].sort((a, b) => {
    if (a.student_id !== b.student_id) return a.student_id.localeCompare(b.student_id);
    return a.created_at - b.created_at;
  });

  const groups: PaymentCandidate[][] = [];
  let current: PaymentCandidate[] = [];

  for (const row of sorted) {
    if (row.batch_receipt_number) continue;
    const prev = current[current.length - 1];
    const sameBatch =
      prev &&
      prev.student_id === row.student_id &&
      prev.method === row.method &&
      (prev.paid_by ?? "") === (row.paid_by ?? "") &&
      (prev.confirmed_by ?? "") === (row.confirmed_by ?? "") &&
      (prev.note ?? "") === (row.note ?? "") &&
      (prev.proof_url ?? "") === (row.proof_url ?? "") &&
      Math.abs(row.created_at - prev.created_at) <= WINDOW_MS;

    if (sameBatch) {
      current.push(row);
    } else {
      if (current.length > 1) groups.push(current);
      current = [row];
    }
  }
  if (current.length > 1) groups.push(current);
  return groups;
}

function buildSqlForGroups(groups: PaymentCandidate[][]): string {
  const lines: string[] = [];
  for (const group of groups) {
    const first = group[0]!;
    const batchNo = `KWT-${formatDateYmd(first.created_at)}-${randomSuffix(6)}`;
    const ids = group.map((g) => `'${g.id.replace(/'/g, "''")}'`).join(", ");
    lines.push(
      `-- ${first.student_name ?? first.student_id} (${group.length} item, total Rp ${group
        .reduce((s, r) => s + r.amount + r.infaq_amount, 0)
        .toLocaleString("id-ID")})`,
    );
    lines.push(
      `UPDATE payments SET batch_receipt_number = '${batchNo}' WHERE id IN (${ids}) AND batch_receipt_number IS NULL;`,
    );
  }
  return lines.join("\n");
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const jsonArgIdx = args.indexOf("--from-json");
  const sqlOutIdx = args.indexOf("--sql-out");

  let rows: PaymentCandidate[] = [];

  if (jsonArgIdx !== -1 && args[jsonArgIdx + 1]) {
    const raw = JSON.parse(readFileSync(resolve(args[jsonArgIdx + 1]!), "utf8"));
    // Support wrangler d1 execute --json output format ([{ results: [...] }]) or plain array
    rows = Array.isArray(raw) && raw[0]?.results ? raw[0].results : raw;
  } else {
    const url = process.env.DATABASE_URL ?? "file:./data/ta-spp.db";
    const client = createClient({ url });
    const res = await client.execute(`
      SELECT p.id, p.student_id, s.full_name as student_name, p.invoice_id,
             p.amount, p.infaq_amount, p.method, p.note, p.proof_url,
             p.paid_by, p.confirmed_by, p.receipt_number, p.batch_receipt_number,
             p.created_at
      FROM payments p
      LEFT JOIN students s ON s.id = p.student_id
      WHERE p.status = 'confirmed' AND p.deleted_at IS NULL AND p.batch_receipt_number IS NULL
      ORDER BY p.student_id, p.created_at
    `);
    rows = res.rows as unknown as PaymentCandidate[];
    client.close();
  }

  const groups = groupBatchPayments(rows);
  console.log(
    `Found ${groups.length} batch transaction group(s) from ${rows.length} candidate payment(s).`,
  );

  for (const g of groups) {
    const total = g.reduce((s, r) => s + r.amount + r.infaq_amount, 0);
    console.log(
      ` - ${g[0]?.student_name ?? g[0]?.student_id}: ${g.length} item, total Rp ${total.toLocaleString("id-ID")} (${new Date(g[0]!.created_at).toISOString()})`,
    );
  }

  const sql = buildSqlForGroups(groups);
  if (sqlOutIdx !== -1 && args[sqlOutIdx + 1]) {
    const outPath = resolve(args[sqlOutIdx + 1]!);
    writeFileSync(outPath, sql, "utf8");
    console.log(`Wrote backfill SQL to ${outPath}`);
  }

  if (apply && jsonArgIdx === -1 && groups.length > 0) {
    const url = process.env.DATABASE_URL ?? "file:./data/ta-spp.db";
    const client = createClient({ url });
    for (const stmt of sql.split("\n").filter((l) => l.startsWith("UPDATE "))) {
      await client.execute(stmt);
    }
    client.close();
    console.log("Applied backfill to local SQLite database.");
  }
}

if (import.meta.main) {
  await main();
}
