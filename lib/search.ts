// Globale Wortsuche: Spanisch ⇄ Deutsch, Groß/klein- und akzentunabhängig.
// Der Index über vocabulario-es.json + alle Phrasen-Module wird einmalig (lazy) gebaut.

import { getAllVocabulary } from "./spaced-repetition";
import { moduleDataMap, type PhrasesModule, type VocabModule } from "./ModuleContext";
import { getCustomWords } from "./custom-words";

export type SearchSource = "vocab" | "phrase" | "custom";

export interface SearchResult {
  id: string; // gleiche ID wie überall (Favoriten/Vokabelheft)
  spanish: string;
  german: string;
  moduleName: string;
  source: SearchSource;
  score: number;
}

interface IndexEntry {
  id: string;
  spanish: string;
  german: string;
  moduleName: string;
  source: SearchSource;
  esAlts: string[]; // normalisierte Alternativen (ohne Artikel)
  deAlts: string[];
  esFull: string; // normalisierter Gesamttext
  deFull: string;
  deAltsUml: string[]; // wie deAlts, aber mit ä/ö/ü/ß (für Umlaut-Suchen)
  deFullUml: string;
  verbStems: string[]; // Stämme von Infinitiven (hablar → habl)
}

export const MAX_RESULTS = 30;

// Score-Stufen: exakt > beginnt mit > Wortanfang > Verbstamm > enthält
const SCORE = { exact: 100, prefix: 80, wordPrefix: 70, stem: 60, contains: 40 } as const;

const ES_ARTICLES = /^(el|la|los|las|lo|un|una|unos|unas)\s+/;
const DE_ARTICLES = /^(der|die|das|den|dem|des|ein|eine|einen|einem|einer|sich|etw\.?|jdn\.?|jdm\.?)\s+/;

// Endungen konjugierter Formen, längste zuerst
const VERB_ENDINGS = [
  "aremos", "eremos", "iremos", "ábamos", "iendo", "ieron", "aron", "ando", "aste", "iste",
  "amos", "emos", "imos", "aban", "ían", "aba", "ado", "ido", "ará", "erá", "irá",
  "ar", "er", "ir", "an", "en", "as", "es", "ía", "ió", "ó", "é", "í", "o", "a",
].map((e) => normalize(e)).sort((a, b) => b.length - a.length);

export function normalize(s: string, keepUmlauts = false): string {
  const base = s.toLowerCase().normalize("NFD");
  // ä/ö/ü = Vokal + U+0308 → bei keepUmlauts erhalten, alle anderen Akzente entfernen
  return (keepUmlauts ? base.replace(/[\u0300-\u0307\u0309-\u036f]/g, "").normalize("NFC") : base.replace(/[\u0300-\u036f]/g, ""))
    .replace(/[¡!¿?.,;:"„“”«»()…]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripArticle(s: string, re: RegExp): string {
  let prev = "";
  let out = s;
  while (out !== prev) {
    prev = out;
    out = out.replace(re, "");
  }
  return out;
}

// "der Stromkreis / die Rennstrecke (Sport)" → ["stromkreis", "rennstrecke"]
// Kommas trennen nur im Deutschen (spanische Phrasen enthalten Kommas im Satz)
function alternatives(text: string, articles: RegExp, splitComma: boolean, keepUmlauts = false): string[] {
  const parts = text
    .replace(/\([^)]*\)/g, " ")
    // Genus-Schreibweisen zusammenfassen, bevor an "/" getrennt wird:
    // "el/la chamo/a" → "el chamo", "der/die Goldschmied/in" → "der Goldschmied"
    .replace(/(^|\s)(el|la|der|die|das)(\/(el|la|der|die|das))+(?=\s)/gi, "$1$2")
    .replace(/([a-zà-ÿ])\/(a|as|o|os|in|innen)(?=$|[\s,;])/gi, "$1")
    .split(splitComma ? /\s*[\/;,]\s*/ : /\s*[\/;]\s*/)
    .map((p) => stripArticle(normalize(p, keepUmlauts), articles))
    .filter(Boolean);
  return Array.from(new Set(parts));
}

function verbStemsOf(esAlts: string[]): string[] {
  const stems: string[] = [];
  for (const alt of esAlts) {
    const first = alt.split(" ")[0];
    const m = first.match(/^(.{2,}?)(ar|er|ir)(se)?$/);
    if (m && first.length >= 4) stems.push(m[1]);
  }
  return stems;
}

// Stamm eines (evtl. konjugierten) Suchworts; null wenn zu kurz
function queryStem(q: string): string | null {
  if (q.includes(" ") || q.length < 4) return null;
  // reflexive Infinitive: "aburrirse" → "aburrir"
  const base = q.length >= 6 && /(ar|er|ir)se$/.test(q) ? q.slice(0, -2) : q;
  for (const end of VERB_ENDINGS) {
    if (base.endsWith(end) && base.length - end.length >= 2) return base.slice(0, -end.length);
  }
  return null;
}

let baseIndex: IndexEntry[] | null = null;

function makeEntry(
  id: string,
  spanish: string,
  german: string,
  moduleName: string,
  source: SearchSource
): IndexEntry {
  const esAlts = alternatives(spanish, ES_ARTICLES, false);
  return {
    id,
    spanish,
    german,
    moduleName,
    source,
    esAlts,
    deAlts: alternatives(german, DE_ARTICLES, true),
    esFull: normalize(spanish),
    deFull: normalize(german),
    deAltsUml: alternatives(german, DE_ARTICLES, true, true),
    deFullUml: normalize(german, true),
    verbStems: verbStemsOf(esAlts),
  };
}

function buildBaseIndex(): IndexEntry[] {
  // Vokabel-ID → Name des ersten Moduls, in dem sie vorkommt
  const vocabModule = new Map<string, string>();
  const phraseEntries: IndexEntry[] = [];
  const seenPhrase = new Set<string>();

  for (const mod of Object.values(moduleDataMap)) {
    if (mod.type === "vocabulary") {
      const vm = mod as VocabModule;
      for (const id of vm.vocabIds) if (!vocabModule.has(id)) vocabModule.set(id, vm.name);
    } else if (mod.type === "phrases") {
      const pm = mod as PhrasesModule;
      for (const p of pm.phrases) {
        const id = String(p.id);
        if (seenPhrase.has(id)) continue; // gleiche Regel wie resolveFavorite
        seenPhrase.add(id);
        phraseEntries.push(makeEntry(id, p.spanish, p.german, pm.name, "phrase"));
      }
    }
  }

  const vocabEntries = getAllVocabulary().map((v) =>
    makeEntry(v.id, v.spanish, v.german, vocabModule.get(v.id) ?? "Wortschatz", "vocab")
  );
  return [...vocabEntries, ...phraseEntries];
}

function getIndex(): IndexEntry[] {
  if (!baseIndex) baseIndex = buildBaseIndex();
  // Eigene Wörter sind wenige und können sich ändern → jedes Mal frisch anhängen
  const custom = getCustomWords().map((w) => makeEntry(w.id, w.spanish, w.german, "Eigene Wörter", "custom"));
  return custom.length ? [...baseIndex, ...custom] : baseIndex;
}

function scoreAlts(q: string, alts: string[], full: string): number {
  let best = 0;
  for (const a of alts) {
    if (a === q) return SCORE.exact;
    if (a.startsWith(q)) best = Math.max(best, SCORE.prefix);
    else if (a.split(" ").some((w) => w.startsWith(q))) best = Math.max(best, SCORE.wordPrefix);
  }
  if (best) return best;
  if (full === q) return SCORE.exact;
  if (full.includes(q)) return SCORE.contains;
  return 0;
}

export function searchWords(rawQuery: string, limit = MAX_RESULTS): SearchResult[] {
  const q = stripArticle(stripArticle(normalize(rawQuery), ES_ARTICLES), DE_ARTICLES);
  if (q.length < 2) return [];
  // ä/ö/ß oder ü (nicht nach g wie in "pingüino") gibt es im Spanischen nicht →
  // nur die deutsche Seite durchsuchen, sonst findet "Tür" auch "turno"/"torre"
  const germanOnly = /[äöß]|(^|[^g])ü/i.test(rawQuery);
  const qUml = germanOnly ? stripArticle(normalize(rawQuery, true), DE_ARTICLES) : q;
  const stem = germanOnly ? null : queryStem(q);
  // Spanischer Plural → Singular: "cruasanes" → "cruasan", "tornillos" → "tornillo"
  const singulars =
    germanOnly || q.includes(" ")
      ? []
      : [q.length > 4 && q.endsWith("es") ? q.slice(0, -2) : "", q.length > 3 && q.endsWith("s") ? q.slice(0, -1) : ""].filter(Boolean);

  const hits: SearchResult[] = [];
  for (const e of getIndex()) {
    const es = germanOnly ? 0 : scoreAlts(q, e.esAlts, e.esFull);
    const de = germanOnly ? scoreAlts(qUml, e.deAltsUml, e.deFullUml) : scoreAlts(q, e.deAlts, e.deFull);
    let score = Math.max(es, de);
    if (score < SCORE.stem && stem && e.verbStems.includes(stem)) score = SCORE.stem;
    if (score < SCORE.stem && singulars.some((s) => e.esAlts.includes(s))) score = SCORE.stem;
    if (score > 0) {
      hits.push({ id: e.id, spanish: e.spanish, german: e.german, moduleName: e.moduleName, source: e.source, score });
    }
  }

  const sourceRank: Record<SearchSource, number> = { custom: 0, vocab: 1, phrase: 2 };
  hits.sort(
    (a, b) =>
      b.score - a.score ||
      a.spanish.length - b.spanish.length ||
      sourceRank[a.source] - sourceRank[b.source]
  );
  return hits.slice(0, limit);
}
