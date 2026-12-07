// Interfaccia per l'app Android (Capacitor): stessa interfaccia, punto d'ingresso diverso
// (main.mobile.tsx, che usa OneDrive al posto del file system del PC).
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Sostituisce l'ingresso e allarga la Content-Security-Policy ai server di Microsoft. */
function mobileHtml(): Plugin {
  const connect = [
    "'self'",
    'https://login.microsoftonline.com',
    'https://graph.microsoft.com',
    'https://*.1drv.com',
    'https://*.livefilestore.com',
    'https://*.sharepoint.com',
    'https://*.onedrive.com'
  ].join(' ')
  return {
    name: 'book-of-lore-mobile-html',
    transformIndexHtml(html) {
      return html
        .replace('/src/main.tsx', '/src/main.mobile.tsx')
        .replace("font-src 'self' data:", `font-src 'self' data:; connect-src ${connect}`)
    }
  }
}

export default defineConfig({
  root: resolve(__dirname, 'src/renderer'),
  base: './',
  resolve: {
    alias: {
      '@shared': resolve(__dirname, 'src/shared'),
      '@renderer': resolve(__dirname, 'src/renderer/src')
    }
  },
  plugins: [react(), mobileHtml()],
  build: {
    outDir: resolve(__dirname, 'out/mobile'),
    emptyOutDir: true
  }
})
