// Zufallsvokabeln fürs Vokabelheft: zieht Einträge aus allen sichtbaren Modulen,
// die noch nicht im Heft liegen. Reihenfolge der Bevorzugung:
//   1. noch nie gelernt   2. schon gelernt   3. früher schon gezogen/aussortiert

import { getAllVocabulary } from "./spaced-repetition";
import { moduleDataMap, type PhrasesModule, type VocabModule } from "./ModuleContext";
import { addFavorites, getFavorites, setFavorites } from "./local-storage";
import { resolveFavorite } from "./favorites";
import { getModulePlayCounts } from "./round-robin";
import { isHiddenModule } from "./hidden-modules";

export const RANDOM_VOCAB_COUNT = 20;

// IDs, die schon einmal gezogen oder aus dem Heft gelöscht wurden → erst wieder, wenn sonst nichts übrig ist
const SKIP_KEY = "randomVocabSkip";

function getSkipped(): Set<string> {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SKIP_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveSkipped(ids: Set<string>): void {
  try {
    localStorage.setItem(SKIP_KEY, JSON.stringify([...ids]));
  } catch (error) {
    console.error("Fehler beim Merken der Zufallsvokabeln:", error);
  }
}

export function skipInRandomDraw(ids: string[]): void {
  saveSkipped(new Set([...getSkipped(), ...ids]));
}

const textKey = (spanish: string) => spanish.trim().toLowerCase();

// ID → spanischer Text, über alle sichtbaren Module, jede ID nur einmal
function buildPool(): Map<string, string> {
  const vocab = new Map(getAllVocabulary().map((v) => [v.id, v.spanish]));
  const pool = new Map<string, string>();
  for (const [moduleId, mod] of Object.entries(moduleDataMap)) {
    if (isHiddenModule(moduleId)) continue;
    if (mod.type === "vocabulary") {
      for (const id of (mod as VocabModule).vocabIds) {
        const spanish = vocab.get(id);
        if (spanish) pool.set(id, spanish);
      }
    } else if (mod.type === "phrases") {
      for (const p of (mod as PhrasesModule).phrases) pool.set(String(p.id), p.spanish);
    }
  }
  return pool;
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickRandomIds(count: number): string[] {
  const favorites = getFavorites();
  const inHeft = new Set(favorites);
  // Manche Wörter gibt es unter mehreren IDs → auch gleichen spanischen Text nicht doppelt ins Heft legen
  const usedTexts = new Set(
    favorites.flatMap((id) => {
      const entry = resolveFavorite(id);
      return entry ? [textKey(entry.spanish)] : [];
    })
  );

  const learned = new Set<string>();
  for (const moduleId of Object.keys(moduleDataMap)) {
    for (const [id, n] of Object.entries(getModulePlayCounts(moduleId))) if (n > 0) learned.add(id);
  }
  const skipped = getSkipped();

  const tiers: [string, string][][] = [[], [], []];
  for (const entry of buildPool()) {
    const id = entry[0];
    if (inHeft.has(id)) continue;
    tiers[skipped.has(id) ? 2 : learned.has(id) ? 1 : 0].push(entry);
  }

  const picked: string[] = [];
  for (const [id, spanish] of tiers.flatMap(shuffle)) {
    if (picked.length >= count) break;
    const key = textKey(spanish);
    if (usedTexts.has(key)) continue;
    usedTexts.add(key);
    picked.push(id);
  }
  return picked;
}

/** Legt bis zu `count` zufällige neue Einträge ins Vokabelheft und gibt die gespeicherten IDs zurück. */
export function addRandomVocab(count = RANDOM_VOCAB_COUNT): string[] {
  const added = addFavorites(pickRandomIds(count));
  // Speichern kann fehlschlagen (Speicher voll/gesperrt) → nur melden, was wirklich drin ist
  const stored = new Set(getFavorites());
  const saved = added.filter((id) => stored.has(id));
  if (saved.length) skipInRandomDraw(saved);
  return saved;
}

/** Macht eine Ziehung rückgängig: raus aus dem Heft und wieder normal ziehbar. */
export function undoRandomVocab(ids: string[]): void {
  const undo = new Set(ids);
  setFavorites(getFavorites().filter((id) => !undo.has(id)));
  saveSkipped(new Set([...getSkipped()].filter((id) => !undo.has(id))));
}
