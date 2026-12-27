"use client";

import { useEffect, useRef, useState } from "react";
import { resolveFavorite } from "@/lib/favorites";
import { removeFavorite } from "@/lib/local-storage";
import { RANDOM_VOCAB_COUNT, addRandomVocab, undoRandomVocab } from "@/lib/random-vocab";

const SMALL_BTN =
  "min-h-11 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

// Offene Ziehung merken, damit sie Tab-/Seitenwechsel und Neuladen übersteht (bis "Fertig")
const BATCH_KEY = "randomVocabBatch";

function loadBatch(): string[] {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(BATCH_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

const notifyChanged = () => window.dispatchEvent(new CustomEvent("favoritesChanged"));

// Button "20 zufällige Vokabeln" + Übersicht der gerade gezogenen Wörter zum Aussortieren
export default function RandomVocabPanel({ favorites }: { favorites: string[] }) {
  const [batch, setBatch] = useState<string[]>([]);
  const [revealed, setRevealed] = useState<Set<string>>(new Set()); // aufgedeckte Übersetzungen
  const [message, setMessage] = useState<string | null>(null);
  const focusHeading = useRef(false); // nur nach einer Ziehung, nicht beim Wiederherstellen
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Nur was noch im Heft liegt (Einträge können auch unten in der Liste gelöscht werden)
  const inHeft = new Set(favorites);
  const visible = batch.filter((id) => inHeft.has(id));
  const allRevealed = visible.every((id) => revealed.has(id));

  useEffect(() => {
    if (!focusHeading.current) return;
    focusHeading.current = false;
    headingRef.current?.focus({ preventScroll: true });
  }, [batch]);

  useEffect(() => setBatch(loadBatch()), []);

  const updateBatch = (ids: string[]) => {
    setBatch(ids);
    try {
      sessionStorage.setItem(BATCH_KEY, JSON.stringify(ids));
    } catch {
      // Ohne sessionStorage geht nur die Übersicht beim Seitenwechsel verloren, nicht die Vokabeln
    }
  };

  const handleAdd = () => {
    const added = addRandomVocab();
    updateBatch(added);
    focusHeading.current = added.length > 0;
    setRevealed(new Set()); // neue Ziehung startet immer verdeckt
    setMessage(added.length ? null : "Es konnten keine neuen Vokabeln hinzugefügt werden.");
    notifyChanged();
  };

  const handleKnown = (id: string) => {
    removeFavorite(id); // bleibt als "gezogen" gemerkt und kommt nicht gleich wieder
    notifyChanged();
  };

  const toggleReveal = (id: string) =>
    setRevealed((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const handleUndo = () => {
    undoRandomVocab(visible);
    updateBatch([]);
    notifyChanged();
  };

  if (visible.length === 0) {
    return (
      <div className="mb-6 text-center">
        <button
          onClick={handleAdd}
          className="w-full sm:w-auto min-h-12 px-5 py-2.5 rounded-xl text-sm font-semibold border border-[var(--border-primary)] bg-[var(--background-card)] text-primary hover:bg-[var(--background-card-hover)] active:scale-95 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          🎲 {RANDOM_VOCAB_COUNT} zufällige Vokabeln hinzufügen
        </button>
        <p role="status" className="text-gray-500 text-xs mt-2">
          {message ?? "Neue Wörter aus allen Modulen, die noch nicht in deinem Heft sind"}
        </p>
      </div>
    );
  }

  return (
    <section
      aria-labelledby="random-vocab-title"
      className="mb-6 rounded-2xl border border-[var(--border-primary)] bg-[var(--background-card)] p-4"
    >
      <h2 id="random-vocab-title" ref={headingRef} tabIndex={-1} className="text-white font-semibold text-sm outline-none">
        🎲 {visible.length} neue {visible.length === 1 ? "Vokabel" : "Vokabeln"} im Vokabelheft
      </h2>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="text-gray-400 text-xs">Erst überlegen, dann aufdecken. Was du schon kennst, sortierst du aus.</p>
        <button
          onClick={() => setRevealed(allRevealed ? new Set() : new Set(visible))}
          className={`${SMALL_BTN} shrink-0 border-white/15 text-gray-300 hover:bg-white/10`}
        >
          {allRevealed ? "Alle verdecken" : "Alle aufdecken"}
        </button>
      </div>

      <ul className="mt-3 divide-y divide-white/10">
        {visible.map((id) => {
          const entry = resolveFavorite(id);
          if (!entry) return null;
          const isRevealed = revealed.has(id);
          return (
            // Spanisch links, Deutsch rechts und zunächst verdeckt, damit man sich erst selbst abfragen kann
            <li key={id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 py-1.5">
              <span lang="es" className="break-words text-sm leading-snug text-primary font-medium">{entry.spanish}</span>
              <button
                onClick={() => toggleReveal(id)}
                aria-label={isRevealed ? `${entry.german}, wieder verdecken` : `Übersetzung aufdecken: ${entry.spanish}`}
                className="min-h-11 min-w-0 rounded-lg px-2 text-right text-xs leading-snug hover:bg-white/5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {isRevealed ? (
                  <span className="block break-words text-gray-300">{entry.german}</span>
                ) : (
                  <span className="text-gray-500">👁 Aufdecken</span>
                )}
              </button>
              <button
                onClick={() => handleKnown(id)}
                aria-label={`${entry.spanish}: kenne ich schon, aus dem Vokabelheft entfernen`}
                className={`${SMALL_BTN} shrink-0 border-white/15 text-gray-300 hover:bg-white/10`}
              >
                Kenne ich
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button onClick={handleUndo} className={`${SMALL_BTN} border-white/15 text-gray-300 hover:bg-white/10`}>
          Alle rückgängig
        </button>
        <button onClick={() => updateBatch([])} className={`${SMALL_BTN} border-[var(--border-primary)] bg-[var(--background-card)] text-primary hover:bg-[var(--background-card-hover)]`}>
          Fertig
        </button>
      </div>
    </section>
  );
}
