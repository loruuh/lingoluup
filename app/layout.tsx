import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "./providers";
import UpdatePrompt from "@/components/UpdatePrompt";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import InstallButton from "@/components/InstallButton";
import InstallHint from "@/components/InstallHint";
import { FeedbackWidget } from "@/components/FeedbackWidget";
import ThemeToggle from "@/components/ThemeToggle";
import VersionBadge from "@/components/VersionBadge";

export const viewport: Viewport = {
  themeColor: "#DC143C",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "HablaPalabra 🌟 - Spanisch lernen",
  description: "Spanisch lernen mit KI-generierten Beispielsätzen 🌟",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "HablaPalabra 🌟",
  },
  icons: {
    icon: [
      { url: "/icon-192.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
    ],
    // iOS ignoriert SVG als Home-Bildschirm-Icon
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de">
      <body className="antialiased">
        <Providers>
          {children}
          <ServiceWorkerRegister />
          <UpdatePrompt />
          <InstallButton />
          <InstallHint />
          <FeedbackWidget />
          <ThemeToggle />
          <VersionBadge />
        </Providers>
      </body>
    </html>
  );
}
