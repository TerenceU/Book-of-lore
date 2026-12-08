// Manoscritto: Libri → Atti → Capitoli → Scene.
// - ManuscriptView: la pagina di panoramica (parole, stato, nuove parti, ordine, importazione).
// - ManuscriptTree: lo stesso albero, compatto, nella scheda «Manoscritto» dell'elenco a sinistra.

import { useRef, useState, useSyncExternalStore } from 'react'
import { baseName, dirName, safeFileName } from '@shared/links'
import {
  CHILD_LEVELS,
  LEVEL_LABEL,
  Level,
  MANUSCRIPT_FOLDER,
  MsNode,
  STATUSES,
  buildManuscript,
  dayKey,
  scenesInOrder,
  splitManuscript
} from '@shared/manuscript'
import { useVault, vault } from '../store'
import { useWriting, useWritingPrefs } from '../writingStore'
import { FireButton } from './WritingDiary'
import { MenuItem, useDialogs } from './dialogs'
import { readManuscriptFile } from '../manuscriptFile'

export const MANUSCRIPT_TAB = '::manoscritto'

const fmt = (n: number): string => n.toLocaleString('it-IT')

export function manuscriptTree(): MsNode[] {
  const items = [...vault.notes.values()].map((n) => ({ path: n.path, title: n.title, fm: n.fm, body: n.body }))
  return buildManuscript(items, vault.folders)
}

// ---- rami chiusi (condivisi tra panoramica ed elenco) ----

const COLLAPSED_KEY = (): string => `bol-ms-chiusi:${vault.root}`
let collapsed: Set<string> | null = null
let collapsedFor: string | null = null
const collapseListeners = new Set<() => void>()

function getCollapsed(): Set<string> {
  if (!collapsed || collapsedFor !== vault.root) {
    collapsedFor = vault.root
    try {
      collapsed = new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY()) ?? '[]') as string[])
    } catch {
      collapsed = new Set()
    }
  }
  return collapsed
}

function toggleCollapsed(p: string, close?: boolean): void {
  const s = new Set(getCollapsed())
  if (close ?? !s.has(p)) s.add(p)
  else s.delete(p)
  collapsed = s
  try {
    localStorage.setItem(COLLAPSED_KEY(), JSON.stringify([...s]))
  } catch {
    /* solo comodità */
  }
  collapseListeners.forEach((fn) => fn())
}

function useCollapsed(): Set<string> {
  return useSyncExternalStore(
    (fn) => {
      collapseListeners.add(fn)
      return () => collapseListeners.delete(fn)
    },
    getCollapsed
  )
}

// ---- operazioni ----

/** Nome libero in una cartella (per le cartelle: il disco non aggiunge numeri da sé). */
function freeFolderName(parent: string, name: string): string {
  const taken = new Set([...vault.folders].filter((f) => dirName(f) === parent).map((f) => baseName(f).toLowerCase()))
  let n = safeFileName(name) || 'Senza titolo'
  for (let i = 2; taken.has(n.toLowerCase()); i++) n = `${safeFileName(name)} (${i})`
  return n
}

/** Nota cartella di un gruppo (sinossi, ordine, livello): la crea se manca. */
async function ensureGroupNote(g: MsNode, order?: number): Promise<string> {
  if (g.note) return g.note
  const fm: Record<string, unknown> = {}
  if (order != null) fm.ordine = order
  if (g.level && g.level !== 'libro') fm.livello = g.level
  return vault.createNote(g.path, baseName(g.path), undefined, { fm, body: '' })
}

async function setOrder(n: MsNode, order: number): Promise<void> {
  const path = n.kind === 'scene' ? n.path : n.note
  if (!path) {
    await ensureGroupNote(n, order)
    return
  }
  const note = vault.notes.get(path)
  if (note && note.fm.ordine !== order) await vault.save(path, { ...note.fm, ordine: order }, note.body)
}

/** Crea un gruppo (libro, atto, capitolo) con la sua nota cartella. */
async function createGroup(parentPath: string, name: string, level: Level, order: number): Promise<string> {
  const dir = await vault.createFolder(parentPath, freeFolderName(parentPath, name))
  const fm: Record<string, unknown> = { ordine: order }
  if (level !== 'libro') fm.livello = level
  if (baseName(dir) !== name) fm.titolo = name
  await vault.createNote(dir, baseName(dir), undefined, { fm, body: '' })
  return dir
}

function useManuscriptActions(onOpen: (path: string, newTab: boolean) => void) {
  const dialogs = useDialogs()
  const [busy, setBusy] = useState<string | null>(null)

  const run = async (label: string, fn: () => Promise<void>): Promise<void> => {
    setBusy(label)
    try {
      await fn()
    } catch (e) {
      dialogs.toast((e as Error).message)
    } finally {
      setBusy(null)
    }
  }

  const add = async (parent: MsNode | null, siblingsOfRoot: MsNode[], what: Level | 'scena'): Promise<void> => {
    const siblings = parent ? parent.children : siblingsOfRoot
    const label = what === 'scena' ? 'Scena' : LEVEL_LABEL[what]
    const same = what === 'scena' ? siblings.filter((c) => c.kind === 'scene') : siblings.filter((c) => c.level === what)
    const name = (await dialogs.prompt(`Nuov${what === 'scena' ? 'a scena' : 'o ' + label.toLowerCase()}`, `${label} ${same.length + 1}`, 'Crea'))?.trim()
    if (!name) return
    await run('Creo…', async () => {
      if (parent) toggleCollapsed(parent.path, false)
      if (what === 'scena') {
        const p = await vault.createNote(parent!.path, name, undefined, { fm: { ordine: siblings.length + 1, stato: 'bozza' }, body: '' })
        onOpen(p, false)
      } else await createGroup(parent?.path ?? MANUSCRIPT_FOLDER, name, what, siblings.length + 1)
    })
  }

  const move = async (list: MsNode[], i: number, dir: -1 | 1): Promise<void> => {
    const j = i + dir
    if (j < 0 || j >= list.length) return
    const order = [...list]
    ;[order[i], order[j]] = [order[j], order[i]]
    await run('Riordino…', async () => {
      for (let k = 0; k < order.length; k++) await setOrder(order[k], k + 1)
    })
  }

  const rename = async (g: MsNode): Promise<void> => {
    const name = (await dialogs.prompt(`Rinomina ${LEVEL_LABEL[g.level ?? 'capitolo'].toLowerCase()}`, g.name, 'Rinomina'))?.trim()
    if (!name || name === g.name) return
    await run('Rinomino…', async () => {
      if (g.note) await vault.renameNote(g.note, name)
      else await vault.renameFolder(g.path, name)
    })
  }

  const remove = async (n: MsNode): Promise<void> => {
    const what = n.kind === 'scene' ? 'la scena' : `${n.level === 'atto' ? "l'" : 'il '}${LEVEL_LABEL[n.level!].toLowerCase()}`
    const inside = n.kind === 'group' ? ` con tutto quello che contiene (${n.counts.bozza + n.counts.rivista + n.counts.finita} scene, ${fmt(n.words)} parole)` : ''
    const ok = await dialogs.confirm('Elimina', `Eliminare ${what} «${n.name}»${inside}? Va nel cestino, da lì si recupera.`, 'Elimina', true)
    if (ok) await run('Elimino…', () => vault.trash(n.path))
  }

  const renameScene = async (n: MsNode): Promise<void> => {
    const name = (await dialogs.prompt('Rinomina la scena', n.name, 'Rinomina'))?.trim()
    if (name && name !== n.name) await run('Rinomino…', async () => void (await vault.renameNote(n.path, name)))
  }

  const setStatus = async (n: MsNode, stato: string): Promise<void> => {
    const note = vault.notes.get(n.path)
    if (note) await run('Salvo…', () => vault.save(n.path, { ...note.fm, stato }, note.body))
  }

  /** Voci del menu col tasto destro (o tenendo premuto sul telefono). */
  const menuItems = (n: MsNode, rootList: MsNode[]): MenuItem[] => {
    if (n.kind === 'scene')
      return [
        { label: 'Apri in una nuova scheda', action: () => onOpen(n.path, true) },
        { label: 'Rinomina…', action: () => void renameScene(n) },
        { label: '', separator: true },
        ...STATUSES.map((st) => ({ label: `${n.status === st.id ? '● ' : '○ '}${st.label}`, action: () => void setStatus(n, st.id) })),
        { label: '', separator: true },
        { label: 'Elimina…', danger: true, action: () => void remove(n) }
      ]
    return [
      ...CHILD_LEVELS[n.level!].map((w) => ({
        label: w === 'scena' ? 'Nuova scena…' : `Nuovo ${w}…`,
        action: () => void add(n, rootList, w)
      })),
      { label: '', separator: true },
      { label: 'Rinomina…', action: () => void rename(n) },
      { label: 'Sinossi e appunti', action: () => void synopsis(n) },
      { label: '', separator: true },
      { label: 'Elimina…', danger: true, action: () => void remove(n) }
    ]
  }

  const menu = (e: React.MouseEvent, n: MsNode, rootList: MsNode[]): void => {
    e.preventDefault()
    dialogs.menu(e.clientX, e.clientY, menuItems(n, rootList))
  }

  const synopsis = (g: MsNode): Promise<void> => run('Apro…', async () => onOpen(await ensureGroupNote(g, g.order), true))

  const importFile = async (file: File, books: number): Promise<void> => {
    const title = file.name.replace(/\.[^.]+$/, '')
    let chapters
    try {
      const src = await readManuscriptFile(file)
      chapters = splitManuscript(src.text, src.kind, title)
    } catch (e) {
      return dialogs.toast((e as Error).message)
    }
    const sceneCount = chapters.reduce((a, c) => a + c.scenes.length, 0)
    if (!sceneCount) return dialogs.toast("Nel file non c'è testo da importare")
    const ok = await dialogs.confirm(
      'Importa manoscritto',
      `"${file.name}": ${chapters.length} capitoli e ${sceneCount} scene. Diventa un nuovo libro in ${MANUSCRIPT_FOLDER}/, i file esistenti non si toccano.`,
      'Importa'
    )
    if (!ok) return
    await run('Importo…', async () => {
      const book = await createGroup(MANUSCRIPT_FOLDER, title, 'libro', books + 1)
      for (let i = 0; i < chapters.length; i++) {
        const c = chapters[i]
        setBusy(`Importo… capitolo ${i + 1} di ${chapters.length}`)
        const dir = await createGroup(book, c.title, 'capitolo', i + 1)
        for (let j = 0; j < c.scenes.length; j++)
          await vault.createNote(dir, c.scenes[j].title, undefined, { fm: { ordine: j + 1, stato: 'bozza' }, body: c.scenes[j].body })
      }
      dialogs.toast(`Importati ${chapters.length} capitoli e ${sceneCount} scene`)
    })
  }

  return { busy, add, move, rename, synopsis, importFile, menu }
}

/** Pulsante + file nascosto per importare. */
function ImportButton({ onFile, disabled, label }: { onFile: (f: File) => void; disabled: boolean; label: string }): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => input.current?.click()}>
        {label}
      </button>
      <input
        ref={input}
        type="file"
        accept=".docx,.md,.markdown,.txt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) onFile(f)
        }}
      />
    </>
  )
}

// ---- panoramica ----

export function ManuscriptView({ onOpen }: { onOpen: (path: string, newTab: boolean) => void }): React.JSX.Element {
  useVault()
  const stats = useWriting()
  const closed = useCollapsed()
  const tree = manuscriptTree()
  const scenes = scenesInOrder(tree)
  const act = useManuscriptActions(onOpen)

  const total = tree.reduce((a, n) => a + n.words, 0)
  const counts = { bozza: 0, rivista: 0, finita: 0 }
  for (const s of scenes) counts[s.status!]++
  const today = stats.giorni[dayKey(new Date())] ?? 0
  const prefs = useWritingPrefs()

  const renderList = (list: MsNode[]): React.JSX.Element => (
    <ul className="ms-list">
      {list.map((n, i) =>
        n.kind === 'scene' ? (
          <li key={n.path} className="ms-scene" onContextMenu={(e) => act.menu(e, n, tree)}>
            <span className={'ms-dot ' + n.status} title={STATUSES.find((s) => s.id === n.status)?.label} />
            <button type="button" className="ms-name" onClick={(e) => onOpen(n.path, e.ctrlKey || e.metaKey)}>
              {n.name}
            </button>
            <span className="ms-words">{fmt(n.words)}</span>
            <Mover list={list} i={i} move={act.move} />
          </li>
        ) : (
          <li key={n.path} className={'ms-group level-' + n.level}>
            <div className="ms-group-row" onContextMenu={(e) => act.menu(e, n, tree)}>
              <button
                type="button"
                className="ms-toggle"
                aria-expanded={!closed.has(n.path)}
                onClick={() => toggleCollapsed(n.path)}
                title={LEVEL_LABEL[n.level!]}
              >
                <span className="ms-caret">{closed.has(n.path) ? '▸' : '▾'}</span>
                <span className="ms-name">{n.name}</span>
              </button>
              <StatusBar counts={n.counts} />
              <span className="ms-words">{fmt(n.words)}</span>
              <span className="ms-actions">
                <button type="button" title="Sinossi e appunti" onClick={() => act.synopsis(n)}>
                  📝
                </button>
                <button type="button" title="Rinomina" onClick={() => act.rename(n)}>
                  ✎
                </button>
                {CHILD_LEVELS[n.level!].map((w) => (
                  <button key={w} type="button" title={`Nuov${w === 'scena' ? 'a' : 'o'} ${w}`} onClick={() => act.add(n, tree, w)}>
                    + {w}
                  </button>
                ))}
              </span>
              <Mover list={list} i={i} move={act.move} />
            </div>
            {!closed.has(n.path) && n.children.length > 0 && renderList(n.children)}
          </li>
        )
      )}
    </ul>
  )

  return (
    <article className="manuscript">
      <header className="ms-head">
        <h1>📖 Manoscritto</h1>
        <div className="ms-summary">
          <span>
            <b>{fmt(total)}</b> parole
          </span>
          <span>
            <b>{scenes.length}</b> scene
          </span>
          {STATUSES.map((s) => (
            <span key={s.id}>
              <span className={'ms-dot ' + s.id} /> {counts[s.id]} {s.label.toLowerCase()}
            </span>
          ))}
          <span title="Parole scritte oggi">
            Oggi <b>{fmt(today)}</b>
            {prefs.obiettivo > 0 && ` / ${fmt(prefs.obiettivo)}`}
          </span>
          <FireButton />
        </div>
        <div className="ms-buttons">
          <button type="button" className="primary" disabled={!!act.busy} onClick={() => act.add(null, tree, 'libro')}>
            + Nuovo libro
          </button>
          <ImportButton label="Importa manoscritto…" disabled={!!act.busy} onFile={(f) => act.importFile(f, tree.length)} />
          {act.busy && <span className="hint">{act.busy}</span>}
        </div>
      </header>
      {tree.length ? (
        renderList(tree)
      ) : (
        <div className="ms-empty">
          <p>Qui si scrivono i libri del mondo: libri, atti, capitoli e scene.</p>
          <p className="hint">
            Crea il primo libro, oppure importa un manoscritto Word (.docx), Markdown o testo: i capitoli si riconoscono dai
            titoli (stile Titolo in Word, «# …» in Markdown) o dalle righe «Capitolo 1», le scene da «***». Ogni scena
            diventa un file .md nella cartella {MANUSCRIPT_FOLDER}.
          </p>
        </div>
      )}
    </article>
  )
}

function Mover({
  list,
  i,
  move
}: {
  list: MsNode[]
  i: number
  move: (list: MsNode[], i: number, dir: -1 | 1) => Promise<void>
}): React.JSX.Element {
  return (
    <span className="ms-move">
      <button type="button" title="Sposta su" disabled={i === 0} onClick={() => move(list, i, -1)}>
        ↑
      </button>
      <button type="button" title="Sposta giù" disabled={i === list.length - 1} onClick={() => move(list, i, 1)}>
        ↓
      </button>
    </span>
  )
}

function StatusBar({ counts }: { counts: MsNode['counts'] }): React.JSX.Element | null {
  const all = counts.bozza + counts.rivista + counts.finita
  if (!all) return null
  const text = STATUSES.map((s) => `${counts[s.id]} ${s.label.toLowerCase()}`)
  return (
    <span className="ms-bar" title={text.join(' · ')} aria-label={text.join(', ')}>
      {STATUSES.map((s) => (counts[s.id] ? <span key={s.id} className={s.id} style={{ flexGrow: counts[s.id] }} /> : null))}
    </span>
  )
}

// ---- elenco a sinistra ----

const LEVEL_ICON: Record<Level, string> = { libro: '📕', atto: '📖', capitolo: '📂', parte: '📁' }

export function ManuscriptTree({
  activePath,
  onOpen
}: {
  activePath: string | null
  onOpen: (path: string, newTab: boolean) => void
}): React.JSX.Element {
  useVault()
  const closed = useCollapsed()
  const tree = manuscriptTree()
  const act = useManuscriptActions(onOpen)
  const total = tree.reduce((a, n) => a + n.words, 0)

  const rows = (list: MsNode[], depth: number): React.JSX.Element[] =>
    list.flatMap((n) => {
      const pad = { paddingLeft: `${0.6 + depth * 0.9}rem` }
      if (n.kind === 'scene')
        return [
          <li key={n.path}>
            <button
              type="button"
              className={'mst-row scene' + (activePath === n.path ? ' active' : '')}
              style={pad}
              onContextMenu={(e) => act.menu(e, n, tree)}
              onClick={(e) => onOpen(n.path, e.ctrlKey || e.metaKey)}
            >
              <span className="mst-icon">✒</span>
              <span className="mst-name">{n.name}</span>
              <span className="mst-words">{n.words ? fmt(n.words) : ''}</span>
              <span className={'ms-dot ' + n.status} title={STATUSES.find((s) => s.id === n.status)?.label} />
            </button>
          </li>
        ]
      const open = !closed.has(n.path)
      const addScene = CHILD_LEVELS[n.level!].includes('scena')
      return [
        <li key={n.path} className={'mst-group level-' + n.level}>
          <div className="mst-line" onContextMenu={(e) => act.menu(e, n, tree)}>
            <button type="button" className="mst-row" style={pad} aria-expanded={open} onClick={() => toggleCollapsed(n.path)}>
              <span className="mst-caret">{open ? '▾' : '▸'}</span>
              <span className="mst-icon">{LEVEL_ICON[n.level!]}</span>
              <span className="mst-name">{n.name}</span>
              <span className="mst-words">{fmt(n.words)}</span>
            </button>
            {addScene && (
              <button type="button" className="mst-add" title="Nuova scena" onClick={() => act.add(n, tree, 'scena')}>
                +
              </button>
            )}
          </div>
          {open && n.children.length > 0 && <ul>{rows(n.children, depth + 1)}</ul>}
        </li>
      ]
    })

  return (
    <div className="mst">
      <button
        type="button"
        className={'mst-overview' + (activePath === MANUSCRIPT_TAB ? ' active' : '')}
        onClick={() => onOpen(MANUSCRIPT_TAB, false)}
      >
        📖 Panoramica
      </button>
      <ul className="mst-list">
        {rows(tree, 0)}
        {!tree.length && <li className="mst-empty">Ancora nessun libro.</li>}
      </ul>
      <div className="mst-foot">
        <button type="button" disabled={!!act.busy} onClick={() => act.add(null, tree, 'libro')}>
          + Libro
        </button>
        <ImportButton label="Importa…" disabled={!!act.busy} onFile={(f) => act.importFile(f, tree.length)} />
        <span className="mst-total">{act.busy ?? `${fmt(total)} parole`}</span>
      </div>
    </div>
  )
}

