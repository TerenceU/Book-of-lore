import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { defineConfig } from "electron-vite"
import react from "@vitejs/plugin-react"

const shared = { "@shared": resolve(__dirname, "src/shared") }
const pkg = JSON.parse(readFileSync(resolve(__dirname, "package.json"), "utf8")) as {
  version: string
  bookOfLore: { nativeLevel: number }
}

export default defineConfig({
  main: {
    resolve: { alias: shared }
  },
  preload: {
    resolve: { alias: shared }
  },
  renderer: {
    resolve: { alias: { ...shared, "@renderer": resolve(__dirname, "src/renderer/src") } },
    plugins: [react()],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
      __NATIVE_LEVEL__: JSON.stringify(pkg.bookOfLore.nativeLevel)
    }
  }
})
