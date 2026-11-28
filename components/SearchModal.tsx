"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { searchWords, type SearchResult } from "@/lib/search";
import { addCustomWord } from "@/lib/custom-words";
import { addFavorite, getFavorites, removeFavorite } from "@/lib/local-storage";

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DEBOUNCE_MS = 150;

function notifyFavoritesChanged() {
  window.dispatchEvent(new CustomEvent("favoritesChanged"));
}

// Sichtbarer Bereich: schrumpft bei offener Bildschirmtastatur; auf iOS verschiebt
// er sich zusätzlich (offsetTop) — beides muss das Overlay mitmachen.
function useVisualViewport(active: boolean): { height: number; top: number } | null {
  const [vp, setVp] = useState<{ height: number; top: number } | null>(null);
  useEffect(() => {
    if (!active || typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport;
    const update = () => setVp({ height: vv.height, top: vv.offsetTop });
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return vp;
}

function HeartButton({ active, onToggle, label }: { active: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={active ? `${label} aus dem Vokabelheft entfernen` : `${label} im Vokabelheft speichern`}
      className="shrink-0 w-12 h-12 flex items-center justify-center rounded-xl transition-colors hover:bg-secondary/10 active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className={`w-6 h-6 transition-all duration-200 ${active ? "text-secondary scale-110" : "text-gray-500"}`}
        fill={active ? "currentColor" : "none"}
        viewBox="0 0 24 24"
        stroke="currentColor"
        aria-hidden="true"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"
        />
      </svg>
    </button>
  );
}

const inputClass =
  "w-full min-h-12 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-base text-white placeholder-gray-500 focus:outline-none focus:border-primary/50 transition-colors";

export default function SearchModal({ isOpen, onClose }: SearchModalProps) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [favorites, setFavoritesState] = useState<Set<string>>(new Set());
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ spanish: "", german: "", note: "" });
  const [formError, setFormError] = useState("");
  const [savedMsg, setSavedMsg] = useState("");
  const [version, setVersion] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const viewport = useVisualViewport(isOpen);

  // Debounce (150 ms) — gesucht wird erst, wenn die Eingabe kurz ruht
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  // Suche (Index wird beim ersten Aufruf einmalig gebaut)
  useEffect(() => {
    if (!isOpen) return;
    setResults(searchWords(debounced));
  }, [debounced, isOpen, version]);

  // Favoriten-Status synchron halten (auch bei Änderungen an anderer Stelle)
  useEffect(() => {
    if (!isOpen) return;
    const load = () => setFavoritesState(new Set(getFavorites()));
    load();
    window.addEventListener("favoritesChanged", load);
    return () => window.removeEventListener("favoritesChanged", load);
  }, [isOpen]);

  // Beim Öffnen: Fokus, Scroll-Sperre, Escape schließt
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Fokus ins Suchfeld; alter Suchbegriff markiert → einfach drübertippen
    const t = setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 50);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      // Fokusfalle: Tab bleibt im Dialog
      if (e.key !== "Tab" || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>("button, input, [href], [tabindex]:not([tabindex='-1'])")
      ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || !dialogRef.current.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !dialogRef.current.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [isOpen, onClose]);

  // Neue Eingabe → Formular und Meldungen zurücksetzen
  useEffect(() => {
    setShowForm(false);
    setFormError("");
    setSavedMsg("");
  }, [debounced]);

  const toggleFavorite = useCallback((id: string) => {
    if (getFavorites().includes(id)) removeFavorite(id);
    else addFavorite(id);
    notifyFavoritesChanged();
  }, []);

  const openForm = () => {
    const q = query.trim();
    // Umlaute/ß deuten auf eine deutsche Eingabe hin → ins Deutsch-Feld
    const looksGerman = /[äöüß]/i.test(q);
    setForm({ spanish: looksGerman ? "" : q, german: looksGerman ? q : "", note: "" });
    setFormError("");
    setSavedMsg("");
    setShowForm(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.spanish.trim() || !form.german.trim()) {
      setFormError("Bitte Spanisch und Deutsch ausfüllen.");
      return;
    }
    const word = addCustomWord(form);
    if (!word) {
      setFormError("Speichern fehlgeschlagen.");
      return;
    }
    addFavorite(word.id);
    notifyFavoritesChanged();
    setShowForm(false);
    setSavedMsg(`„${word.spanish}“ wurde im Vokabelheft gespeichert (nur auf diesem Gerät).`);
    setVersion((v) => v + 1); // Ergebnisliste enthält das neue Wort sofort
  };

  const scrollFieldIntoView = (e: React.FocusEvent<HTMLElement>) => {
    const el = e.currentTarget;
    setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 250);
  };

  if (!isOpen || typeof document === "undefined") return null;

  const hasQuery = debounced.trim().length >= 2;
  const pending = query !== debounced;
  const noResults = hasQuery && !pending && results.length === 0;

  return createPortal(
    <div
      className="fixed inset-x-0 top-0 h-[100dvh] z-[60] bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center sm:p-4"
      style={viewport ? { top: viewport.top, height: viewport.height } : undefined}
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Wortsuche"
        className="bg-[var(--background)] w-full h-full sm:h-auto sm:max-h-[85vh] sm:max-w-2xl sm:rounded-2xl border-white/10 sm:border flex flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] sm:p-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Suchfeld */}
        <div className="flex items-center gap-2 px-3 sm:px-4 py-3 border-b border-white/10 shrink-0">
          <div className="relative flex-1">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
            </svg>
            <input
              ref={inputRef}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Spanisch oder Deutsch suchen…"
              aria-label="Wort suchen"
              className={`${inputClass} pl-11 pr-12`}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                className="absolute right-0 top-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center text-gray-500 hover:text-white"
                aria-label="Suche löschen"
              >
                ✕
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 min-w-12 h-12 px-2 flex items-center justify-center text-sm font-semibold text-gray-400 hover:text-white hover:bg-white/10 rounded-xl transition-colors"
            aria-label="Suche schließen"
          >
            Schließen
          </button>
        </div>

        {/* Ergebnisse / Formular */}
        <div className="overflow-y-auto overscroll-contain flex-1 px-3 sm:px-4 py-2">
          {!hasQuery && (
            <p className="text-gray-500 text-sm text-center py-10 px-4">
              Tippe ein spanisches oder deutsches Wort — auch konjugierte Formen wie „emitieron“.
            </p>
          )}

          {savedMsg && (
            <p role="status" className="my-2 px-4 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-sm">
              {savedMsg}
            </p>
          )}

          {hasQuery && results.length > 0 && (
            <ul className="divide-y divide-white/5" aria-label="Suchergebnisse">
              {results.map((r) => (
                <li key={`${r.source}-${r.id}`} className="flex items-center gap-2 py-2">
                  <div className="grid grid-cols-2 gap-3 flex-1 min-w-0">
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-widest text-gray-600">🇪🇸 Español</span>
                      <span lang="es" className="block break-words text-white text-sm font-semibold leading-snug">{r.spanish}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-[10px] font-bold uppercase tracking-widest text-gray-600">🇩🇪 Deutsch</span>
                      <span lang="de" className="block break-words text-gray-300 text-sm leading-snug">{r.german}</span>
                    </div>
                    <span className="col-span-2 -mt-1 text-[11px] text-primary/80 truncate">{r.moduleName}</span>
                  </div>
                  <HeartButton active={favorites.has(r.id)} onToggle={() => toggleFavorite(r.id)} label={r.spanish} />
                </li>
              ))}
            </ul>
          )}

          {noResults && !showForm && (
            <div className="text-center py-8 px-4">
              <p className="text-gray-400 text-sm mb-4">Kein Treffer für „{debounced.trim()}“.</p>
              <button
                type="button"
                onClick={openForm}
                className="min-h-12 px-5 rounded-xl bg-primary/15 border border-primary/40 text-primary font-semibold text-sm hover:bg-primary/25 transition-colors"
              >
                Eigenes Wort anlegen
              </button>
            </div>
          )}

          {hasQuery && !pending && results.length > 0 && !showForm && (
            <div className="text-center pt-2 pb-4">
              <button
                type="button"
                onClick={openForm}
                className="min-h-12 px-4 text-xs text-gray-500 hover:text-primary underline underline-offset-2"
              >
                Nicht dabei? Eigenes Wort anlegen
              </button>
            </div>
          )}

          {showForm && (
            <form onSubmit={handleSave} className="my-3 p-4 rounded-2xl border border-white/10 bg-white/[0.03] space-y-3">
              <h3 className="text-white font-semibold">Eigenes Wort anlegen</h3>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-400 mb-1">🇪🇸 Spanisch</span>
                <input
                  lang="es"
                  value={form.spanish}
                  onChange={(e) => setForm((f) => ({ ...f, spanish: e.target.value }))}
                  onFocus={scrollFieldIntoView}
                  autoCapitalize="off"
                  enterKeyHint="next"
                  className={inputClass}
                  placeholder="z. B. emitir"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-400 mb-1">🇩🇪 Deutsch</span>
                <input
                  lang="de"
                  value={form.german}
                  onChange={(e) => setForm((f) => ({ ...f, german: e.target.value }))}
                  onFocus={scrollFieldIntoView}
                  enterKeyHint="next"
                  className={inputClass}
                  placeholder="z. B. ausstrahlen / senden"
                />
              </label>
              <label className="block">
                <span className="block text-xs font-semibold text-gray-400 mb-1">Notiz (optional)</span>
                <input
                  value={form.note}
                  onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
                  onFocus={scrollFieldIntoView}
                  enterKeyHint="done"
                  className={inputClass}
                  placeholder="z. B. Mexiko, umgangssprachlich"
                />
              </label>
              {formError && <p role="alert" className="text-red-400 text-sm">{formError}</p>}
              <p className="text-gray-500 text-xs">Eigene Wörter werden nur auf diesem Gerät gespeichert.</p>
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 min-h-12 rounded-xl bg-primary text-white font-semibold text-sm hover:opacity-90 transition-opacity"
                >
                  Speichern
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="min-h-12 px-4 rounded-xl border border-white/10 text-gray-400 text-sm hover:text-white hover:bg-white/5 transition-colors"
                >
                  Abbrechen
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
