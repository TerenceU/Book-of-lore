// Preferenze del mondo aperto: tutte in un file solo, .bookoflore/preferenze.json, così seguono il mondo
// (su OneDrive, sul telefono, in una copia) invece di restare nel browser di un solo computer.
// Prima stavano in localStorage: la prima volta che un mondo si apre, i valori vecchi che il file
// non ha ancora si copiano dentro (localStorage resta com'è, non si cancella niente).

/** Nome del file in .bookoflore (senza .json). */
export const PREFS_SETTING = 'preferenze'

/** Le preferenze del mondo, una voce per ciascuna. */
export interface WorldPrefs {
  /** Schede aperte nei riquadri. */
  schede: unknown
  /** Già chiesto se rinominare la vecchia cartella «Capitoli» in «Libri». */
  libriChiesto: boolean
  /** Correzione automatica, ortografia, colori dei nomi del Mondo… (Opzioni). */
  editor: unknown
  /** Preferenze di scrittura (obiettivi, timer…). */
  scrittura: unknown
  /** Ultime scelte della finestra «Esporta» (formato, impaginazione, conteggio parole). */
  esporta: unknown
  /** Autore e recapiti per il frontespizio dell'esportazione. */
  autore: string
  recapiti: string
  /** Rami chiusi del manoscritto. */
  manoscrittoChiusi: string[]
  /** Cartelle aperte nell'elenco del Mondo. */
  elencoAperti: string[]
  /** Quale elenco si vede: Mondo o Manoscritto. */
  elenco: 'mondo' | 'manoscritto'
  /** L'elenco segue la scheda aperta. */
  elencoSegue: boolean
  /** Tipi di evento nascosti nella linea del tempo. */
  lineaTempoNascosti: string[]
  /** Traduci: genera da sola le parole che mancano. */
  lingueAutogenera: boolean
}
export type PrefKey = keyof WorldPrefs

type Legacy = { key: (root: string) => string; read: (v: string) => unknown }
const json = (v: string): unknown => JSON.parse(v)
const text = (v: string): unknown => v
const flag = (v: string): unknown => v === '1'

/** Dove stava ogni preferenza prima (chiave di localStorage) e come si legge. */
export const LEGACY: Record<PrefKey, Legacy> = {
  schede: { key: (r) => `bol-tabs:${r}`, read: json },
  libriChiesto: { key: (r) => `bol-libri-chiesto:${r}`, read: (v) => !!v },
  editor: { key: () => 'bol-editor-preferenze', read: json },
  scrittura: { key: () => 'bol-scrittura-preferenze', read: json },
  esporta: { key: () => 'bol-esporta', read: json },
  autore: { key: () => 'bol-autore', read: text },
  recapiti: { key: () => 'bol-recapiti', read: text },
  manoscrittoChiusi: { key: (r) => `bol-ms-chiusi:${r}`, read: json },
  elencoAperti: { key: (r) => `bol-expanded:${r}`, read: json },
  elenco: { key: () => 'bol-elenco', read: text },
  elencoSegue: { key: () => 'bol-elenco-segue', read: flag },
  lineaTempoNascosti: { key: () => 'bol-timeline-hidden', read: json },
  lingueAutogenera: { key: () => 'bol-lingue-autogenera', read: flag }
}

/** Attesa prima di scrivere: un selettore di colore trascinato cambia il valore decine di volte al secondo. */
const WRITE_DELAY = 400

let prefs: Partial<WorldPrefs> = {}
let loadedFor: string | null = null
let writeTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach((fn) => fn())

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Copia in `into` i valori vecchi di localStorage che il file non ha ancora. Dice se ha copiato qualcosa. */
export function migrateLegacy(into: Partial<WorldPrefs>, root: string): boolean {
  let changed = false
  for (const k of Object.keys(LEGACY) as PrefKey[]) {
    if (k in into) continue
    try {
      const raw = localStorage.getItem(LEGACY[k].key(root))
      if (raw === null) continue
      ;(into as Record<string, unknown>)[k] = LEGACY[k].read(raw)
      changed = true
    } catch {
      /* valore vecchio rovinato o localStorage assente: si lascia perdere */
    }
  }
  return changed
}

async function writeNow(): Promise<void> {
  clearTimeout(writeTimer)
  writeTimer = undefined
  if (!loadedFor) return
  try {
    await window.lore.writeSetting(PREFS_SETTING, prefs)
  } catch (e) {
    console.error('Preferenze del mondo non salvate', e)
  }
}

/** Scrive subito quello che aspetta di essere salvato (cambio di mondo, chiusura). */
export function flushWorldPrefs(): Promise<void> {
  return writeTimer === undefined ? Promise.resolve() : writeNow()
}
if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => void flushWorldPrefs())

/** Legge le preferenze del mondo (e porta dentro quelle vecchie). Va fatto prima di mostrare il mondo. */
export async function loadWorldPrefs(root: string): Promise<void> {
  if (loadedFor === root) return
  // a questo punto il mondo aperto è già l'altro: quello che aspettava (si salva chiudendo il mondo)
  // finirebbe nel file sbagliato, quindi si lascia perdere
  clearTimeout(writeTimer)
  writeTimer = undefined
  let data: unknown = null
  try {
    data = await window.lore.readSetting(PREFS_SETTING)
  } catch (e) {
    console.error('Preferenze del mondo non lette', e)
  }
  const next: Partial<WorldPrefs> = isObject(data) ? { ...data } : {}
  const migrated = migrateLegacy(next, root)
  prefs = next
  loadedFor = root
  if (migrated) await writeNow()
  emit()
}

/** Di quale mondo sono le preferenze in memoria (per le prove). */
export const worldPrefsRoot = (): string | null => loadedFor

/** Dimentica le preferenze in memoria (per le prove). */
export function resetWorldPrefs(): void {
  clearTimeout(writeTimer)
  writeTimer = undefined
  prefs = {}
  loadedFor = null
}

export function getPref<K extends PrefKey>(key: K): WorldPrefs[K] | undefined
export function getPref<K extends PrefKey>(key: K, fallback: WorldPrefs[K]): WorldPrefs[K]
export function getPref<K extends PrefKey>(key: K, fallback?: WorldPrefs[K]): WorldPrefs[K] | undefined {
  return key in prefs ? (prefs[key] as WorldPrefs[K]) : fallback
}

export function setPref<K extends PrefKey>(key: K, value: WorldPrefs[K]): void {
  if (prefs[key] === value) return
  prefs = { ...prefs, [key]: value }
  clearTimeout(writeTimer)
  writeTimer = setTimeout(() => void writeNow(), WRITE_DELAY)
  emit()
}

/** Avvisa quando cambiano (anche quando si apre un altro mondo). */
export function onWorldPrefsChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}
