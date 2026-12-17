export type PaymentChannel = "cash" | "transfer" | "payment_gateway";
export type PaymentMethodInput = PaymentChannel | "offline" | "qris";

export const PAYMENT_CHANNELS: ReadonlyArray<{
  key: PaymentChannel;
  label: string;
  shortLabel: string;
  receiptLabel: string;
  badgeClass: string;
  color: string;
}> = [
  {
    key: "cash",
    label: "Tunai",
    shortLabel: "Tunai",
    receiptLabel: "Tunai",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
    color: "#1A6B47",
  },
  {
    key: "transfer",
    label: "Transfer",
    shortLabel: "Transfer",
    receiptLabel: "Transfer",
    badgeClass: "border-blue-200 bg-blue-50 text-blue-800",
    color: "#3B82F6",
  },
  {
    key: "payment_gateway",
    label: "Payment Gateway",
    shortLabel: "Payment Gateway",
    receiptLabel: "Payment Gateway",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
    color: "#D4A853",
  },
] as const;

export const MANUAL_PAYMENT_CHANNELS = PAYMENT_CHANNELS.filter(
  (c): c is (typeof PAYMENT_CHANNELS)[number] & { key: "cash" | "transfer" } =>
    c.key === "cash" || c.key === "transfer",
);

export function normalizePaymentChannel(method: string | null | undefined): PaymentChannel {
  if (method === "transfer") return "transfer";
  if (method === "payment_gateway" || method === "qris") return "payment_gateway";
  return "cash";
}

export function getPaymentChannelMeta(method: string | null | undefined) {
  const ch = normalizePaymentChannel(method);
  return PAYMENT_CHANNELS.find((c) => c.key === ch) ?? PAYMENT_CHANNELS[0]!;
}

export function paymentChannelLabel(method: string | null | undefined): string {
  return getPaymentChannelMeta(method).label;
}

export function paymentChannelShortLabel(method: string | null | undefined): string {
  return getPaymentChannelMeta(method).shortLabel;
}

export function paymentChannelReceiptLabel(method: string | null | undefined): string {
  return getPaymentChannelMeta(method).receiptLabel;
}

export function paymentChannelBadgeClass(method: string | null | undefined): string {
  return getPaymentChannelMeta(method).badgeClass;
}
