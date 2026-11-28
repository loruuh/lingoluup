/// <reference lib="webworker" />
// Service Worker (Serwist). Wird beim Build nach public/sw.js gebündelt.
//
// - Precache: _next/static, kleine public-Dateien, vorgerenderte Seiten (siehe next.config.ts)
// - Navigation: Netzwerk (3 s), sonst precachte Seite; "/" → "/modules"; sonst "/offline"
// - RSC (?_rsc=): NetworkFirst 3 s; ohne Treffer → Next lädt die Seite hart → Navigation-Fallback
// - Audio: CacheFirst mit eigenem Range-Handling (206 ist nicht cachebar, iOS braucht 206)
// - Kein automatisches skipWaiting: Update erst nach Tipp auf das Banner (SKIP_WAITING)
import {
  CacheFirst,
  ExpirationPlugin,
  NetworkFirst,
  NetworkOnly,
  Serwist,
  Strategy,
  createPartialResponse,
  type PrecacheEntry,
  type SerwistGlobalConfig,
  type StrategyHandler,
} from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: ServiceWorkerGlobalScope;

const CACHE = {
  rsc: "rsc-v1",
  audio: "audio-v1",
  static: "static-v1",
} as const;

// Audio: vollständige Datei (ohne Range) holen und cachen, Range-Anfragen aus dem Cache bedienen
class AudioCacheFirst extends Strategy {
  protected async _handle(request: Request, handler: StrategyHandler): Promise<Response | undefined> {
    const url = new URL(request.url);
    const key = url.origin + url.pathname;
    let response = await handler.cacheMatch(key);
    if (!response) {
      response = await handler.fetch(key); // ohne Range-Header → 200 mit ganzer Datei
      if (response.status === 200) await handler.cachePut(key, response.clone());
    }
    if (request.headers.has("range") && response.status === 200) {
      return createPartialResponse(request, response);
    }
    return response;
  }
}

let serwist: Serwist;

// Navigation ohne Netz (oder > 3 s): precachte Seite, "/" → "/modules", sonst Offline-Seite
const navigationFallback = {
  handlerDidError: async ({ request }: { request: Request }) => {
    const { pathname } = new URL(request.url);
    // "/" leitet online per 307 auf /modules um → offline genauso umleiten,
    // damit Adresszeile und Next-Router zur ausgelieferten Seite passen
    if (pathname === "/") return Response.redirect(new URL("/modules", self.location.origin).href, 302);
    const path = pathname.replace(/\/$/, "");
    return (await serwist.matchPrecache(path)) ?? (await serwist.matchPrecache("/offline")) ?? Response.error();
  },
};

serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: false,
  clientsClaim: true,
  navigationPreload: false,
  runtimeCaching: [
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: new NetworkOnly({ networkTimeoutSeconds: 3, plugins: [navigationFallback] }),
    },
    {
      matcher: ({ request, url, sameOrigin }) =>
        sameOrigin && (request.headers.get("RSC") === "1" || url.searchParams.has("_rsc")),
      handler: new NetworkFirst({
        cacheName: CACHE.rsc,
        networkTimeoutSeconds: 3,
        plugins: [new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 24 * 60 * 60 })],
      }),
    },
    {
      matcher: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/audio/") && url.pathname.endsWith(".mp3"),
      handler: new AudioCacheFirst({
        cacheName: CACHE.audio,
        plugins: [
          // Ø 23 KB pro Datei → 1 500 Einträge ≈ 35 MB
          new ExpirationPlugin({ maxEntries: 1500, maxAgeSeconds: 365 * 24 * 60 * 60, purgeOnQuotaError: true }),
        ],
      }),
    },
    {
      matcher: ({ request, sameOrigin }) =>
        sameOrigin && (request.destination === "image" || request.destination === "font"),
      handler: new CacheFirst({
        cacheName: CACHE.static,
        plugins: [new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: 30 * 24 * 60 * 60 })],
      }),
    },
    // Alles andere (Supabase, /version.json, /auth/*, fremde Origins) geht unverändert ins Netz
  ],
});

// Banner-Tipp → neuer Worker übernimmt
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") void self.skipWaiting();
});

// Alte Caches (z. B. von next-pwa: workbox-precache-*, audio-cache, offline-cache, start-url …) entfernen
self.addEventListener("activate", (event) => {
  const keep = new Set<string>(Object.values(CACHE));
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k) && !k.startsWith("serwist-")).map((k) => caches.delete(k))))
  );
});

serwist.addEventListeners();
