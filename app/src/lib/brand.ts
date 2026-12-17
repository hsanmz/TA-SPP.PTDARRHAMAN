/**
 * Aset branding statis aplikasi.
 *
 * Logo dan favicon adalah static asset, bukan data dinamis. Keduanya dibaca
 * langsung dari `app/public/` dan TIDAK diambil dari database, API, CMS, atau
 * dashboard administrator. Project ini tidak memiliki endpoint branding,
 * upload logo/favicon, maupun kolom logo/favicon di `school_settings`.
 *
 * Untuk mengganti identitas visual: timpa berkas di `app/public/` lalu
 * perbarui `DESIGN.md` bagian 2.4.
 */
export interface BrandAssets {
  /** Wordmark lebar 1280×490 untuk kartu login. */
  logoUrl: string;
  /** Mark persegi 512×512 untuk tile sidebar dan fallback ikon. */
  faviconUrl: string;
}

export const BRAND_ASSETS: BrandAssets = {
  logoUrl: "/logo.png",
  faviconUrl: "/brand-mark.png",
};
