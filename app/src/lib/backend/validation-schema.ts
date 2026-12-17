import { z } from "zod";
import {
  MAX_AMOUNT,
  MAX_ADDRESS,
  MAX_EMAIL,
  MAX_NAME,
  MAX_NOTE,
  MAX_TITLE,
  USERNAME_HINT,
  USERNAME_MAX,
  USERNAME_MIN,
  USERNAME_RE,
  isValidPhone,
} from "@/lib/validation";

export const usernameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN, `Username minimal ${USERNAME_MIN} karakter.`)
  .max(USERNAME_MAX, `Username maksimal ${USERNAME_MAX} karakter.`)
  .regex(USERNAME_RE, `Format username tidak valid. ${USERNAME_HINT}`);

export const phoneSchema = z
  .string()
  .trim()
  .min(10, "Nomor WhatsApp/HP minimal 10 digit.")
  .max(16, "Nomor WhatsApp/HP maksimal 16 karakter.")
  .refine(isValidPhone, "Nomor WhatsApp/HP tidak valid. Contoh: 081234567890.");

const emptyStringToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const optionalPhoneSchema = z.preprocess(
  emptyStringToNull,
  phoneSchema.optional().nullable(),
);

export const emailSchema = z
  .string()
  .trim()
  .max(MAX_EMAIL, `Email maksimal ${MAX_EMAIL} karakter.`)
  .email("Format email tidak valid.");

export const optionalEmailSchema = z.preprocess(
  emptyStringToNull,
  emailSchema.optional().nullable(),
);

export const nameSchema = z
  .string()
  .trim()
  .min(1, "Nama wajib diisi.")
  .max(MAX_NAME, `Nama maksimal ${MAX_NAME} karakter.`);

export const optionalText = (max: number) =>
  z.string().trim().max(max, `Maksimal ${max} karakter.`).optional().nullable();

export const amountSchema = z
  .number()
  .int("Nominal harus bilangan bulat.")
  .positive("Nominal harus lebih dari 0.")
  .max(MAX_AMOUNT, "Nominal terlalu besar.");

export { MAX_ADDRESS, MAX_EMAIL, MAX_NAME, MAX_NOTE, MAX_TITLE };
