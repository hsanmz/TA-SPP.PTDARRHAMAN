import { getServerEnv } from "@/lib/storage";
import { normalizePhone, waLink } from "@/lib/validation";

export type DeliveryChannel = "whatsapp" | "email";

export interface DeliveryResult {
  sent: boolean;
  channel: DeliveryChannel | null;
  reason?: string;
  /** Tautan kirim manual; hanya diisi jika pengiriman otomatis gagal. */
  waLink?: string;
}

export interface CredentialPayload {
  fullName: string;
  username: string;
  password: string;
  phone?: string | null;
  email?: string | null;
  roleLabel: string;
}

const PASSWORD_ALPHABET = {
  upper: "ABCDEFGHJKLMNPQRSTUVWXYZ",
  lower: "abcdefghijkmnopqrstuvwxyz",
  digit: "23456789",
  symbol: "!@#$%&*?",
};

function pick(source: string): string {
  const values = new Uint32Array(1);
  crypto.getRandomValues(values);
  return source[values[0]! % source.length]!;
}

/** Kata sandi sementara yang dibuat sistem, tidak pernah diinput manual. */
export function generateTempPassword(length = 12): string {
  const all =
    PASSWORD_ALPHABET.upper +
    PASSWORD_ALPHABET.lower +
    PASSWORD_ALPHABET.digit +
    PASSWORD_ALPHABET.symbol;
  const chars = [
    pick(PASSWORD_ALPHABET.upper),
    pick(PASSWORD_ALPHABET.lower),
    pick(PASSWORD_ALPHABET.digit),
    pick(PASSWORD_ALPHABET.symbol),
  ];
  while (chars.length < Math.max(12, length)) chars.push(pick(all));

  // Fisher–Yates dengan sumber acak kriptografis.
  for (let i = chars.length - 1; i > 0; i--) {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    const j = values[0]! % (i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join("");
}

function getEnv(name: string): string | undefined {
  const env = getServerEnv();
  const fromEnv = env?.[name];
  if (typeof fromEnv === "string" && fromEnv.trim()) return fromEnv.trim();
  const fromProcess = process.env[name];
  return fromProcess?.trim() || undefined;
}

function appUrl(): string {
  return (getEnv("APP_URL") ?? "https://payptd.hugoedmoundo.workers.dev").replace(/\/+$/, "");
}

export function credentialMessage(payload: CredentialPayload): string {
  return [
    `Assalamu'alaikum Bapak/Ibu ${payload.fullName}.`,
    "",
    `Akun ${payload.roleLabel} PayPTD Anda sudah dibuat.`,
    `Username: ${payload.username}`,
    `Kata sandi sementara: ${payload.password}`,
    "",
    `Masuk melalui ${appUrl()}/auth lalu segera ganti kata sandi di menu Profil.`,
    "Jangan bagikan kata sandi ini kepada siapa pun.",
  ].join("\n");
}

async function sendWhatsApp(phone: string, message: string): Promise<DeliveryResult> {
  const target = normalizePhone(phone);
  const provider = getEnv("WHATSAPP_PROVIDER")?.toLowerCase();
  const fonnteToken = getEnv("FONNTE_TOKEN");
  const cloudToken = getEnv("WHATSAPP_TOKEN");
  const cloudPhoneId = getEnv("WHATSAPP_PHONE_NUMBER_ID");

  try {
    if (provider === "simulation") {
      console.info(`[whatsapp:simulation] target=${target}\n${message}`);
      return {
        sent: false,
        channel: null,
        reason: "Mode simulasi WhatsApp aktif. Gunakan tautan WhatsApp manual di bawah.",
      };
    }

    if (fonnteToken && provider !== "cloud") {
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: { Authorization: fonnteToken },
        body: new URLSearchParams({ target, message }),
      });
      const body = (await res.json().catch(() => null)) as {
        status?: boolean;
        reason?: string;
      } | null;
      if (!res.ok || body?.status === false) {
        throw new Error(body?.reason || `Fonnte HTTP ${res.status}`);
      }
      return { sent: true, channel: "whatsapp" };
    }

    if (cloudToken && cloudPhoneId) {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(cloudPhoneId)}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${cloudToken}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: target,
            type: "text",
            text: { preview_url: false, body: message },
          }),
        },
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(body?.error?.message || `WhatsApp Cloud HTTP ${res.status}`);
      }
      return { sent: true, channel: "whatsapp" };
    }

    return { sent: false, channel: null, reason: "Provider WhatsApp belum dikonfigurasi." };
  } catch (error) {
    return {
      sent: false,
      channel: null,
      reason: error instanceof Error ? error.message : "Gagal mengirim WhatsApp.",
    };
  }
}

async function sendEmail(email: string, subject: string, message: string): Promise<DeliveryResult> {
  const apiKey = getEnv("RESEND_API_KEY");
  const from = getEnv("MAIL_FROM");
  if (!apiKey || !from) {
    return { sent: false, channel: null, reason: "Provider email belum dikonfigurasi." };
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject,
        text: message,
      }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { message?: string } | null;
      throw new Error(body?.message || `Resend HTTP ${res.status}`);
    }
    return { sent: true, channel: "email" };
  } catch (error) {
    return {
      sent: false,
      channel: null,
      reason: error instanceof Error ? error.message : "Gagal mengirim email.",
    };
  }
}

/**
 * Kirim kredensial lewat WhatsApp terlebih dahulu, lalu email sebagai cadangan.
 * Jika tidak ada provider yang terkonfigurasi, hasil berisi tautan wa.me agar
 * admin tetap bisa mengirimkannya secara manual tanpa mengetik ulang.
 */
export async function deliverCredentials(payload: CredentialPayload): Promise<DeliveryResult> {
  const message = credentialMessage(payload);
  const reasons: string[] = [];

  if (payload.phone) {
    const result = await sendWhatsApp(payload.phone, message);
    if (result.sent) return result;
    if (result.reason) reasons.push(result.reason);
  }

  if (payload.email) {
    const result = await sendEmail(payload.email, `Akun PayPTD - ${payload.username}`, message);
    if (result.sent) return result;
    if (result.reason) reasons.push(result.reason);
  }

  if (!payload.phone && !payload.email) {
    reasons.push("Nomor WhatsApp/HP dan email belum diisi.");
  }

  return {
    sent: false,
    channel: null,
    reason: reasons.join(" "),
    waLink: payload.phone ? waLink(payload.phone, message) : undefined,
  };
}
