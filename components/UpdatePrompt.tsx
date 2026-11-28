"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Update-Banner. Erscheint, wenn
//  (a) ein neuer Service Worker installiert ist und wartet (kein automatisches skipWaiting), oder
//  (b) /version.json eine andere Build-Kennung meldet als die, mit der diese Seite gebaut wurde.
// Tippen → wartender Worker bekommt SKIP_WAITING → bei controllerchange wird neu geladen.

const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "";

function waitForWaitingWorker(reg: ServiceWorkerRegistration, timeoutMs: number): Promise<ServiceWorker | null> {
  return new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      if (reg.waiting) return resolve(reg.waiting);
      if (Date.now() - started >= timeoutMs) return resolve(null);
      setTimeout(tick, 250);
    };
    tick();
  });
}

export default function UpdatePrompt() {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const reloading = useRef(false);

  const reloadOnce = useCallback(() => {
    if (reloading.current) return;
    reloading.current = true;
    window.location.reload();
  }, []);

  // Neuer Worker hat übernommen (in diesem oder einem anderen Tab getippt) → neu laden,
  // sonst lädt ein alter Tab JS-Chunks nach, die es in der neuen Version nicht mehr gibt.
  // Nicht beim allerersten Installieren (vorher kein Controller → clientsClaim ist kein Update).
  useEffect(() => {
    if (!("serviceWorker" in navigator) || !navigator.serviceWorker.controller) return;
    navigator.serviceWorker.addEventListener("controllerchange", reloadOnce);
    return () => navigator.serviceWorker.removeEventListener("controllerchange", reloadOnce);
  }, [reloadOnce]);

  // (a) Wartender Service Worker
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    let cancelled = false;
    navigator.serviceWorker.ready
      .then((reg) => {
        if (cancelled) return;
        const offer = () => {
          if (reg.waiting && navigator.serviceWorker.controller) setShow(true);
        };
        offer();
        reg.addEventListener("updatefound", () => {
          const worker = reg.installing;
          worker?.addEventListener("statechange", () => {
            if (worker.state === "installed") offer();
          });
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // (b) Versionsabgleich beim Start und wenn die App wieder sichtbar wird
  useEffect(() => {
    if (!BUILD_ID) return;
    const check = async () => {
      try {
        const res = await fetch("/version.json", { cache: "no-store" });
        if (!res.ok) return;
        const { buildId } = (await res.json()) as { buildId?: string };
        if (buildId && buildId !== BUILD_ID) setShow(true);
      } catch {
        // offline → still ignorieren
      }
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        await reg?.update();
      } catch {
        // offline oder kein Worker
      }
    };
    void check();
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  const applyUpdate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
      let waiting = reg?.waiting ?? null;
      if (!waiting && reg) {
        // Nur Versions-Unterschied bekannt → neuen Worker holen und kurz auf ihn warten
        await reg.update().catch(() => {});
        waiting = await waitForWaitingWorker(reg, 10_000);
      }
      if (waiting && navigator.serviceWorker.controller) {
        navigator.serviceWorker.addEventListener("controllerchange", reloadOnce, { once: true });
        waiting.postMessage({ type: "SKIP_WAITING" });
        setTimeout(reloadOnce, 5_000); // Sicherheitsnetz, falls controllerchange ausbleibt
        return;
      }
    } catch {
      // fällt auf einfachen Reload zurück
    }
    reloadOnce();
  };

  if (!show) return null;

  return (
    <div className="fixed left-1/2 -translate-x-1/2 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 w-[calc(100%-2rem)] max-w-sm animate-slide-up">
      <button
        type="button"
        onClick={applyUpdate}
        disabled={busy}
        aria-live="polite"
        className="w-full min-h-12 rounded-xl bg-blue-600 px-5 py-3 text-left text-white shadow-2xl transition-colors hover:bg-blue-500 disabled:opacity-80"
      >
        <span className="font-semibold">{busy ? "Wird aktualisiert…" : "Neue Version verfügbar – neu laden"}</span>
      </button>
    </div>
  );
}
