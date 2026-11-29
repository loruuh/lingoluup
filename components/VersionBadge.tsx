// Kleiner Versionscode oben rechts: die ersten 7 Zeichen des Commit-SHA,
// mit dem diese Seite gebaut wurde (NEXT_PUBLIC_BUILD_ID aus next.config.ts).
// Entspricht dem Kurz-Hash auf GitHub / im Vercel-Log ("Commit: 6bef635").
const BUILD_ID = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

export default function VersionBadge() {
  return (
    <div
      aria-hidden="true"
      title={`Version ${BUILD_ID}`}
      className="fixed top-[calc(1px+env(safe-area-inset-top))] right-1.5 z-50 pointer-events-none select-none font-mono text-[9px] leading-none text-gray-500/70"
    >
      v{BUILD_ID.slice(0, 7)}
    </div>
  );
}
