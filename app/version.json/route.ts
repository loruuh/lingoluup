// /version.json — aktuelle Build-Kennung. Wird beim Build statisch erzeugt;
// Cache-Control: no-store kommt aus next.config.ts, der Service Worker fasst die URL nicht an.
export const dynamic = "force-static";

export function GET() {
  return Response.json({ buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? "" });
}
