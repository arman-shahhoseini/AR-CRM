import { useEffect, useState } from "react";
import { Download, RefreshCw, WifiOff, X } from "lucide-react";
import { Button } from "@/components/common";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const installListeners = new Set<(canInstall: boolean) => void>();
let deferredPrompt: BeforeInstallPromptEvent | null = null;

export function usePwaInstall() {
  const [canInstall, setCanInstall] = useState(Boolean(deferredPrompt));
  useEffect(() => {
    installListeners.add(setCanInstall);
    return () => { installListeners.delete(setCanInstall); };
  }, []);
  const promptInstall = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const res = await deferredPrompt.userChoice;
    if (res.outcome === "accepted") {
      deferredPrompt = null;
      installListeners.forEach((l) => l(false));
    }
    return res.outcome === "accepted";
  };
  return { canInstall, promptInstall };
}

export function PwaManager() {
  const [offline, setOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);
  const [waitingWorker, setWaitingWorker] = useState<ServiceWorker | null>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);

  useEffect(() => {
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPrompt = e as BeforeInstallPromptEvent;
      installListeners.forEach((l) => l(true));
      setShowInstallBanner(true);
    };
    const onInstalled = () => {
      deferredPrompt = null;
      installListeners.forEach((l) => l(false));
      setShowInstallBanner(false);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);

    // Honest offline mutation guard: never let an offline write look queued or synced.
    const origFetch = window.fetch.bind(window);
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (method !== "GET" && urlStr.includes("/api/") && !navigator.onLine) {
        return new Response(
          JSON.stringify({ error: { message: "اتصال اینترنت قطع است؛ تغییرات آفلاین در سرور ذخیره و همگام‌سازی نشدند. لطفاً پس از وصل شدن اینترنت دوباره اقدام کنید." } }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        );
      }
      return origFetch(input, init);
    };

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").then((reg) => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaitingWorker(reg.waiting);
        reg.addEventListener("updatefound", () => {
          const nw = reg.installing;
          if (!nw) return;
          nw.addEventListener("statechange", () => {
            if (nw.state === "installed" && navigator.serviceWorker.controller) {
              setWaitingWorker(nw);
            }
          });
        });
      }).catch(() => undefined);
    }

    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
      window.fetch = origFetch;
    };
  }, []);

  return (
    <>
      {offline && (
        <div role="status" className="fixed top-0 inset-x-0 z-[130] flex items-center justify-center gap-2 bg-[#1E1A14] px-4 py-2 text-xs font-bold text-[#FFE3D8]">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>آفلاین هستید — صفحه‌ها از شبکه خوانده می‌شوند و هیچ تغییری تا اتصال مجدد در سرور ذخیره نمی‌شود.</span>
        </div>
      )}
      {waitingWorker && (
        <div className="fixed bottom-20 right-4 z-[125] max-w-sm rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 shadow-xl sm:bottom-6 sm:right-6">
          <p className="text-sm font-bold text-[var(--text-primary)]">نسخه جدید پارامیس آماده است</p>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">برای استفاده از آخرین بهبودها، صفحه را به‌روزرسانی کنید.</p>
          <div className="mt-3 flex items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                waitingWorker.postMessage("SKIP_WAITING");
                setTimeout(() => window.location.reload(), 250);
              }}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              به‌روزرسانی اکنون
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setWaitingWorker(null)}>بعداً</Button>
          </div>
        </div>
      )}
      {showInstallBanner && deferredPrompt && (
        <div className="fixed bottom-20 left-4 z-[120] max-w-xs rounded-2xl border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 shadow-xl sm:bottom-6 sm:left-6">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-bold text-[var(--text-primary)]">نصب پارامیس روی دستگاه شما</p>
            <button type="button" onClick={() => setShowInstallBanner(false)} aria-label="بستن" className="touch-target -mt-2 -ml-2 flex items-center justify-center text-[var(--text-faint)]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">دسترسی سریع‌تر به فضای کاری مانند یک اپلیکیشن بومی.</p>
          <Button
            size="sm"
            className="mt-3"
            onClick={async () => {
              await deferredPrompt?.prompt();
              setShowInstallBanner(false);
            }}
          >
            <Download className="h-3.5 w-3.5" />
            نصب اپلیکیشن
          </Button>
        </div>
      )}
    </>
  );
}
