"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useModule } from "@/lib/ModuleContext";
import { getFavorites, addFavorite, addFavorites, removeFavorite } from "@/lib/local-storage";

const TOOLBAR_BTN =
  "min-h-12 px-3 py-1.5 text-xs font-semibold rounded-lg border border-primary/30 text-primary hover:bg-primary/10 transition-colors whitespace-nowrap";

interface VocabListModalProps {
  isOpen: boolean;
  onClose: () => void;
  seenIds?: Set<string>;
  playCounts?: Record<string, number>;
}

export default function VocabListModal({ isOpen, onClose, seenIds, playCounts }: VocabListModalProps) {
  const { selectedModule, getModuleVocab } = useModule();
  const [revealedIds, setRevealedIds] = useState<Set<string>>(new Set());
  const [showAllDe, setShowAllDe] = useState(false);
  const [showAllEs, setShowAllEs] = useState(true);
  const [search, setSearch] = useState("");
  const [favoritedIds, setFavoritedIds] = useState<Set<string>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setRevealedIds(new Set());
      setShowAllDe(false);
      setShowAllEs(true);
      setSearch("");
      setConfirmBulk(false);
      setToast(null);
    } else {
      setFavoritedIds(new Set(getFavorites()));
    }
  }, [isOpen]);

  // Favoriten können auch anderswo geändert werden (Suche, Vokabelheft) → Herzen synchron halten
  useEffect(() => {
    if (!isOpen) return;
    const sync = () => setFavoritedIds(new Set(getFavorites()));
    window.addEventListener("favoritesChanged", sync);
    return () => window.removeEventListener("favoritesChanged", sync);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmBulk) closeConfirm();
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, confirmBulk, onClose]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  const toggleFavorite = (e: React.MouseEvent, vocabId: string) => {
    e.stopPropagation();
    if (favoritedIds.has(vocabId)) {
      removeFavorite(vocabId);
      setFavoritedIds((prev) => {
        const next = new Set(prev);
        next.delete(vocabId);
        return next;
      });
    } else {
      addFavorite(vocabId);
      setFavoritedIds((prev) => new Set([...prev, vocabId]));
    }
    window.dispatchEvent(new CustomEvent("favoritesChanged"));
  };

  const vocab = useMemo(() => {
    if (!selectedModule || (selectedModule.type !== "vocabulary" && selectedModule.type !== "phrases")) return [];
    return getModuleVocab(selectedModule.id);
  }, [selectedModule, getModuleVocab]);

  // Ganzes Modul (unabhängig von der Suche): welche Einträge fehlen noch im Vokabelheft?
  const missingIds = useMemo(
    () => Array.from(new Set(vocab.map((v) => String(v.id)))).filter((id) => !favoritedIds.has(id)),
    [vocab, favoritedIds]
  );
  const allInHeft = vocab.length > 0 && missingIds.length === 0;
  const alreadyCount = new Set(vocab.map((v) => String(v.id))).size - missingIds.length;

  const bulkBtnRef = useRef<HTMLButtonElement>(null);
  const closeConfirm = () => {
    setConfirmBulk(false);
    bulkBtnRef.current?.focus();
  };

  const handleAddAll = () => {
    const added = addFavorites(missingIds);
    setFavoritedIds(new Set(getFavorites()));
    setConfirmBulk(false);
    setToast(added.length === 1 ? "1 hinzugefügt" : `${added.length} hinzugefügt`);
    window.dispatchEvent(new CustomEvent("favoritesChanged"));
  };

  const filtered = useMemo(() => {
    if (!search.trim()) return vocab;
    const q = search.toLowerCase();
    return vocab.filter(
      (v) =>
        v.german.toLowerCase().includes(q) ||
        v.spanish.toLowerCase().includes(q)
    );
  }, [vocab, search]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Global toggles per language; individually revealed rows are reset so the new mode applies cleanly
  const handleToggleAllDe = () => {
    setShowAllDe((prev) => !prev);
    setRevealedIds(new Set());
  };

  const handleToggleAllEs = () => {
    setShowAllEs((prev) => !prev);
    setRevealedIds(new Set());
  };

  if (!isOpen || !selectedModule) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-[var(--background)] w-full sm:max-w-2xl sm:rounded-2xl rounded-t-2xl border border-white/10 flex flex-col max-h-[92vh] sm:max-h-[85vh] pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-1 shrink-0">
          <div className="min-w-0">
            <h2 className="text-white font-bold text-lg leading-tight">{selectedModule.name}</h2>
            <p className="text-gray-500 text-xs mt-0.5">{vocab.length} {selectedModule.type === "phrases" ? "Einträge" : "Vokabeln"}</p>
          </div>
          <button
            onClick={onClose}
            className="w-12 h-12 -mr-2 flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/10 rounded-lg transition-colors shrink-0"
            aria-label="Schließen"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Toolbar: gleiche Button-Optik, bricht auf schmalen Handys sauber um */}
        <div className="flex flex-wrap gap-2 px-5 py-2 border-b border-white/10 shrink-0">
          <button onClick={handleToggleAllDe} className={TOOLBAR_BTN}>
            {showAllDe ? "DE verbergen" : "Alle DE anzeigen"}
          </button>
          <button onClick={handleToggleAllEs} className={TOOLBAR_BTN}>
            {showAllEs ? "Ocultar ES" : "Mostrar todo ES"}
          </button>
          <button
            ref={bulkBtnRef}
            onClick={() => setConfirmBulk(true)}
            disabled={allInHeft || vocab.length === 0}
            className={`${TOOLBAR_BTN} disabled:opacity-60 disabled:cursor-default disabled:hover:bg-transparent`}
          >
            {allInHeft ? "Alle schon im Vokabelheft ✓" : "Alle ins Vokabelheft"}
          </button>
        </div>

        {/* Search */}
        <div className="px-5 py-3 border-b border-white/10 shrink-0">
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none text-sm">🔍</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Suchen (Deutsch oder Spanisch)…"
              className="w-full bg-white/5 border border-white/10 rounded-lg pl-9 pr-9 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/40 transition-colors"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white text-sm leading-none"
                aria-label="Suche löschen"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Column headers */}
        <div className="grid grid-cols-[2.5rem_1fr_1.5rem_1fr_2.5rem_2.5rem] gap-x-2 px-5 py-2 border-b border-white/10 shrink-0">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-600">#</span>
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Deutsch</span>
          <span />
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">Español</span>
          <span />
          <span />
        </div>

        {/* Scrollable list */}
        <div className="overflow-y-auto flex-1">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-gray-500 text-sm">
              {search ? `Keine Treffer für „${search}"` : "Keine Vokabeln."}
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05] px-2 pb-2">
              {filtered.map((v, i) => {
                const revealed = revealedIds.has(v.id);
                const showDe = showAllDe || revealed;
                const showEs = showAllEs || revealed;
                const seen = seenIds?.has(v.id) ?? false;
                return (
                  <div
                    key={v.id}
                    onClick={() => toggleReveal(v.id)}
                    className="grid grid-cols-[2.5rem_1fr_1.5rem_1fr_2.5rem_2.5rem] gap-x-2 items-center px-3 py-3 cursor-pointer hover:bg-white/5 rounded-lg transition-colors group"
                  >
                    {/* Index column: green ✓ for seen words */}
                    {seen ? (
                      <span className="text-xs text-green-500 font-bold select-none">✓</span>
                    ) : (
                      <span className="text-xs text-gray-600 tabular-nums select-none">{i + 1}</span>
                    )}

                    {/* German: dimmed when seen */}
                    <span className={`text-sm transition-colors ${!showDe ? "text-gray-700" : seen ? "text-gray-400" : "text-white"}`}>
                      {showDe ? v.german : "· · · · ·"}
                    </span>

                    <span className={`text-xs select-none transition-colors text-center ${revealed ? "text-primary" : "text-gray-600 group-hover:text-gray-400"}`}>
                      👁
                    </span>

                    {/* Spanish */}
                    <span className={`text-sm font-medium transition-colors ${showEs ? "text-primary" : "text-gray-700"}`}>
                      {showEs ? v.spanish : "· · · · ·"}
                    </span>

                    {/* Lifetime play count */}
                    <span className="text-[11px] tabular-nums text-gray-600 text-right select-none self-center">
                      {(playCounts?.[v.id] ?? 0) > 0 ? `${playCounts![v.id]}×` : "—"}
                    </span>

                    {/* Favorite / Vokabelheft */}
                    <button
                      onClick={(e) => toggleFavorite(e, v.id)}
                      aria-label={favoritedIds.has(v.id) ? "Aus Vokabelheft entfernen" : "Zum Vokabelheft hinzufügen"}
                      className="flex items-center justify-center w-full h-full active:scale-90 transition-transform"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        className={`w-4 h-4 transition-all duration-200 ${
                          favoritedIds.has(v.id)
                            ? "text-secondary fill-secondary"
                            : "text-gray-600 fill-none group-hover:text-gray-400"
                        }`}
                      >
                        <path d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: result count when searching */}
        {search && filtered.length > 0 && (
          <div className="px-5 py-2.5 border-t border-white/10 shrink-0 text-center text-xs text-gray-500">
            {filtered.length} von {vocab.length} {selectedModule.type === "phrases" ? "Einträgen" : "Vokabeln"}
          </div>
        )}

        {/* Bestätigung */}
        {confirmBulk && (
          <div
            className="absolute inset-0 z-10 flex items-center justify-center bg-black/60 p-5 sm:rounded-2xl rounded-t-2xl"
            onClick={closeConfirm}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="bulk-fav-title"
              className="w-full max-w-sm rounded-2xl border border-white/10 bg-[var(--background)] p-5 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <p id="bulk-fav-title" className="text-white text-sm leading-relaxed">
                {missingIds.length === 1 ? "1 neuer Eintrag" : `${missingIds.length} neue Einträge`} ins Vokabelheft legen?{" "}
                <span className="text-gray-400">({alreadyCount} {alreadyCount === 1 ? "ist" : "sind"} schon drin)</span>
              </p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button onClick={closeConfirm} className={`${TOOLBAR_BTN} border-white/15 text-gray-300 hover:bg-white/10`}>
                  Abbrechen
                </button>
                <button onClick={handleAddAll} autoFocus className={`${TOOLBAR_BTN} bg-primary/15`}>
                  Hinzufügen
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div
            role="status"
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-20 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-black shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
