// Versioni delle scene: si fanno da sole mentre si scrive, o a mano con un nome.
// - Al primo salvataggio dopo l'apertura della scena: il testo com'era prima (se non è già l'ultima versione).
// - Poi, scrivendo, una ogni 10 minuti.
// Le vecchie si sfoltiscono (vedi versionsToPrune); quelle con un nome restano.

import { parseNote } from '@shared/note'
import { AUTO_EVERY_MS, VersionInfo, parseVersions, versionDir, versionFileName, versionsToPrune } from '@shared/versions'

export type { VersionInfo } from '@shared/versions'

interface Snap {
  time: number
  text: string
}

/** Ultima versione nota per ogni scena (id). */
const last = new Map<string, Snap | null>()
/** Scene già salvate almeno una volta da quando sono state aperte. */
const started = new Set<string>()
/** Scene già sfoltite in questa sessione dell'app. */
const pruned = new Set<string>()
/** Un lavoro alla volta per scena, così le versioni non si accavallano. */
const queues = new Map<string, Promise<unknown>>()
const listeners = new Set<(id: string) => void>()

function queued<T>(id: string, job: () => Promise<T>): Promise<T> {
  const run = (queues.get(id) ?? Promise.resolve()).then(job, job)
  queues.set(
    id,
    run.catch(() => undefined)
  )
  return run
}

export async function listVersions(id: string): Promise<VersionInfo[]> {
  return parseVersions(await window.lore.listAux(versionDir(id)))
}

/** Il testo completo (con il frontmatter) di una versione. */
export async function readVersion(id: string, v: VersionInfo): Promise<string | null> {
  return window.lore.readAux(`${versionDir(id)}/${v.file}`)
}

/** Il testo della scena dentro una versione (senza il frontmatter). */
export const versionBody = (text: string): string => parseNote(text).body

async function latest(id: string): Promise<Snap | null> {
  if (last.has(id)) return last.get(id)!
  const list = await listVersions(id)
  const text = list.length ? await readVersion(id, list[0]) : null
  const snap = list.length && text != null ? { time: list[0].time, text } : null
  last.set(id, snap)
  return snap
}

async function write(id: string, text: string, label?: string): Promise<VersionInfo> {
  const time = Date.now()
  const file = versionFileName(time, label)
  await window.lore.writeAux(`${versionDir(id)}/${file}`, text)
  last.set(id, { time, text })
  for (const l of listeners) l(id)
  if (!pruned.has(id)) {
    pruned.add(id)
    void prune(id)
  }
  return { file, time, ...(label ? { label } : {}) }
}

async function prune(id: string): Promise<void> {
  try {
    for (const v of versionsToPrune(await listVersions(id), Date.now())) await window.lore.deleteAux(`${versionDir(id)}/${v.file}`)
  } catch (e) {
    console.warn('Pulizia delle versioni', e)
  }
}

/** La scena è appena stata aperta: il prossimo salvataggio conserva prima il testo di adesso. */
export function beginSession(id: string): void {
  started.delete(id)
}

/**
 * Da chiamare dopo ogni salvataggio della scena. `before` è il testo del file all'apertura,
 * `now` quello appena salvato. Non lancia mai: se non riesce (senza rete…) riprova al prossimo salvataggio.
 */
export function afterSave(id: string, before: string, now: string): Promise<void> {
  return queued(id, async () => {
    try {
      const snap = await latest(id)
      if (!started.has(id)) {
        if (!snap || snap.text !== before) await write(id, before)
        started.add(id)
        return
      }
      if (snap && Date.now() - snap.time >= AUTO_EVERY_MS && snap.text !== now) await write(id, now)
      else if (!snap) await write(id, now)
    } catch (e) {
      console.warn('Versione della scena non salvata', e)
    }
  })
}

/** Una versione fatta a mano, con un nome facoltativo. */
export function saveVersionNow(id: string, text: string, label?: string): Promise<VersionInfo> {
  return queued(id, () => write(id, text, label))
}

/** Avvisa quando una scena ha una versione nuova (per aggiornare l'elenco aperto). */
export function onVersions(fn: (id: string) => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
