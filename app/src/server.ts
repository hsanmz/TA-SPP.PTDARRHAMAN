import "./lib/error-capture";

import { and, eq, isNull } from "drizzle-orm";
import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { generateSppForPeriod } from "./lib/backend/spp";
import { getXenditWebhookToken } from "./lib/backend/xendit";
import { confirmGatewayBatch } from "./lib/backend/gateway";
import { db } from "./lib/db/client";
import { payments } from "../drizzle/schema";
import { setServerEnv, type D1DatabaseLike } from "./lib/storage";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  request?: Request,
): Promise<Response> {
  if (response.status < 500) return response;

  // Jangan ubah response jika ini adalah server function RPC TanStack Start atau API endpoint
  // agar client dapat memproses error JSON secara normal dan tidak memicu React Hydration mismatch (#418)
  if (request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/_server") || url.pathname.startsWith("/api/")) {
      return response;
    }
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(consumeLastCapturedError() ?? new Error(`h3 swallowed SSR error: ${body}`));
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as { unhandled?: unknown; message?: unknown };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

async function handleCronRequest(request: Request, env?: unknown): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/cron/generate-spp") return null;

  if (request.method !== "POST") {
    return Response.json({ ok: false, error: "Method Not Allowed. Use POST." }, { status: 405 });
  }

  // Verifikasi CRON_SECRET jika dikonfigurasi
  const g = globalThis as unknown as Record<string, unknown>;
  const envObj = g["__env__"] as Record<string, unknown> | undefined;
  const cfEnv = (env as Record<string, unknown> | undefined) ?? envObj;
  const envSecret = cfEnv ? cfEnv["CRON_SECRET"] : undefined;
  const cronSecret = (typeof envSecret === "string" && envSecret) || process.env["CRON_SECRET"];
  const authHeader = request.headers.get("authorization");
  const secretHeader = request.headers.get("x-cron-secret");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
  const providedSecret = bearerToken || secretHeader;

  if (cronSecret && providedSecret !== cronSecret) {
    return Response.json(
      { ok: false, error: "Unauthorized: Invalid CRON_SECRET" },
      { status: 401 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    year?: unknown;
    month?: unknown;
  } | null;
  const now = new Date();

  if (body?.year !== undefined) {
    const rawYear = Number(body.year);
    if (!Number.isInteger(rawYear) || rawYear < 2000 || rawYear > 2100) {
      return Response.json({ ok: false, error: "Tahun tidak valid (2000-2100)" }, { status: 400 });
    }
  }

  if (body?.month !== undefined) {
    const rawMonth = Number(body.month);
    if (!Number.isInteger(rawMonth) || rawMonth < 1 || rawMonth > 12) {
      return Response.json({ ok: false, error: "Bulan tidak valid (1-12)" }, { status: 400 });
    }
  }

  const year = body?.year !== undefined ? Number(body.year) : now.getFullYear();
  const month = body?.month !== undefined ? Number(body.month) : now.getMonth() + 1;

  const generated = await generateSppForPeriod(year, month);
  console.log(`[cron:generate-spp] ${generated} tagihan SPP dibuat untuk ${year}-${month}`);
  return Response.json({ ok: true, year, month, generated });
}

async function handleProofRequest(request: Request, env: unknown): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/proofs/")) return null;

  const id = url.pathname.replace("/api/proofs/", "").split("/")[0]?.trim();
  if (!id) return new Response("Bad Request: ID required", { status: 400 });

  const d1 = (env as Record<string, unknown> | undefined)?.["DB_STORAGE"] as
    D1DatabaseLike | undefined;
  if (!d1 || typeof d1.prepare !== "function") {
    return new Response("Storage D1 belum terkonfigurasi", { status: 503 });
  }

  try {
    const row = await d1
      .prepare("SELECT mime_type, image_data FROM payment_proofs WHERE id = ?")
      .bind(id)
      .first<{ mime_type: string; image_data: string }>();

    if (!row || !row.image_data) {
      return new Response("Gambar bukti bayar tidak ditemukan", { status: 404 });
    }

    const commaIdx = row.image_data.indexOf(",");
    const mime =
      (commaIdx > -1 && row.image_data.startsWith("data:")
        ? row.image_data.slice(5, commaIdx).split(";")[0]
        : row.mime_type) || "image/webp";

    const base64Str = commaIdx > -1 ? row.image_data.slice(commaIdx + 1) : row.image_data;
    const binary = atob(base64Str);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }

    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": mime,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("[proofs] gagal mengambil dari D1:", err);
    return new Response("Internal Server Error", { status: 500 });
  }
}

async function handleXenditWebhook(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname !== "/api/webhooks/xendit") return null;

  if (request.method !== "POST") {
    return Response.json({ ok: false, error: "Method Not Allowed. Use POST." }, { status: 405 });
  }

  const webhookToken = getXenditWebhookToken();
  if (!webhookToken) {
    return Response.json(
      { ok: false, error: "XENDIT_WEBHOOK_TOKEN belum dikonfigurasi." },
      { status: 503 },
    );
  }

  const callbackToken = request.headers.get("x-callback-token");
  if (!callbackToken || callbackToken !== webhookToken) {
    return Response.json({ ok: false, error: "Unauthorized callback token." }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as {
    external_id?: unknown;
    status?: unknown;
  } | null;

  const externalId = typeof body?.external_id === "string" ? body.external_id.trim() : "";
  const status = typeof body?.status === "string" ? body.status.toUpperCase() : "";

  if (!externalId) {
    return Response.json({ ok: false, error: "external_id wajib diisi." }, { status: 400 });
  }

  if (status === "PAID" || status === "SETTLED") {
    const result = await confirmGatewayBatch(externalId, null);
    return Response.json(result);
  }

  if (status === "EXPIRED") {
    await db
      .update(payments)
      .set({
        status: "rejected",
        rejected_at: new Date(),
        reject_reason: "Pembayaran Xendit kedaluwarsa",
      })
      .where(
        and(
          eq(payments.batch_receipt_number, externalId),
          eq(payments.status, "pending"),
          isNull(payments.deleted_at),
        ),
      );
    return Response.json({ ok: true, expired: true });
  }

  return Response.json({ ok: true, ignored: true, status });
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const resolvedEnv =
        env ??
        (request as unknown as { runtime?: { cloudflare?: { env?: unknown } } })?.runtime
          ?.cloudflare?.env ??
        (globalThis as unknown as { __env__?: unknown })?.__env__;
      setServerEnv(resolvedEnv);

      const proofResponse = await handleProofRequest(request, resolvedEnv);
      if (proofResponse) return proofResponse;

      const xenditResponse = await handleXenditWebhook(request);
      if (xenditResponse) return xenditResponse;

      const cronResponse = await handleCronRequest(request, resolvedEnv);
      if (cronResponse) return cronResponse;

      const handler = await getServerEntry();
      const response = await handler.fetch(request, resolvedEnv, ctx);
      return await normalizeCatastrophicSsrResponse(response, request);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
