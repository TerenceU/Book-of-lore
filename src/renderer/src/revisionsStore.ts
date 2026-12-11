// Revisioni delle scene sul disco: cambiare stato lascia la versione di prima in un file a parte
// (Scena-bozza, Scena-rev1…) e continua in un file nuovo (Scena-rev1, Scena-rev2…, Scena-fin).
// Rinominare, spostare ed eliminare una scena agiscono su tutte le sue versioni.

import { dirName } from '@shared/links'
import type { Frontmatter } from '@shared/note'
import { type RevTag, type StatusChoice, baseSceneName, isConflictCopy, nextFrontmatter, nextRev, revLabel, revOf, sceneKeyOf, stepOf, versionName } from '@shared/revisions'
import { type Note, vault } from './store'

/** Tutte le versioni della scena di `path` (lei compresa), dalla prima. */
export function versionsOf(path: string): Note[] {
  const note = vault.notes.get(path)
  if (!note) return []
  const key = sceneKeyOf(note.fm, path)
  if (key.startsWith('file:')) return [note]
  const dir = dirName(path)
  return [...vault.notes.values()]
    .filter((n) => dirName(n.path) === dir && sceneKeyOf(n.fm, n.path) === key && (n.path === path || !isConflictCopy(n.fm, n.title)))
    .sort((a, b) => stepOf(a.fm) - stepOf(b.fm))
}

/** Il nome della scena senza la versione (per le scene con versioni). */
export function sceneBaseName(note: Note): string {
  return typeof note.fm.scena === 'string' ? baseSceneName(note.title) : note.title
}

/** La versione di una scheda, per le scritte («Revisione 2»). */
export const versionLabel = (note: Note): string => revLabel(revOf(note.fm))

/** È la versione viva (l'ultima) della sua scena? */
export function isLatestVersion(path: string): boolean {
  const all = versionsOf(path)
  return !all.length || all[all.length - 1].path === path
}

export interface StatusResult {
  /** La versione viva dopo il cambio (dove continuare a scrivere). */
  path: string
  /** La versione di prima, rinominata (se è cambiato il nome). */
  renamed?: { from: string; to: string }
  /** Il file con la versione di prima, se ne è stato creato uno. */
  archived?: string
  next?: RevTag
}

/**
 * Cambia lo stato della scena viva `path`. Bozza → Revisione 1, Revisione n → n+1, → Finita:
 * la versione di prima resta col suo nome (Scena-bozza, Scena-revN) e si continua in un file nuovo con lo stesso testo.
 */
export async function changeSceneStatus(path: string, choice: StatusChoice): Promise<StatusResult> {
  const note = vault.notes.get(path)
  if (!note) return { path }
  const cur = revOf(note.fm)
  const all = versionsOf(path)
  const maxRev = Math.max(0, ...all.map((v) => revOf(v.fm)).map((t) => (t.stato === 'rivista' ? t.n : 0)))
  const next = nextRev(cur, choice, maxRev)
  if (!next) return { path }

  const versioned = typeof note.fm.scena === 'string'
  const base = sceneBaseName(note)
  const sceneId = versioned ? String(note.fm.scena) : String(note.fm.id ?? crypto.randomUUID())
  // la versione di prima: si segna come parte della scena e prende il suo nome
  const oldFm: Frontmatter = { ...note.fm, scena: sceneId, passo: stepOf(note.fm) }
  if (!oldFm.id) oldFm.id = sceneId
  if (cur.stato === 'rivista') oldFm.revisione = cur.n
  await vault.save(path, oldFm, note.body)
  let oldPath = path
  const oldName = versionName(base, cur)
  if (note.title !== oldName) oldPath = await vault.renameNote(path, oldName)

  const fm = nextFrontmatter(oldFm, sceneId, next, crypto.randomUUID())
  const newPath = await vault.createNote(dirName(oldPath), versionName(base, next), undefined, { fm, body: note.body })
  return { path: newPath, renamed: oldPath !== path ? { from: path, to: oldPath } : undefined, archived: oldPath, next }
}

/** Rinomina la scena: tutte le versioni prendono il nome nuovo (col loro pezzo -bozza, -revN, -fin). */
export async function renameScene(path: string, name: string): Promise<{ from: string; to: string }[]> {
  const note = vault.notes.get(path)
  if (!note) return []
  if (typeof note.fm.scena !== 'string') {
    const np = await vault.renameNote(path, name)
    return np !== path ? [{ from: path, to: np }] : []
  }
  const out: { from: string; to: string }[] = []
  for (const v of versionsOf(path)) {
    const np = await vault.renameNote(v.path, versionName(name, revOf(v.fm)))
    if (np !== v.path) out.push({ from: v.path, to: np })
  }
  return out
}

/** Sposta tutte le versioni della scena in `dest`; restituisce il percorso nuovo di `path`. */
export async function moveScene(path: string, dest: string): Promise<string> {
  let mine = path
  for (const v of versionsOf(path)) {
    const np = await vault.move(v.path, 'note', dest)
    if (v.path === path) mine = np
  }
  return mine
}

/** Manda nel cestino tutte le versioni della scena. */
export async function trashScene(path: string): Promise<void> {
  for (const v of versionsOf(path)) await vault.trash(v.path)
}

