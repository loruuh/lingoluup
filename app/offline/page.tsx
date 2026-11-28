import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offline - HablaPalabra",
  robots: { index: false, follow: false },
};

// Wird vom Service Worker ausgeliefert, wenn eine Seite offline nicht im Cache liegt.
// Bewusst ohne Header/Daten-Abhängigkeiten, damit sie immer rendert.
export default function OfflinePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-4 text-center bg-[var(--background)]">
      <div className="text-5xl" aria-hidden="true">
        📡
      </div>
      <div>
        <h1 className="text-2xl font-bold text-white">Du bist offline</h1>
        <p className="mt-2 max-w-sm text-sm text-gray-400">
          Diese Seite ist ohne Internet nicht verfügbar. Deine Module und dein Vokabelheft funktionieren aber
          weiterhin.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Link
          href="/modules"
          className="min-h-12 inline-flex items-center rounded-xl bg-primary px-5 font-semibold text-black"
        >
          Zu den Modulen
        </Link>
        <Link
          href="/vokabelheft"
          className="min-h-12 inline-flex items-center rounded-xl border border-primary/40 px-5 font-semibold text-primary"
        >
          Vokabelheft
        </Link>
      </div>
    </main>
  );
}
