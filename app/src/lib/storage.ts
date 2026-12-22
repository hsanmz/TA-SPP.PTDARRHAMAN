let globalEnv: Record<string, unknown> | undefined;

export function setServerEnv(env: unknown) {
  if (env && typeof env === "object") {
    globalEnv = env as Record<string, unknown>;
    const envRecord = env as Record<string, unknown>;
    if (envRecord["DB"]) {
      (globalThis as unknown as Record<string, unknown>)["DB"] = envRecord["DB"];
    }
    if (envRecord["DB_STORAGE"]) {
      (globalThis as unknown as Record<string, unknown>)["DB_STORAGE"] = envRecord["DB_STORAGE"];
    }
  }
}

export function getServerEnv(): Record<string, unknown> | undefined {
  const g = globalThis as unknown as Record<string, unknown>;
  const envObj = g["__env__"] as Record<string, unknown> | undefined;
  return globalEnv ?? envObj;
}

export interface D1DatabaseLike {
  prepare: (query: string) => {
    bind: (...args: unknown[]) => {
      run: () => Promise<unknown>;
      first: <T>() => Promise<T | null>;
      all: <T>() => Promise<{ results: T[] }>;
    };
  };
}

export function getD1Database(): D1DatabaseLike | null {
  const env = getServerEnv();
  const d1 = (env?.["DB"] ?? (globalThis as unknown as Record<string, unknown>)["DB"]) as
    D1DatabaseLike | undefined;
  if (d1 && typeof d1.prepare === "function") {
    return d1;
  }
  return null;
}

export function getD1Storage(): D1DatabaseLike | null {
  const env = getServerEnv();
  const d1 = (env?.["DB_STORAGE"] ??
    (globalThis as unknown as Record<string, unknown>)["DB_STORAGE"]) as D1DatabaseLike | undefined;
  if (d1 && typeof d1.prepare === "function") {
    return d1;
  }
  return null;
}

function getEnvVar(name: string): string | undefined {
  const env = getServerEnv();
  const fromEnv = env?.[name];
  if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
  const fromProcess = process.env[name];
  return fromProcess?.trim() || undefined;
}

async function sha1Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function uploadToCloudinary(dataUrl: string): Promise<string | null> {
  const rawUrl = getEnvVar("CLOUDINARY_URL");
  if (!rawUrl) return null;

  const match = rawUrl.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
  if (!match) {
    console.error("[storage] format CLOUDINARY_URL tidak valid.");
    return null;
  }

  const [, apiKey, apiSecret, cloudName] = match;
  if (!apiKey || !apiSecret || !cloudName) return null;

  try {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const folder = "payptd/proofs";
    const signature = await sha1Hex(`folder=${folder}&timestamp=${timestamp}${apiSecret}`);

    const form = new FormData();
    form.append("file", dataUrl);
    form.append("api_key", apiKey);
    form.append("timestamp", timestamp);
    form.append("folder", folder);
    form.append("signature", signature);

    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: "POST", body: form },
    );
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.error("[storage] gagal upload ke Cloudinary:", res.status, errText);
      return null;
    }
    const body = (await res.json()) as { secure_url?: string };
    return body.secure_url || null;
  } catch (err) {
    console.error("[storage] error upload Cloudinary:", err);
    return null;
  }
}

/**
 * Menyimpan data bukti pembayaran ke Cloudinary (jika CLOUDINARY_URL tersedia),
 * atau ke Cloudflare D1 (jika binding DB_STORAGE tersedia).
 * Jika keduanya belum terhubung (misal saat run dev lokal), mengembalikan dataUrl langsung sebagai fallback.
 */
export async function persistProof(
  dataUrlOrUrl: string | null | undefined,
): Promise<string | null> {
  if (!dataUrlOrUrl) return null;
  // Jika sudah berupa URL biasa, tidak perlu diapa-apakan
  if (!dataUrlOrUrl.startsWith("data:image/")) {
    return dataUrlOrUrl;
  }

  const cloudinaryUrl = await uploadToCloudinary(dataUrlOrUrl);
  if (cloudinaryUrl) {
    return cloudinaryUrl;
  }

  const d1 = getD1Storage();
  if (!d1) {
    // Fallback lokal (saat tidak running di worker D1)
    return dataUrlOrUrl;
  }

  try {
    const id = crypto.randomUUID();
    const mimeMatch = dataUrlOrUrl.match(/^data:([^;]+);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/webp";

    await d1
      .prepare(
        "INSERT INTO payment_proofs (id, mime_type, image_data, created_at) VALUES (?, ?, ?, ?)",
      )
      .bind(id, mime, dataUrlOrUrl, Date.now())
      .run();

    return `/api/proofs/${id}`;
  } catch (err) {
    console.error("[storage] gagal menyimpan ke D1:", err);
    // Jika gagal insert ke D1, fallback simpan dataUrl agar pembayaran tidak gagal
    return dataUrlOrUrl;
  }
}

/**
 * Menghapus record bukti pembayaran di D1 (`payment_proofs`) bila `proofUrl`
 * menunjuk ke endpoint internal `/api/proofs/:id`.
 * Aman dipanggil pada lingkungan lokal / non-D1 (no-op).
 */
export async function deleteStoredProof(proofUrl: string | null | undefined): Promise<void> {
  if (!proofUrl || !proofUrl.startsWith("/api/proofs/")) return;
  const id = proofUrl.replace("/api/proofs/", "").split("/")[0]?.split("?")[0]?.trim();
  if (!id) return;

  const d1 = getD1Storage();
  if (!d1) return;

  try {
    await d1.prepare("DELETE FROM payment_proofs WHERE id = ?").bind(id).run();
  } catch (err) {
    console.error("[storage] gagal menghapus bukti pembayaran dari D1:", err);
  }
}
