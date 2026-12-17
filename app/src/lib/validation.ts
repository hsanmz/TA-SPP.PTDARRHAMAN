/**
 * Aturan validasi input yang dipakai bersama oleh form (client) dan server function.
 * Semua batas di sini adalah sumber kebenaran tunggal agar UI dan API tidak berbeda.
 */

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 30;

/**
 * Username normal: 3–30 karakter, huruf kecil/angka/titik/underscore,
 * diawali dan diakhiri huruf/angka, serta tanpa titik/underscore berurutan.
 * Contoh valid: `ahmad.fauzi`, `wali_santri01`.
 */
export const USERNAME_RE = /^(?!.*[._]{2})[a-z0-9][a-z0-9._]{1,28}[a-z0-9]$/;

export const USERNAME_HINT =
  "3–30 karakter. Huruf kecil, angka, titik, atau underscore. Diawali dan diakhiri huruf/angka, tanpa titik/underscore berurutan.";

export function normalizeUsername(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, "")
    .replace(/[._]{2,}/g, ".")
    .replace(/^[._]+|[._]+$/g, "")
    .slice(0, USERNAME_MAX);
}

export function isValidUsername(value: string): boolean {
  return USERNAME_RE.test(value);
}

export const PHONE_MAX_INPUT = 16;

/** Hanya izinkan digit dan satu tanda + di awal. */
export function onlyPhoneChars(value: string): string {
  const cleaned = value.replace(/[^\d+]/g, "");
  const hasPlus = cleaned.startsWith("+");
  return `${hasPlus ? "+" : ""}${cleaned.replace(/\+/g, "")}`.slice(0, PHONE_MAX_INPUT);
}

/** Normalisasi nomor Indonesia ke format 62xxxxxxxxxx. */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.startsWith("62")) return digits;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("8")) return `62${digits}`;
  return digits;
}

/** Nomor HP/WhatsApp Indonesia yang valid: 10–15 digit, diawali 62 8. */
export function isValidPhone(value: string): boolean {
  return /^628[1-9][0-9]{6,11}$/.test(normalizePhone(value));
}

export function formatPhone(value: string): string {
  const normalized = normalizePhone(value);
  if (!normalized) return "";
  return `+${normalized}`;
}

export function waPhone(value: string): string {
  return normalizePhone(value);
}

export function waLink(phone: string, message: string): string {
  return `https://wa.me/${waPhone(phone)}?text=${encodeURIComponent(message)}`;
}

export const MAX_AMOUNT = 999_999_999;
export const MAX_NAME = 100;
export const MAX_ADDRESS = 255;
export const MAX_EMAIL = 120;
export const MAX_NOTE = 500;
export const MAX_TITLE = 200;

/** Ambil digit saja dengan batas panjang (untuk nominal). */
export function onlyDigits(value: string, maxLength = 12): string {
  return value.replace(/\D/g, "").slice(0, maxLength);
}

export function clampAmount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(MAX_AMOUNT, Math.trunc(value)));
}
