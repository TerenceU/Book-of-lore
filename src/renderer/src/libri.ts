// Mondo ↔ Manoscritto. In Mondo › Libri stanno sinossi e appunti (Libri/<Libro>/<Atto>/<Capitolo>/),
// nel Manoscritto il testo. Le due parti con lo stesso nome sono la stessa cosa vista da due lati.

import { baseName, dirName, safeFileName } from '@shared/links'
import { Level, MANUSCRIPT_FOLDER, MsNode, NamedEntry, buildManuscript, countText, findCounterpart, inManuscript, scenesInOrder } from '@shared/manuscript'
import { TYPE_BY_ID } from '@shared/schema'
import { type Note, isFolderNote, vault } from './store'

const LIBRI = TYPE_BY_ID.get('capitoli')!

/** Parole di ogni scena: una scheda cambiata è un oggetto nuovo, quindi si riconta solo quella. */
const wordCache = new WeakMap<Note, number>()
function wordsOf(n: Note): number {
  let w = wordCache.get(n)
  if (w === undefined) wordCache.set(n, (w = countText(n.body).words))
  return w
}

export function msTree(): MsNode[] {
  const items = [...vault.notes.values()].map((n) => ({
    path: n.path,
    title: n.title,
    fm: n.fm,
    body: n.body,
    words: inManuscript(n.path) ? wordsOf(n) : undefined
  }))
  return buildManuscript(items, vault.folders)
}

export function findMsNode(list: MsNode[], path: string): MsNode | undefined {
  for (const n of list) {
    if (n.path === path) return n
    const c = findMsNode(n.children, path)
    if (c) return c
  }
  return undefined
}

/** Cartella di Libri in uso: quella nuova, o la vecchia «Capitoli» se c'è ancora. */
export function libriRoot(): string {
  const names = [LIBRI.folder, ...(LIBRI.legacyFolders ?? [])]
  for (const n of names) for (const f of vault.folders) if (!dirName(f) && f.toLowerCase() === n.toLowerCase()) return f
  return LIBRI.folder
}

export function inLibri(path: string): boolean {
  return path.toLowerCase().startsWith(libriRoot().toLowerCase() + '/')
}

/** Nome libero in una cartella (per le cartelle: il disco non aggiunge numeri da sé). */
export function freeFolderName(parent: string, name: string): string {
  const taken = new Set([...vault.folders].filter((f) => dirName(f) === parent).map((f) => baseName(f).toLowerCase()))
  let n = safeFileName(name) || 'Senza titolo'
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${safeFileName(name)} (${i})`
  return n
}

/** Crea nel manoscritto un gruppo (libro, atto, capitolo) con la sua nota cartella. */
export async function createGroup(parentPath: string, name: string, level: Level, order: number): Promise<string> {
  const dir = await vault.createFolder(parentPath, freeFolderName(parentPath, name))
  const fm: Record<string, unknown> = { ordine: order }
  if (level !== 'libro') fm.livello = level
  if (baseName(dir) !== name) fm.titolo = name
  await vault.createNote(dir, baseName(dir), undefined, { fm, body: '' })
  return dir
}

// ---- lato Mondo ----

interface MondoEntry extends NamedEntry {
  kind: 'folder' | 'note'
  /** Scheda da aprire: la nota stessa, o la nota cartella. */
  note?: string
}

/** Cartelle e schede dentro Libri, con i nomi dei figli diretti. */
function mondoEntries(): MondoEntry[] {
  const root = libriRoot().toLowerCase() + '/'
  const byPath = new Map<string, MondoEntry>()
  for (const f of vault.folders)
    if (f.toLowerCase().startsWith(root)) byPath.set(f, { path: f, name: baseName(f), children: [], kind: 'folder' })
  for (const n of vault.notes.values()) {
    if (!n.path.toLowerCase().startsWith(root)) continue
    if (isFolderNote(n.path)) {
      const e = byPath.get(dirName(n.path))
      if (e) {
        e.note = n.path
        e.name = n.title
      }
    } else byPath.set(n.path, { path: n.path, name: n.title, children: [], kind: 'note', note: n.path })
  }
  for (const e of byPath.values()) byPath.get(dirName(e.path))?.children.push(e.name)
  return [...byPath.values()]
}

const childNames = (g: MsNode): string[] => g.children.filter((c) => c.kind === 'group').map((c) => c.name)

/** Cartella in Mondo che corrisponde a un gruppo del manoscritto (la crea se manca). */
async function mondoFolderFor(g: MsNode, tree: MsNode[]): Promise<string> {
  const e = findCounterpart(g.name, childNames(g), mondoEntries())
  if (e?.kind === 'folder') return e.path
  if (e?.kind === 'note') return dirName(await vault.makeFolderNote(e.path))
  const parent = findMsNode(tree, dirName(g.path))
  const parentDir = parent ? await mondoFolderFor(parent, tree) : libriRoot()
  return vault.createFolder(parentDir, freeFolderName(parentDir, g.name))
}

/**
 * Sinossi e appunti di un libro, atto o capitolo del manoscritto: la scheda con lo stesso nome in Mondo › Libri.
 * Se non c'è la crea, nello stesso posto dell'albero. Restituisce il percorso da aprire.
 */
export async function openMondoNotes(g: MsNode): Promise<string> {
  const tree = msTree()
  const e = findCounterpart(g.name, childNames(g), mondoEntries())
  if (e?.note) return e.note
  const dir = e?.kind === 'folder' ? e.path : await mondoFolderFor(g, tree)
  const name = baseName(dir)
  return vault.createNote(dir, name, LIBRI, name !== g.name ? { fm: { titolo: g.name } } : undefined)
}

// ---- da Mondo al manoscritto ----

/**
 * Libro, atti e capitolo del manoscritto per una scheda o cartella di Mondo › Libri
 * (Libri/<Libro>/…/<Capitolo>): usa quelli che ci sono già, crea i mancanti.
 */
export async function generateInManuscript(mondoPath: string): Promise<{ path: string; created: boolean } | null> {
  const entries = mondoEntries()
  const byPath = new Map(entries.map((e) => [e.path, e]))
  // la catena dal libro alla parte scelta
  const target = isFolderNote(mondoPath) ? dirName(mondoPath) : mondoPath
  const chain: MondoEntry[] = []
  for (let p = target; p && p.toLowerCase() !== libriRoot().toLowerCase(); p = dirName(p)) {
    const e = byPath.get(p)
    if (!e) return null
    chain.unshift(e)
  }
  if (chain.length < 2) return null

  let parentPath = MANUSCRIPT_FOLDER
  let created = false
  for (let i = 0; i < chain.length; i++) {
    const tree = msTree()
    const siblings = parentPath === MANUSCRIPT_FOLDER ? tree : (findMsNode(tree, parentPath)?.children ?? [])
    const groups = siblings.filter((s) => s.kind === 'group').map((s) => ({ ...s, children: childNames(s) }))
    const found = findCounterpart(chain[i].name, chain[i].children, groups)
    if (found) parentPath = found.path
    else {
      const level: Level = i === 0 ? 'libro' : i === chain.length - 1 ? 'capitolo' : 'atto'
      parentPath = await createGroup(parentPath, chain[i].name, level, siblings.length + 1)
      created = true
    }
  }
  return { path: parentPath, created }
}

/** Parte del manoscritto corrispondente a una scheda di Mondo › Libri, se c'è già. */
export function manuscriptFor(mondoPath: string): MsNode | undefined {
  const target = isFolderNote(mondoPath) ? dirName(mondoPath) : mondoPath
  const e = mondoEntries().find((x) => x.path === target)
  if (!e) return undefined
  const all: MsNode[] = []
  const walk = (l: MsNode[]): void => l.forEach((n) => n.kind === 'group' && (all.push(n), walk(n.children)))
  walk(msTree())
  const found = findCounterpart(e.name, [], all.map((n) => ({ path: n.path, name: n.name, children: childNames(n) })))
  return found && all.find((n) => n.path === found.path)
}

/** Prima scena di un gruppo (o una nuova, se non ne ha). */
export async function firstSceneOf(groupPath: string): Promise<string> {
  const g = findMsNode(msTree(), groupPath)
  const first = g && scenesInOrder(g.children)[0]
  if (first) return first.path
  return vault.createNote(groupPath, 'Scena 1', undefined, { fm: { ordine: 1, stato: 'bozza' }, body: '' })
}
