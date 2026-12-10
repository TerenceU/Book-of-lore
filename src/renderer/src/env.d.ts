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

/** Percorso di un file incluso nella build (font per il PDF). */
declare module '*?url' {
  const url: string
  export default url
}

/** Un thread a parte (Web Worker) costruito da Vite. */
declare module '*?worker' {
  const WorkerCtor: new () => Worker
  export default WorkerCtor
}

/** Il carattere Times standard del PDF per pdfmake. */
declare module 'pdfmake/build/standard-fonts/Times.js' {
  import type { TFontContainer } from 'pdfmake/interfaces'
  const container: TFontContainer
  export default container
}
