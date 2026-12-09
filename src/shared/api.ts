// Contratto tra il processo principale (file system) e l'interfaccia.

export interface VaultFile {
  /** Percorso relativo alla cartella del mondo, con "/" come separatore. */
  path: string
  text: string
  mtime: number
}

export interface VaultScan {
  root: string
  files: VaultFile[]
  /** Tutte le cartelle, anche vuote. */
  folders: string[]
}

export type VaultEvent =
  | { kind: 'add' | 'change'; path: string; text: string; mtime: number }
  | { kind: 'unlink'; path: string }
  | { kind: 'addDir' | 'unlinkDir'; path: string }

export interface ImportReport {
  root: string
  files: number
  warnings: string[]
  counts: Record<string, number>
}

/** A che punto sono gli aggiornamenti dell'app. */
export type UpdateState =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'none' }
  | { state: 'downloading'; version?: string; percent?: number }
  /** Scaricato: si usa riavviando (o da solo alla prossima apertura). */
  | { state: 'ready'; version: string }
  /** Telefono: serve installare un APK nuovo. */
  | { state: 'apk'; version: string }
  | { state: 'error'; message: string }
  /** Questa copia non si aggiorna da sola (portatile, sviluppo). */
  | { state: 'manual'; message: string }

export interface Updates {
  status(): Promise<UpdateState>
  /** Cerca subito un aggiornamento (e lo scarica, se c'è). */
  check(): Promise<UpdateState>
  /** Riavvia con l'aggiornamento scaricato, o apre il download dell'APK. */
  install(): Promise<void>
  onStatus(cb: (s: UpdateState) => void): () => void
}

export interface LoreApi {
  /** Dove gira l'app: sul PC (file locali) o sul telefono (file su OneDrive). */
  platform?: 'desktop' | 'android'
  updates?: Updates
  /** Incolla nel punto in cui si sta scrivendo (solo PC). */
  paste?(): Promise<void>
  /** Scollega l'account (solo telefono). */
  logout?(): Promise<void>
  /** Cartella aperta all'avvio (l'ultima usata), se esiste ancora. */
  current(): Promise<string | null>
  /** Sceglie una cartella con la finestra di sistema e la apre. */
  choose(): Promise<string | null>
  open(root: string): Promise<VaultScan>
  recent(): Promise<string[]>
  write(path: string, text: string): Promise<number>
  /** Crea un file nuovo; se il nome esiste aggiunge un numero. Restituisce il percorso usato. */
  create(path: string, text: string): Promise<string>
  mkdir(path: string): Promise<void>
  /** Sposta o rinomina un file o una cartella. */
  move(from: string, to: string): Promise<void>
  /** Sposta nel cestino di sistema. */
  trash(path: string): Promise<void>
  reveal(path: string): Promise<void>
  /** Importa un'esportazione di Fantasia Archive in una cartella nuova. */
  importFa(): Promise<ImportReport | null>
  /** Impostazioni del mondo in .bookoflore/<nome>.json (null se non esiste). */
  /**
   * Salva un file esportato (es. .docx). Sul PC chiede dove (proponendo <mondo>/Esportazioni),
   * sul telefono lo mette in Esportazioni dentro il mondo su OneDrive. Restituisce dove è finito, o null se annullato.
   */
  saveExport(name: string, data: ArrayBuffer): Promise<string | null>
  /** Mostra un file esportato nella sua cartella (solo PC). */
  showExport?(absPath: string): Promise<void>
  /** File di servizio dentro .bookoflore (per ora le versioni delle scene): nomi dei file di una cartella. */
  listAux(dir: string): Promise<string[]>
  /** Testo di un file di servizio, o null se non c'è. */
  readAux(path: string): Promise<string | null>
  writeAux(path: string, text: string): Promise<void>
  /** Cancella un file di servizio (una versione vecchia). */
  deleteAux(path: string): Promise<void>
  /**
   * Esportazione automatica (solo PC): scrive senza chiedere nella cartella `dir` (assoluta),
   * o in <mondo>/Esportazioni se è null. Restituisce il percorso completo.
   */
  writeExport?(dir: string | null, name: string, data: ArrayBuffer): Promise<string>
  /** Sceglie la cartella per l'esportazione automatica (solo PC). */
  chooseExportDir?(): Promise<string | null>
  readSetting(name: string): Promise<unknown>
  writeSetting(name: string, data: unknown): Promise<void>
  onEvent(cb: (e: VaultEvent) => void): () => void
}

declare global {
  interface Window {
    lore: LoreApi
  }
}
