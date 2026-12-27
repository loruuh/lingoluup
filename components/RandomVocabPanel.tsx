"use client";

import { useEffect, useRef, useState } from "react";
import { resolveFavorite } from "@/lib/favorites";
import { removeFavorite } from "@/lib/local-storage";
import { RANDOM_VOCAB_COUNT, addRandomVocab, undoRandomVocab } from "@/lib/random-vocab";

const SMALL_BTN =
  "min-h-11 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

const notifyChanged = () => window.dispatchEvent(new CustomEvent("favoritesChanged"));

// Button "20 zufällige Vokabeln" + Übersicht der gerade gezogenen Wörter zum Aussortieren
export default function RandomVocabPanel({ favorites }: { favorites: string[] }) {
  const [batch, setBatch] = useState<string[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Nur was noch im Heft liegt (Einträge können auch unten in der Liste gelöscht werden)
  const inHeft = new Set(favorites);
  const visible = batch.filter((id) => inHeft.has(id));

  useEffect(() => {
    if (batch.length) headingRef.current?.focus({ preventScroll: true });
  }, [batch]);

  const handleAdd = () => {
    const added = addRandomVocab();
    setBatch(added);
    setMessage(added.length ? null : "Es konnten keine neuen Vokabeln hinzugefügt werden.");
    notifyChanged();
  };

  const handleKnown = (id: string) => {
    removeFavorite(id); // bleibt als "gezogen" gemerkt und kommt nicht gleich wieder
    notifyChanged();
  };

  const handleUndo = () => {
    undoRandomVocab(visible);
    setBatch([]);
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
      <p className="text-gray-400 text-xs mt-1">Kennst du schon welche? Dann sortiere sie gleich wieder aus.</p>

      <ul className="mt-3 divide-y divide-white/10">
        {visible.map((id) => {
          const entry = resolveFavorite(id);
          if (!entry) return null;
          return (
            // Spanisch links, Deutsch rechts: mit Abstand, damit man sich erst selbst abfragen kann
            <li key={id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 py-1.5">
              <span lang="es" className="break-words text-sm leading-snug text-primary font-medium">{entry.spanish}</span>
              <span className="break-words text-right text-xs leading-snug text-gray-400">{entry.german}</span>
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
        <button onClick={() => setBatch([])} className={`${SMALL_BTN} border-[var(--border-primary)] bg-[var(--background-card)] text-primary hover:bg-[var(--background-card-hover)]`}>
          Fertig
        </button>
      </div>
    </section>
  );
}
