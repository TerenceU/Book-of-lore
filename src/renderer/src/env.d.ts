declare module '*.css'

interface ImportMetaEnv {
  readonly VITE_ONEDRIVE_CLIENT_ID?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}

/** Versione dell'app (da package.json, o dal tag nella Action). Solo nella build per Android. */
declare const __APP_VERSION__: string
/** Livello della parte nativa Android: si alza a mano quando cambiano android/ o i plugin Capacitor. */
declare const __NATIVE_LEVEL__: number
