import type { NextConfig } from "next";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import withSerwistInit from "@serwist/next";

// Build-Kennung: Vercel-Commit → lokaler Git-SHA → Zeitstempel.
// NEXT_PUBLIC_BUILD_ID kann von außen gesetzt werden (lokaler Update-Test).
function resolveBuildId(): string {
  if (process.env.NEXT_PUBLIC_BUILD_ID) return process.env.NEXT_PUBLIC_BUILD_ID;
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 12);
  try {
    return execSync("git rev-parse --short=12 HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  } catch {
    return String(Date.now());
  }
}

const BUILD_ID = resolveBuildId();
const BUILD_TIME = Date.now().toString(36);

// Statisch vorgerenderte Seiten, die offline als HTML verfügbar sein sollen.
// "/" ist ein 307-Redirect und wird im Service Worker auf "/modules" abgebildet.
const PRECACHED_PAGES = [
  "/modules",
  "/vokabelheft",
  "/statistik",
  "/lernstrategie",
  "/account",
  "/impressum",
  "/datenschutz",
  "/nutzungsbedingungen",
  "/offline",
];

// Kleine Dateien aus public/ (Icons, Manifest …) — KEIN Audio (≈ 60 MB, wird zur Laufzeit gecacht).
// Hinweis: Sobald additionalPrecacheEntries gesetzt ist, ignoriert Serwist globPublicPatterns,
// deshalb werden die public-Dateien hier selbst mit Inhalts-Hash als Revision aufgelistet.
function publicPrecacheEntries(): { url: string; revision: string }[] {
  const dirs = ["", "icons"];
  const out: { url: string; revision: string }[] = [];
  for (const dir of dirs) {
    const abs = path.join(process.cwd(), "public", dir);
    if (!fs.existsSync(abs)) continue;
    for (const name of fs.readdirSync(abs)) {
      if (!/\.(svg|png|ico|json|txt|webmanifest)$/i.test(name)) continue;
      const file = path.join(abs, name);
      if (!fs.statSync(file).isFile()) continue;
      const revision = createHash("md5").update(fs.readFileSync(file)).digest("hex");
      out.push({ url: "/" + (dir ? `${dir}/${name}` : name), revision });
    }
  }
  return out;
}

const withSerwist = withSerwistInit({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  register: false, // Registrierung übernimmt components/ServiceWorkerRegister.tsx
  cacheOnNavigation: false,
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === "development",
  additionalPrecacheEntries: [
    // Revision mit Build-Zeitpunkt: auch bei gleichem Commit (lokal, Redeploy) neues HTML,
    // sonst zeigt precachtes HTML auf JS-Chunks, die es nicht mehr gibt.
    ...PRECACHED_PAGES.map((url) => ({ url, revision: `${BUILD_ID}-${BUILD_TIME}` })),
    ...publicPrecacheEntries(),
  ],
});

const nextConfig: NextConfig = {
  reactStrictMode: true,
  env: {
    NEXT_PUBLIC_BUILD_ID: BUILD_ID,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      {
        // Service Worker nie aus dem HTTP-Cache laden, sonst kommen Updates verspätet
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/version.json",
        headers: [{ key: "Cache-Control", value: "no-store" }],
      },
    ];
  },
};

export default withSerwist(nextConfig);
