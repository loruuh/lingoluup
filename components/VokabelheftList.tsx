"use client";

import { useEffect, useState, type ReactNode } from "react";
import { resolveFavorite } from "@/lib/favorites";
import { removeFavorite } from "@/lib/local-storage";
import { skipInRandomDraw } from "@/lib/random-vocab";

interface VokabelheftListProps {
  favorites: string[];
  resolvedCount: number;
  onUpdate: () => void;
  hideGerman: boolean;
  hideSpanish: boolean;
}

function DeleteButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      onClick={onClick}
      className="p-1.5 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-[var(--notebook-delete-hover)] active:bg-[var(--notebook-delete-hover)] rounded-lg transition-all duration-150 shrink-0 focus-visible:outline-none focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-red-400"
      aria-label={label}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="w-3.5 h-3.5 text-red-400"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
        />
      </svg>
    </button>
  );
}

// Inhalt einer Spalte: bei ausgeblendeter Sprache einzeln per Antippen auf- und wieder zudeckbar
function RevealCell({
  hidden,
  revealed,
  onToggle,
  hiddenLabel,
  children,
}: {
  hidden: boolean;
  revealed: boolean;
  onToggle: () => void;
  hiddenLabel: string;
  children: ReactNode;
}) {
  const text = (
    <span className="block min-w-0 break-words text-[var(--notebook-text)] text-sm font-medium leading-snug">
      {children}
    </span>
  );
  if (!hidden) return <div className="flex-1 min-w-0 pl-5 pr-3 py-3.5">{text}</div>;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={revealed ? undefined : hiddenLabel}
      title={revealed ? "Wieder verdecken" : "Aufdecken"}
      className="flex flex-1 self-stretch items-center min-w-0 pl-5 pr-3 py-3.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
    >
      {revealed ? text : <span className="block h-3 w-20 max-w-full bg-[var(--notebook-placeholder)] rounded-full" />}
    </button>
  );
}

function toggleId(prev: Set<string>, id: string): Set<string> {
  const next = new Set(prev);
  if (!next.delete(id)) next.add(id);
  return next;
}

export default function VokabelheftList({
  favorites,
  resolvedCount,
  onUpdate,
  hideGerman,
  hideSpanish,
}: VokabelheftListProps) {
  // Einzeln aufgedeckte Einträge je Sprache
  const [revealedGerman, setRevealedGerman] = useState<Set<string>>(new Set());
  const [revealedSpanish, setRevealedSpanish] = useState<Set<string>>(new Set());

  // Nach dem Umschalten über die Buttons unten starten wieder alle verdeckt
  useEffect(() => setRevealedGerman(new Set()), [hideGerman]);
  useEffect(() => setRevealedSpanish(new Set()), [hideSpanish]);

  const handleDelete = (vocabId: string) => {
    removeFavorite(vocabId);
    skipInRandomDraw([vocabId]); // gelöscht = gelernt/unerwünscht → nicht gleich wieder zufällig ziehen
    onUpdate();
    window.dispatchEvent(new CustomEvent("favoritesChanged"));
  };

  if (favorites.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-24 px-4 text-center">
        <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mb-5 text-4xl">
          📖
        </div>
        <h3 className="text-white font-semibold text-lg mb-2">Vokabelheft ist leer</h3>
        <p className="text-gray-500 text-sm max-w-xs leading-relaxed">
          Tippe beim Lernen auf das{" "}
          <span className="text-secondary font-semibold">♥ Herz</span>{" "}
          um Vokabeln hier zu speichern, oder füge oben zufällige hinzu.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Schulheft container */}
      <div
        className="rounded-2xl overflow-hidden border border-[var(--notebook-border)]"
        style={{ backgroundColor: "var(--notebook-bg)", boxShadow: "var(--notebook-shadow)" }}
      >
        {/* Column headers */}
        <div
          className="grid grid-cols-2 border-b-2 bg-[var(--notebook-header-bg)]"
          style={{ borderBottomColor: "var(--notebook-header-line)" }}
        >
          <div className="px-5 py-2.5 flex items-center gap-2">
            <span className="text-xs font-bold text-[var(--notebook-text-muted)] uppercase tracking-widest">🇩🇪 Deutsch</span>
          </div>
          <div className="relative px-5 py-2.5 flex items-center gap-2">
            {/* Red divider */}
            <div className="absolute left-0 top-0 bottom-0 w-0.5 bg-[var(--notebook-margin)]" />
            <span className="text-xs font-bold text-[var(--notebook-text-muted)] uppercase tracking-widest">🇪🇸 Español</span>
          </div>
        </div>

        {favorites.map((vocabId) => {
          const vocab = resolveFavorite(vocabId);

          // Nicht mehr auflösbare ID: sichtbar als gedämpfte Zeile, einzeln löschbar
          if (!vocab) {
            return (
              <div
                key={vocabId}
                className="relative border-b border-[var(--notebook-line)] last:border-b-0 bg-[var(--notebook-row-removed)] group"
                style={{ minHeight: "56px" }}
              >
                <div className="flex items-center justify-between px-5 py-3.5 min-h-[56px]">
                  <span className="mr-3 min-w-0 break-words text-[var(--notebook-text-muted)] text-sm italic leading-snug">
                    Entfernter Eintrag ({vocabId})
                  </span>
                  <DeleteButton onClick={() => handleDelete(vocabId)} label="Entfernten Eintrag löschen" />
                </div>
              </div>
            );
          }

          return (
            <div
              key={vocabId}
              className="relative border-b border-[var(--notebook-line)] last:border-b-0 hover:bg-[var(--notebook-row-hover)] transition-colors duration-150 group"
              style={{
                minHeight: "56px",
                backgroundImage:
                  "linear-gradient(to top, var(--notebook-line) 0, var(--notebook-line) 1px, transparent 1px)",
              }}
            >
              {/* Red vertical divider */}
              <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-[var(--notebook-margin)]" />

              <div className="grid grid-cols-2">
                {/* German column + delete */}
                <div className="flex items-center min-w-0 min-h-[56px] pr-3">
                  <RevealCell
                    hidden={hideGerman}
                    revealed={revealedGerman.has(vocabId)}
                    onToggle={() => setRevealedGerman((prev) => toggleId(prev, vocabId))}
                    hiddenLabel={hideSpanish ? "Deutsch aufdecken" : `Deutsch aufdecken: ${vocab.spanish}`}
                  >
                    {vocab.german}
                    {vocab.source !== "vocab" && vocab.note && (
                      <span className="block text-[var(--notebook-text-muted)] text-xs font-normal mt-0.5">{vocab.note}</span>
                    )}
                  </RevealCell>

                  {/* Gleicher Mülleimer wie rechts, damit man auch von der deutschen Seite aus löschen kann */}
                  <DeleteButton onClick={() => handleDelete(vocabId)} label="Vokabel löschen" />
                </div>

                {/* Spanish column + delete */}
                <div className="flex items-center min-w-0 min-h-[56px] pr-5">
                  <RevealCell
                    hidden={hideSpanish}
                    revealed={revealedSpanish.has(vocabId)}
                    onToggle={() => setRevealedSpanish((prev) => toggleId(prev, vocabId))}
                    hiddenLabel={hideGerman ? "Spanisch aufdecken" : `Spanisch aufdecken: ${vocab.german}`}
                  >
                    {vocab.spanish}
                  </RevealCell>

                  {/* Delete button — always visible on mobile, hover on desktop */}
                  <DeleteButton onClick={() => handleDelete(vocabId)} label="Vokabel löschen" />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer count */}
      <p className="text-center text-gray-500 text-xs mt-4">
        {resolvedCount} {resolvedCount === 1 ? "Vokabel" : "Vokabeln"} gespeichert
      </p>
    </div>
  );
}
