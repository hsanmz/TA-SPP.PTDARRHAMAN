import { createFileRoute, redirect } from "@tanstack/react-router";
import { PayptdLanding } from "@/components/landing/payptd-landing";
import { isMobileAppContext, isMobileBrowser } from "@/lib/mobile-app";
import { getToken } from "@/lib/session";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "PayPTD — Aplikasi Pembayaran SPP & Tagihan Santri Ar-Rahman" },
      {
        name: "description",
        content:
          "Aplikasi resmi Pesantren Tahfidz Qur'an dan Digital Ar-Rahman untuk memantau tagihan SPP, kegiatan santri, pembayaran transfer & QRIS, serta e-kuitansi ber-QR code.",
      },
      {
        property: "og:title",
        content: "PayPTD — Aplikasi Pembayaran SPP & Tagihan Santri Ar-Rahman",
      },
      {
        property: "og:description",
        content:
          "Pantau tagihan SPP bulanan, kegiatan pesantren, pembayaran transfer atau QRIS, dan e-kuitansi resmi ber-QR code dalam satu aplikasi.",
      },
      { property: "og:type", content: "website" },
      { property: "og:image", content: "/icon-512.png" },
    ],
  }),
  beforeLoad: () => {
    // 1. Di dalam aplikasi mobile (APK / standalone / ?app=1): langsung ke beranda/login.
    // 2. Di browser desktop: tidak perlu landing page download mobile, langsung ke beranda/login.
    // Landing page hanya tampil di browser web mobile agar pengguna bisa mengunduh APK.
    if (isMobileAppContext() || !isMobileBrowser()) {
      const token = getToken();
      if (token) {
        throw redirect({ to: "/beranda" });
      }
      throw redirect({ to: "/auth" });
    }
  },
  component: PayptdLanding,
});
