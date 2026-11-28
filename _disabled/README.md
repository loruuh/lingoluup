# Deaktivierte API-Routen

Diese Routen liegen bewusst **außerhalb von `app/`**, damit Next.js sie nicht baut.
Unter `app/api/*.DISABLED/` waren sie trotz des Namens live erreichbare, nicht
authentifizierte POST-Endpunkte (Anthropic- bzw. Google-TTS-Key auf Serverseite).

Nicht wieder nach `app/` verschieben, ohne vorher Authentifizierung und Rate-Limit einzubauen.
Der Ordner ist in `tsconfig.json` ausgeschlossen.
