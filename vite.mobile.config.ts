// Interfaccia per l'app Android (Capacitor): stessa interfaccia, punto d'ingresso diverso
// (main.mobile.tsx, che usa OneDrive al posto del file system del PC).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(
  readFileSync(resolve(__dirname, "package.json"), "utf8"),
) as {
  version: string;
  bookOfLore: { nativeLevel: number };
};

/** Sostituisce l'ingresso e allarga la Content-Security-Policy ai servizi in rete (Microsoft, GitHub, Wikizionario). */
function mobileHtml(): Plugin {
  const connect = [
    "'self'",
    "https://login.microsoftonline.com",
    "https://graph.microsoft.com",
    "https://api.github.com",
    "https://github.com",
    "https://objects.githubusercontent.com",
    "https://release-assets.githubusercontent.com",
    "https://*.1drv.com",
    "https://*.livefilestore.com",
    "https://*.sharepoint.com",
    "https://*.onedrive.com",
    "https://it.wiktionary.org",
  ].join(" ");
  return {
    name: "book-of-lore-mobile-html",
    // order pre: va fatto prima che Vite legga gli script, sennò entra main.tsx (quello del PC)
    transformIndexHtml: {
      order: "pre",
      handler: (html) =>
        html
          .replace("/src/main.tsx", "/src/main.mobile.tsx")
          .replace(
            "connect-src 'self' https://it.wiktionary.org",
            `connect-src ${connect}`,
          ),
    },
  };
}

export default defineConfig({
  root: resolve(__dirname, "src/renderer"),
  base: "./",
  resolve: {
    alias: {
      "@shared": resolve(__dirname, "src/shared"),
      "@renderer": resolve(__dirname, "src/renderer/src"),
    },
  },
  plugins: [react(), mobileHtml()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __NATIVE_LEVEL__: JSON.stringify(pkg.bookOfLore.nativeLevel),
  },
  build: {
    outDir: resolve(__dirname, "out/mobile"),
    emptyOutDir: true,
  },
});
