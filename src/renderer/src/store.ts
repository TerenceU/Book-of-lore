// Stato del mondo aperto: tutte le schede in memoria, indice dei collegamenti, operazioni sui file.

import { useSyncExternalStore } from 'react'
import type { VaultEvent, VaultScan } from '@shared/api'
import { Frontmatter, parseNote, serializeNote } from '@shared/note'
import {
  LinkResolver,
  WikiLink,
  baseName,
  dirName,
  linksInText,
  linksInValue,
  replaceLinks,
  replaceLinksInValue,
  safeFileName,
  stripMd
} from '@shared/links'
import { TypeDef, typeOf } from '@shared/schema'
import { Segment, fold, markdownToText, snippet } from '@shared/search'

export interface Note {
  path: string
  text: string
  fm: Frontmatter
  body: string
  fmError?: string
  rawFm?: string
  title: string
  type?: TypeDef
  mtime: number
}

export interface LinkRef {
  from: string
  /** Chiave del frontmatter, oppure "" se il collegamento è nel testo. */
  key: string
}

function makeNote(path: string, text: string, mtime: number): Note {
  const p = parseNote(text)
  const titolo = typeof p.frontmatter.titolo === 'string' ? p.frontmatter.titolo : ''
  return {
    path,
    text,
    fm: p.frontmatter,
    body: p.body,
    fmError: p.frontmatterError,
    rawFm: p.rawFrontmatter,
    title: titolo || baseName(path),
    type: typeOf(path, p.frontmatter.tipo),
    mtime
  }
}

/** Una nota cartella ha lo stesso nome della cartella che la contiene. */
export function isFolderNote(path: string): boolean {
  const parts = stripMd(path).split('/')
  return parts.length >= 2 && parts[parts.length - 1] === parts[parts.length - 2]
}

class Vault {
  root: string | null = null
  notes = new Map<string, Note>()
  folders = new Set<string>()
  version = 0
  error: string | null = null
  /** Percorsi spostati o rinominati dall'app: vecchio → nuovo (servono alle schede aperte). */
  moved = new Map<string, string>()

  /** Dove si trova adesso una scheda che stava in `path`, se è stata spostata. */
  currentPath(path: string): string | undefined {
    let p = path
    for (let i = 0; i < 20 && !this.notes.has(p); i++) {
      const n = this.moved.get(p)
      if (!n) return undefined
      p = n
    }
    return this.notes.has(p) ? p : undefined
  }
  private listeners = new Set<() => void>()
  private cache: { version: number; resolver: LinkResolver; incoming: Map<string, LinkRef[]> } | null = null

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  changed(): void {
    this.version++
    for (const fn of this.listeners) fn()
  }

  load(scan: VaultScan): void {
    this.root = scan.root
    this.notes = new Map(scan.files.map((f) => [f.path, makeNote(f.path, f.text, f.mtime)]))
    this.folders = new Set(scan.folders)
    this.changed()
  }

  close(): void {
    this.root = null
    this.notes.clear()
    this.folders.clear()
    this.changed()
  }

  apply(e: VaultEvent): void {
    if (e.kind === 'add' || e.kind === 'change') {
      const old = this.notes.get(e.path)
      if (old && old.text === e.text) return
      this.notes.set(e.path, makeNote(e.path, e.text, e.mtime))
      this.addParents(e.path)
    } else if (e.kind === 'unlink') {
      if (!this.notes.delete(e.path)) return
    } else if (e.kind === 'addDir') {
      if (this.folders.has(e.path)) return
      this.folders.add(e.path)
      this.addParents(e.path + '/x')
    } else if (e.kind === 'unlinkDir') {
      for (const f of [...this.folders]) if (f === e.path || f.startsWith(e.path + '/')) this.folders.delete(f)
      for (const p of [...this.notes.keys()]) if (p.startsWith(e.path + '/')) this.notes.delete(p)
    }
    this.changed()
  }

  private addParents(path: string): void {
    let d = dirName(path)
    while (d) {
      this.folders.add(d)
      d = dirName(d)
    }
  }

  // ---- collegamenti ----

  private index(): NonNullable<Vault['cache']> {
    if (this.cache?.version === this.version) return this.cache
    const resolver = new LinkResolver(this.notes.keys())
    const incoming = new Map<string, LinkRef[]>()
    const add = (target: string | undefined, ref: LinkRef): void => {
      if (!target || target === ref.from) return
      const list = incoming.get(target) ?? []
      if (!list.some((r) => r.from === ref.from && r.key === ref.key)) list.push(ref)
      incoming.set(target, list)
    }
    for (const n of this.notes.values()) {
      for (const [k, v] of Object.entries(n.fm))
        for (const l of linksInValue(v)) add(resolver.resolve(l.target), { from: n.path, key: k })
      for (const l of linksInText(n.body)) add(resolver.resolve(l.target), { from: n.path, key: '' })
    }
    this.cache = { version: this.version, resolver, incoming }
    return this.cache
  }

  resolve(target: string): Note | undefined {
    const p = this.index().resolver.resolve(target)
    return p ? this.notes.get(p) : undefined
  }

  linkTextFor(path: string): string {
    return this.index().resolver.linkTextFor(path)
  }

  incoming(path: string): LinkRef[] {
    return this.index().incoming.get(path) ?? []
  }

  /** Le righe del testo di `from` in cui si cita `target`, come testo semplice con il nome evidenziato. */
  mentions(from: string, target: string): Segment[][] {
    const n = this.notes.get(from)
    if (!n) return []
    const out: Segment[][] = []
    for (const line of n.body.split('\n')) {
      const hits = linksInText(line).filter((l) => this.index().resolver.resolve(l.target) === target)
      if (!hits.length) continue
      const names = hits.map((l) => fold(l.alias ?? baseName(l.target)))
      out.push(snippet(markdownToText(line), names, 200))
      if (out.length >= 3) break
    }
    return out
  }

  byId(id: string): Note | undefined {
    for (const n of this.notes.values()) if (n.fm.id === id) return n
    return undefined
  }

  // ---- scrittura ----

  /** Aggiorna una scheda in memoria e su disco. */
  async save(path: string, fm: Frontmatter, body: string): Promise<void> {
    const old = this.notes.get(path)
    const text = serializeNote(fm, body, old?.fmError ? old.rawFm : undefined)
    if (old && old.text === text) return
    this.notes.set(path, makeNote(path, text, Date.now()))
    this.changed()
    await window.lore.write(path, text)
  }

  /** Crea una scheda nuova nella cartella indicata. */
  async createNote(folder: string, name: string, type?: TypeDef, extra?: { fm?: Frontmatter; body?: string }): Promise<string> {
    const fm: Frontmatter = { id: crypto.randomUUID(), ...extra?.fm }
    if (type) fm.tipo = type.id
    const body = extra?.body ?? (type?.sections ?? []).map((s) => `## ${s}\n`).join('\n')
    const clean = safeFileName(name)
    if (clean !== name.trim()) fm.titolo = name.trim()
    const text = serializeNote(fm, body)
    const path = await window.lore.create(`${folder ? folder + '/' : ''}${clean}.md`, text)
    this.notes.set(path, makeNote(path, text, Date.now()))
    this.addParents(path)
    this.changed()
    return path
  }

  async createFolder(parent: string, name: string): Promise<string> {
    const path = `${parent ? parent + '/' : ''}${safeFileName(name)}`
    await window.lore.mkdir(path)
    this.folders.add(path)
    this.addParents(path + '/x')
    this.changed()
    return path
  }

  /**
   * Rinomina una scheda e aggiorna tutti i collegamenti che la raggiungono.
   * Se è una nota cartella rinomina anche la cartella. Restituisce il nuovo percorso.
   */
  async renameNote(path: string, newTitle: string): Promise<string> {
    const note = this.notes.get(path)
    if (!note) return path
    const clean = safeFileName(newTitle)
    const folderNote = isFolderNote(path)
    let newPath: string
    if (folderNote) {
      const oldDir = dirName(path)
      const newDir = `${dirName(oldDir) ? dirName(oldDir) + '/' : ''}${clean}`
      newPath = `${newDir}/${clean}.md`
      if (newPath === path) return path
      await this.renameFolderRaw(oldDir, newDir, [[path, `${newDir}/${clean}.md`]])
    } else {
      newPath = `${dirName(path) ? dirName(path) + '/' : ''}${clean}.md`
      if (newPath.toLowerCase() !== path.toLowerCase() && this.notes.has(newPath))
        throw new Error(`Esiste già una scheda "${clean}" in questa cartella`)
      if (newPath !== path) await this.renameFolderRaw(null, null, [[path, newPath]])
    }
    // titolo esatto se il nome del file ha dovuto cambiarlo
    const n = this.notes.get(newPath)!
    const fm = { ...n.fm }
    if (clean !== newTitle.trim()) fm.titolo = newTitle.trim()
    else delete fm.titolo
    await this.save(newPath, fm, n.body)
    return newPath
  }

  /** Rinomina una cartella (con tutto il contenuto) aggiornando i collegamenti. */
  async renameFolder(oldDir: string, newName: string): Promise<string> {
    const clean = safeFileName(newName)
    const newDir = `${dirName(oldDir) ? dirName(oldDir) + '/' : ''}${clean}`
    if (newDir === oldDir) return oldDir
    // la nota cartella segue il nome della cartella
    const fn = `${oldDir}/${baseName(oldDir)}.md`
    const extra: [string, string][] = this.notes.has(fn) ? [[fn, `${newDir}/${clean}.md`]] : []
    await this.renameFolderRaw(oldDir, newDir, extra)
    return newDir
  }

  /**
   * Sposta file/cartelle su disco e riscrive i collegamenti.
   * `renames` sono coppie [vecchio, nuovo] di schede, già comprese nello spostamento della cartella.
   */
  private async renameFolderRaw(oldDir: string | null, newDir: string | null, renames: [string, string][]): Promise<void> {
    const before = this.index().resolver
    // mappa completa vecchio percorso → nuovo
    const moves = new Map<string, string>()
    if (oldDir && newDir)
      for (const p of this.notes.keys()) if (p.startsWith(oldDir + '/')) moves.set(p, newDir + p.slice(oldDir.length))
    // file da rinominare dentro la cartella (es. nota cartella) o fuori
    for (const [a, b] of renames) moves.set(a, b)

    if (oldDir && newDir) {
      await window.lore.move(oldDir, newDir)
      for (const [a, b] of renames) {
        const moved = newDir + a.slice(oldDir.length)
        if (moved !== b) await window.lore.move(moved, b)
      }
    } else for (const [a, b] of renames) await window.lore.move(a, b)

    // aggiorna memoria
    for (const [a, b] of moves) this.moved.set(a, b)
    for (const [a, b] of moves) {
      const n = this.notes.get(a)
      if (!n) continue
      this.notes.delete(a)
      this.notes.set(b, makeNote(b, n.text, n.mtime))
    }
    if (oldDir && newDir) {
      for (const f of [...this.folders])
        if (f === oldDir || f.startsWith(oldDir + '/')) {
          this.folders.delete(f)
          this.folders.add(newDir + f.slice(oldDir.length))
        }
    }
    this.cache = null
    const after = new LinkResolver(this.notes.keys())

    // riscrive i collegamenti che puntavano ai percorsi spostati
    const fix = (l: WikiLink): WikiLink | undefined => {
      const target = before.resolve(l.target)
      if (!target || !moves.has(target)) return undefined
      const np = moves.get(target)!
      const text = after.linkTextFor(np)
      if (after.resolve(l.target) === np) return undefined
      return { ...l, target: text }
    }
    const writes: Promise<unknown>[] = []
    for (const n of [...this.notes.values()]) {
      const body = replaceLinks(n.body, fix)
      const fm = replaceLinksInValue(n.fm, fix) as Frontmatter
      if (body !== n.body || JSON.stringify(fm) !== JSON.stringify(n.fm)) {
        const text = serializeNote(fm, body, n.fmError ? n.rawFm : undefined)
        this.notes.set(n.path, makeNote(n.path, text, Date.now()))
        writes.push(window.lore.write(n.path, text))
      }
    }
    this.changed()
    await Promise.all(writes)
  }

  /**
   * Sposta una scheda o una cartella dentro `dest` (cartella, '' = radice), aggiornando i collegamenti.
   * Restituisce il nuovo percorso.
   */
  async move(path: string, kind: 'note' | 'folder', dest: string): Promise<string> {
    const join = (d: string, name: string): string => (d ? `${d}/${name}` : name)
    if (kind === 'folder') {
      if (dest === path || dest.startsWith(path + '/')) throw new Error('Non si può spostare una cartella dentro sé stessa')
      const nd = join(dest, baseName(path))
      if (nd === path) return path
      if (this.folders.has(nd)) throw new Error(`In "${dest || 'radice'}" esiste già una cartella "${baseName(path)}"`)
      await this.renameFolderRaw(path, nd, [])
      this.addParents(nd + '/x')
      this.changed()
      return nd
    }
    const np = join(dest, `${baseName(path)}.md`)
    if (np === path) return path
    if (this.notes.has(np)) throw new Error(`In "${dest || 'radice'}" esiste già una scheda "${baseName(path)}"`)
    await this.renameFolderRaw(null, null, [[path, np]])
    this.addParents(np)
    this.changed()
    return np
  }

  async trash(path: string): Promise<void> {
    await window.lore.trash(path)
    if (this.notes.delete(path)) return this.changed()
    for (const f of [...this.folders]) if (f === path || f.startsWith(path + '/')) this.folders.delete(f)
    for (const p of [...this.notes.keys()]) if (p.startsWith(path + '/')) this.notes.delete(p)
    this.changed()
  }

  /** Converte una scheda in nota cartella, così può avere figli. */
  async makeFolderNote(path: string): Promise<string> {
    if (isFolderNote(path)) return path
    const name = baseName(path)
    const dir = `${dirName(path) ? dirName(path) + '/' : ''}${name}`
    const np = `${dir}/${name}.md`
    if (this.notes.has(np)) throw new Error('Esiste già una cartella con questo nome')
    await this.renameFolderRaw(null, null, [[path, np]])
    this.folders.add(dir)
    this.changed()
    return np
  }
}

export const vault = new Vault()

/** La cartella di una categoria del Mondo: quella che c'è già (anche col nome vecchio), o quella nuova. */
export function typeFolder(type: TypeDef): string {
  const names = [type.folder, ...(type.legacyFolders ?? [])].map((n) => n.toLowerCase())
  for (const n of names) for (const f of vault.folders) if (!f.includes('/') && f.toLowerCase() === n) return f
  return type.folder
}

export function useVault(): number {
  return useSyncExternalStore(vault.subscribe, () => vault.version)
}

