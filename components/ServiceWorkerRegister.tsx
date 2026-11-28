"use client";

import { useEffect } from "react";

// Registriert den Serwist-Service-Worker (nur im Production-Build).
// Ein früher registrierter Worker unter derselben URL /sw.js wird dadurch als Update ersetzt.
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    if (process.env.NODE_ENV !== "production") {
      // Dev: einen von einem lokalen Production-Test übrig gebliebenen Worker entfernen,
      // sonst liefert er auf localhost alte Seiten aus und `npm run dev` wirkt „kaputt"
      void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
      return;
    }
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((err) => console.error("[SW] Registrierung fehlgeschlagen:", err));
  }, []);
  return null;
}
