import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db, withTransaction } from "@/lib/db/client";
import { buildReceiptNumber, recalcInvoice } from "@/lib/api/money";
import { invoices, payments } from "../../../drizzle/schema";

/**
 * Mengonfirmasi seluruh baris pembayaran dalam satu transaksi Xendit (`externalId`)
 * secara atomik, menghasilkan nomor kuitansi per item serta `batch_receipt_number`
 * apabila mencakup lebih dari 1 tagihan, lalu menghitung ulang status tagihan.
 */
export async function confirmGatewayBatch(externalId: string, confirmedByUserId: string | null) {
  const pendingRows = await db
    .select()
    .from(payments)
    .where(
      and(
        eq(payments.batch_receipt_number, externalId),
        eq(payments.status, "pending"),
        isNull(payments.deleted_at),
      ),
    )
    .all();

  if (pendingRows.length === 0) {
    const already = await db
      .select({
        receipt_number: payments.receipt_number,
        batch_receipt_number: payments.batch_receipt_number,
      })
      .from(payments)
      .where(
        and(
          or(eq(payments.batch_receipt_number, externalId), eq(payments.note, externalId))!,
          eq(payments.status, "confirmed"),
          isNull(payments.deleted_at),
        ),
      )
      .get();
    if (already) {
      return {
        ok: true,
        alreadyConfirmed: true,
        receiptNumber: already.batch_receipt_number ?? already.receipt_number,
      };
    }
    throw new Error("Transaksi checkout tidak ditemukan atau sudah diproses.");
  }

  const invoiceIds = Array.from(
    new Set(pendingRows.map((p) => p.invoice_id).filter((id): id is string => Boolean(id))),
  );
  const [invoiceRows, confirmedRows] = await Promise.all([
    invoiceIds.length > 0
      ? db.select().from(invoices).where(inArray(invoices.id, invoiceIds)).all()
      : Promise.resolve([]),
    invoiceIds.length > 0
      ? db
          .select({
            invoice_id: payments.invoice_id,
            total: sql<number>`coalesce(sum(${payments.amount}), 0)`,
          })
          .from(payments)
          .where(
            and(
              inArray(payments.invoice_id, invoiceIds),
              eq(payments.status, "confirmed"),
              isNull(payments.deleted_at),
            ),
          )
          .groupBy(payments.invoice_id)
          .all()
      : Promise.resolve([]),
  ]);

  const invoiceMap = new Map(invoiceRows.map((inv) => [inv.id, inv]));
  const paidMap = new Map(confirmedRows.map((r) => [r.invoice_id, r.total]));
  const plannedDelta = new Map<string, number>();

  for (const row of pendingRows) {
    if (!row.invoice_id) continue;
    const inv = invoiceMap.get(row.invoice_id);
    if (!inv || inv.deleted_at || inv.status === "cancelled") {
      throw new Error("Salah satu tagihan pada checkout sudah dibatalkan/tidak valid.");
    }
    const alreadyPaid = (paidMap.get(inv.id) ?? 0) + (plannedDelta.get(inv.id) ?? 0);
    const remaining = inv.amount - alreadyPaid;
    if (row.amount > remaining) {
      throw new Error(`Nominal pembayaran ${inv.title} melebihi sisa tagihan saat ini.`);
    }
    plannedDelta.set(inv.id, (plannedDelta.get(inv.id) ?? 0) + row.amount);
  }

  const finalBatchReceipt = pendingRows.length > 1 ? buildReceiptNumber() : null;
  const receipts: string[] = [];
  const confirmedAt = new Date();

  await withTransaction(async (tx) => {
    for (const row of pendingRows) {
      let receiptNumber = buildReceiptNumber();
      while (receiptNumber === finalBatchReceipt || receipts.includes(receiptNumber)) {
        receiptNumber = buildReceiptNumber();
      }
      receipts.push(receiptNumber);
      const updated = await tx
        .update(payments)
        .set({
          status: "confirmed",
          confirmed_at: confirmedAt,
          confirmed_by: confirmedByUserId,
          receipt_number: receiptNumber,
          batch_receipt_number: finalBatchReceipt,
        })
        .where(and(eq(payments.id, row.id), eq(payments.status, "pending")))
        .returning();

      if (updated.length === 0) {
        throw new Error("Status pembayaran berubah saat diproses.");
      }
      if (row.invoice_id) {
        await recalcInvoice(row.invoice_id, tx);
      }
    }
  });

  return {
    ok: true,
    alreadyConfirmed: false,
    receiptNumber: finalBatchReceipt ?? receipts[0] ?? null,
    receipts,
  };
}
