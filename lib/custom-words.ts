// Eigene Wörter des Nutzers — nur lokal auf diesem Gerät (localStorage "customWords").
// Werden NIE in die JSON-Datendateien geschrieben.

export interface CustomWord {
  id: string; // "u-<timestamp>"
  spanish: string;
  german: string;
  note?: string;
  createdAt: string; // ISO
}

const KEY = "customWords";

function isCustomWord(x: unknown): x is CustomWord {
  if (!x || typeof x !== "object") return false;
  const o = x as Record<string, unknown>;
  return typeof o.id === "string" && o.id.startsWith("u-") && typeof o.spanish === "string" && typeof o.german === "string";
}

export function isCustomId(id: string): boolean {
  return id.startsWith("u-");
}

export function getCustomWords(): CustomWord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isCustomWord) : [];
  } catch {
    return [];
  }
}

export function getCustomWordById(id: string): CustomWord | undefined {
  if (!isCustomId(id)) return undefined;
  return getCustomWords().find((w) => w.id === id);
}

export function addCustomWord(input: { spanish: string; german: string; note?: string }): CustomWord | null {
  if (typeof window === "undefined") return null;
  const words = getCustomWords();
  let ts = Date.now();
  // Eindeutigkeit auch bei zwei Einträgen in derselben Millisekunde
  while (words.some((w) => w.id === `u-${ts}`)) ts++;
  const note = input.note?.trim();
  const word: CustomWord = {
    id: `u-${ts}`,
    spanish: input.spanish.trim(),
    german: input.german.trim(),
    ...(note ? { note } : {}),
    createdAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify([...words, word]));
    window.dispatchEvent(new CustomEvent("customWordsChanged"));
    return word;
  } catch (error) {
    console.error("Fehler beim Speichern des eigenen Worts:", error);
    return null;
  }
}
