import { getServerEnv } from "@/lib/storage";

function readEnv(name: string): string | undefined {
  const env = getServerEnv();
  const fromRuntime = env?.[name];
  if (typeof fromRuntime === "string" && fromRuntime.trim()) {
    return fromRuntime.trim();
  }
  const fromProcess = process.env[name];
  return fromProcess?.trim() || undefined;
}

export function getXenditSecretKey(): string | undefined {
  return readEnv("XENDIT_SECRET_KEY");
}

export function getXenditWebhookToken(): string | undefined {
  return readEnv("XENDIT_WEBHOOK_TOKEN");
}

export function getAppPublicUrl(fallbackOrigin?: string): string {
  if (fallbackOrigin) {
    try {
      const parsed = new URL(fallbackOrigin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin.replace(/\/+$/, "");
      }
    } catch {
      // Abaikan origin non-HTTP (misal capacitor://) dan pakai APP_URL
    }
  }
  const configured = readEnv("APP_URL");
  if (configured) return configured.replace(/\/+$/, "");
  return "https://payptd.hugoedmoundo.workers.dev";
}

export interface XenditInvoiceItem {
  name: string;
  quantity: number;
  price: number;
  category?: string;
}

export interface CreateXenditInvoiceParams {
  externalId: string;
  amount: number;
  description: string;
  customerName: string;
  customerPhone?: string | null;
  payerEmail?: string | null;
  items: XenditInvoiceItem[];
  successRedirectUrl: string;
  failureRedirectUrl: string;
}

export interface XenditInvoiceResponse {
  id: string;
  external_id: string;
  invoice_url: string;
  status: string;
  expiry_date?: string;
  payment_method?: string;
  payment_channel?: string;
}

/**
 * Membuat invoice pembayaran pada Xendit REST API v2 (`/v2/invoices`).
 * Digunakan khusus oleh portal orang tua saat `XENDIT_SECRET_KEY` terkonfigurasi.
 */
export async function createXenditInvoice(
  params: CreateXenditInvoiceParams,
): Promise<XenditInvoiceResponse> {
  const secretKey = getXenditSecretKey();
  if (!secretKey) {
    throw new Error("XENDIT_SECRET_KEY belum dikonfigurasi.");
  }

  const credentials = btoa(`${secretKey}:`);
  const payload = {
    external_id: params.externalId,
    amount: params.amount,
    currency: "IDR",
    invoice_duration: 86400,
    description: params.description,
    payer_email: params.payerEmail || undefined,
    customer: {
      given_names: params.customerName,
      mobile_number: params.customerPhone || undefined,
      email: params.payerEmail || undefined,
    },
    items: params.items,
    success_redirect_url: params.successRedirectUrl,
    failure_redirect_url: params.failureRedirectUrl,
  };

  const res = await fetch("https://api.xendit.co/v2/invoices", {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const body = (await res.json().catch(() => null)) as
    (XenditInvoiceResponse & { message?: string; error_code?: string }) | null;

  if (!res.ok || !body?.invoice_url) {
    throw new Error(body?.message || `Gagal membuat invoice Xendit (HTTP ${res.status}).`);
  }

  return body;
}

/**
 * Mengambil status invoice Xendit terbaru berdasarkan `external_id`.
 * Berguna untuk sinkronisasi otomatis saat pengguna kembali dari halaman Xendit
 * maupun pada environment lokal yang tidak menerima webhook publik.
 */
export async function getXenditInvoiceByExternalId(
  externalId: string,
): Promise<XenditInvoiceResponse | null> {
  const secretKey = getXenditSecretKey();
  if (!secretKey) return null;

  const credentials = btoa(`${secretKey}:`);
  const res = await fetch(
    `https://api.xendit.co/v2/invoices?external_id=${encodeURIComponent(externalId)}`,
    {
      method: "GET",
      headers: {
        Authorization: `Basic ${credentials}`,
      },
    },
  );

  if (!res.ok) return null;
  const rows = (await res.json().catch(() => null)) as XenditInvoiceResponse[] | null;
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return rows[0] ?? null;
}
