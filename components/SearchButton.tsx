"use client";

import { useCallback, useRef, useState } from "react";
import SearchModal from "./SearchModal";

// Lupen-Button + globale Wortsuche. 40px Optik auf Mobile (wie die übrigen Header-Icons),
// Trefferfläche per ::before auf 48px erweitert. Nach dem Schließen geht der Fokus zurück.
export default function SearchButton() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }));
  }, []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Wort suchen"
        aria-haspopup="dialog"
        aria-expanded={open}
        className="group relative flex items-center justify-center w-10 h-10 sm:w-12 sm:h-12 rounded-xl transition-all duration-300 hover:scale-110 bg-white/5 border-2 border-white/10 hover:border-primary/50 hover:bg-primary/10 hover:shadow-md hover:shadow-primary/20 overflow-visible before:absolute before:-inset-y-1 before:-left-2 max-[399px]:before:-left-1 before:right-0 sm:before:inset-0 before:content-[''] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="relative z-10 w-6 h-6 text-primary transition-transform duration-300 group-hover:scale-110" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
        </svg>
        <div className="absolute top-full mt-2 px-2.5 py-1 bg-gray-800 text-white text-xs font-medium rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none whitespace-nowrap border border-gray-700 hidden sm:block z-50">
          Suche
        </div>
      </button>
      <SearchModal isOpen={open} onClose={close} />
    </>
  );
}
