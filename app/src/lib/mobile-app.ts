const MOBILE_MODE_KEY = "payptd.mobile_app";

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

interface NavigatorWithStandalone extends Navigator {
  standalone?: boolean;
}

/**
 * Detects whether the application is running inside the mobile app wrapper
 * (Capacitor APK, standalone PWA/TWA, or launched with ?app=1).
 * When true, `/` skips the public landing page and routes directly to `/auth`.
 */
export function isMobileAppContext(): boolean {
  if (typeof window === "undefined") return false;

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("web") === "1") {
      localStorage.removeItem(MOBILE_MODE_KEY);
      return false;
    }
    if (params.get("app") === "1" || params.get("source") === "mobile") {
      localStorage.setItem(MOBILE_MODE_KEY, "1");
      return true;
    }
  } catch {
    // Ignore URL/storage errors in restricted environments
  }

  const win = window as CapacitorWindow;
  if (win.Capacitor?.isNativePlatform?.()) {
    return true;
  }

  if (typeof navigator !== "undefined" && navigator.userAgent.includes("PayPTD-Mobile")) {
    return true;
  }

  if (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as NavigatorWithStandalone).standalone === true
  ) {
    return true;
  }

  try {
    return localStorage.getItem(MOBILE_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Detects whether the current visitor is using a mobile web browser
 * (phone/tablet). Desktop browsers return false so `/` can skip the
 * mobile-download landing page and go straight to login.
 */
export function isMobileBrowser(): boolean {
  if (typeof window === "undefined") return false;

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("landing") === "1") return true;
  } catch {
    // Ignore URL errors
  }

  const ua = typeof navigator !== "undefined" ? navigator.userAgent : "";
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    return true;
  }

  return Boolean(window.matchMedia?.("(pointer: coarse)").matches && window.innerWidth < 1024);
}

