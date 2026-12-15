// Manoscritto: Libri → Atti → Capitoli → Scene.
// - ManuscriptView: la pagina di panoramica (parole, stato, nuove parti, ordine, importazione).
// - ManuscriptTree: lo stesso albero, compatto, nella scheda «Manoscritto» dell'elenco a sinistra.

import { useRef, useState, useSyncExternalStore } from 'react'
import { baseName, dirName } from '@shared/links'
import {
  CHILD_LEVELS,
  LEVEL_LABEL,
  Level,
  MANUSCRIPT_FOLDER,
  MsNode,
  STATUSES,
  dayKey,
  scenesInOrder,
  splitManuscript
} from '@shared/manuscript'
import { useVault, vault } from '../store'
import { useWriting, useWritingPrefs } from '../writingStore'
import { FireButton } from './WritingDiary'
import { MenuItem, Modal, useDialogs } from './dialogs'
import { createGroup, findMsNode, msTree, openMondoNotes } from '../libri'
import { type StatusChoice, currentChoice, revOf, statusChoices } from '@shared/revisions'
import { changeSceneStatus, moveScene, renameScene as renameSceneFiles, trashScene } from '../revisionsStore'
import { ExportDialog } from './ExportDialog'
import { QuotesDialog } from './QuotesDialog'
import { openTicReport } from '../ticReport'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../shortcuts'
import { focusSideTabs } from './arrowNav'
import { DRAG_TYPE, type DragItem } from './drag'
import { getPref, setPref } from '../worldPrefs'

export const MANUSCRIPT_TAB = '::manoscritto'

const fmt = (n: number): string => n.toLocaleString('it-IT')

export const manuscriptTree = msTree

// ---- rami chiusi (condivisi tra panoramica ed elenco) ----

// stanno in .bookoflore/preferenze.json (voce «manoscrittoChiusi»)
let collapsed: Set<string> | null = null
let collapsedFrom: unknown = undefined
const collapseListeners = new Set<() => void>()

function getCollapsed(): Set<string> {
  // si rilegge se il valore salvato è cambiato (un altro mondo, le preferenze appena lette)
  const saved = getPref('manoscrittoChiusi')
  if (!collapsed || collapsedFrom !== saved) {
    collapsedFrom = saved
    collapsed = new Set(Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [])
  }
  return collapsed
}

function saveCollapsed(): void {
  const list = [...collapsed!]
  collapsedFrom = list
  setPref('manoscrittoChiusi', list)
}

function toggleCollapsed(p: string, close?: boolean): void {
  const s = new Set(getCollapsed())
  if (close ?? !s.has(p)) s.add(p)
  else s.delete(p)
  collapsed = s
  saveCollapsed()
  collapseListeners.forEach((fn) => fn())
}

/** Tutti i rami (libri, atti, capitoli) del manoscritto. */
function allGroups(): string[] {
  const groups: string[] = []
  const walk = (list: MsNode[]): void => {
    for (const n of list)
      if (n.kind === 'group') {
        groups.push(n.path)
        walk(n.children)
      }
  }
  walk(msTree())
  return groups
}

/** C'è almeno un ramo aperto nell'elenco del manoscritto? (per il pulsante apri/chiudi tutte) */
export function useAnyMsOpen(): boolean {
  const closed = useCollapsed()
  return allGroups().some((g) => !closed.has(g))
}

/** «Apri tutte» / «Chiudi tutte» nell'elenco del manoscritto. */
export function setAllCollapsed(close: boolean): void {
  const groups = allGroups()
  collapsed = close ? new Set(groups) : new Set()
  saveCollapsed()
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

/** Dove può stare una parte: i libri in cima, atti e capitoli nei libri, capitoli negli atti, scene nei capitoli. */
export function canContain(dest: Level | 'root', n: MsNode): boolean {
  if (n.kind === 'scene') return dest === 'capitolo' || dest === 'parte'
  if (n.level === 'libro') return dest === 'root'
  if (n.level === 'atto') return dest === 'libro'
  return dest === 'libro' || dest === 'atto'
}

const levelOf = (path: string, tree: MsNode[]): Level | 'root' =>
  path === MANUSCRIPT_FOLDER ? 'root' : (findMsNode(tree, path)?.level ?? 'root')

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
    if (ok) await run('Elimino…', () => (n.kind === 'scene' ? trashScene(n.path) : vault.trash(n.path)))
  }

  const renameScene = async (n: MsNode): Promise<void> => {
    const name = (await dialogs.prompt('Rinomina la scena', n.name, 'Rinomina'))?.trim()
    if (name && name !== n.name) await run('Rinomino…', async () => void (await renameSceneFiles(n.path, name)))
  }

  /** Nuovo stato: la versione di prima resta in un file a parte (Scena-bozza, Scena-rev1…). */
  const setStatus = async (n: MsNode, choice: StatusChoice): Promise<void> => {
    await run('Salvo…', async () => {
      const r = await changeSceneStatus(n.path, choice)
      if (r.path !== n.path) dialogs.toast(`Versione di prima salvata a parte: ora la scena è «${vault.notes.get(r.path)?.title ?? ''}»`)
    })
  }

  /** Stati possibili della scena e versioni passate da rileggere. */
  const statusItems = (n: MsNode): MenuItem[] => {
    const note = vault.notes.get(n.path)
    if (!note) return []
    const rev = revOf(note.fm)
    const items: MenuItem[] = statusChoices(rev).map((c) => ({
      label: `${c.id === currentChoice(rev) ? '● ' : '○ '}${c.label}`,
      action: () => void setStatus(n, c.id)
    }))
    if (n.versions)
      items.push({
        label: `🗂 Versioni (${n.versions.length})`,
        children: n.versions.map((v) => ({
          label: `${v.path === n.path ? '● ' : ''}${v.label} · ${fmt(v.words)} parole`,
          action: () => onOpen(v.path, true)
        }))
      })
    return items
  }

  /** Voci del menu col tasto destro (o tenendo premuto sul telefono). */
  const menuItems = (n: MsNode, rootList: MsNode[]): MenuItem[] => {
    if (n.kind === 'scene')
      return [
        { label: 'Apri in una nuova scheda', action: () => onOpen(n.path, true) },
        { label: 'Rinomina…', action: () => void renameScene(n) },
        { label: 'Sposta in…', action: () => setMoving(n) },
        { label: 'Esporta (Word o PDF)…', action: () => setExporting(n) },
        { label: '🔎 Rapporto tic di scrittura', action: () => openTicReport({ path: n.path, name: n.name }) },
        { label: '« » Rigenera virgolette…', action: () => setQuoting(n) },
        { label: '', separator: true },
        ...statusItems(n),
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
      { label: 'Sinossi e appunti (Mondo)', action: () => void synopsis(n) },
      ...(n.level !== 'libro' ? [{ label: 'Sposta in…', action: () => setMoving(n) }] : []),
      { label: 'Esporta (Word o PDF)…', action: () => setExporting(n) },
      { label: '🔎 Rapporto tic di scrittura', action: () => openTicReport({ path: n.path, name: n.name }) },
      { label: '« » Rigenera virgolette…', action: () => setQuoting(n) },
      { label: '', separator: true },
      { label: 'Elimina…', danger: true, action: () => void remove(n) }
    ]
  }

  const menu = (e: React.MouseEvent, n: MsNode, rootList: MsNode[]): void => {
    e.preventDefault()
    dialogs.menu(e.clientX, e.clientY, menuItems(n, rootList))
  }

  /** Sinossi e appunti: la scheda con lo stesso nome in Mondo › Libri. */
  const synopsis = (g: MsNode): Promise<void> => run('Apro…', async () => onOpen(await openMondoNotes(g), true))

  /** Sposta una parte dentro `destPath` (cartella del gruppo o Manoscritto), alla posizione `index` (in fondo se manca). */
  const moveTo = async (n: MsNode, destPath: string, index?: number): Promise<void> => {
    if (!canContain(levelOf(destPath, msTree()), n)) {
      dialogs.toast(`Qui non può stare: ${n.kind === 'scene' ? 'le scene vanno nei capitoli' : n.level === 'libro' ? 'i libri stanno in cima' : n.level === 'atto' ? 'gli atti vanno nei libri' : 'i capitoli vanno nei libri o negli atti'}`)
      return
    }
    if (destPath === n.path || destPath.startsWith(n.path + '/')) return
    await run('Sposto…', async () => {
      let np = n.path
      if (dirName(n.path) !== destPath) np = n.kind === 'scene' ? await moveScene(n.path, destPath) : await vault.move(n.path, 'folder', destPath)
      if (destPath !== MANUSCRIPT_FOLDER) toggleCollapsed(destPath, false)
      const tree = msTree()
      const list = destPath === MANUSCRIPT_FOLDER ? tree : (findMsNode(tree, destPath)?.children ?? [])
      const me = list.find((x) => x.path === np)
      if (!me) return
      const others = list.filter((x) => x !== me)
      others.splice(Math.max(0, Math.min(index ?? others.length, others.length)), 0, me)
      for (let k = 0; k < others.length; k++) await setOrder(others[k], k + 1)
    })
  }

  const [moving, setMoving] = useState<MsNode | null>(null)
  const [exporting, setExporting] = useState<MsNode | null>(null)
  const exportDialog = exporting && <ExportDialog node={exporting} onClose={() => setExporting(null)} />
  const [quoting, setQuoting] = useState<MsNode | null>(null)
  const quotesDialog = quoting && (
    <QuotesDialog
      scope={{ path: quoting.path, name: quoting.name }}
      onClose={() => setQuoting(null)}
      onOpen={(p) => {
        setQuoting(null)
        onOpen(p, true)
      }}
    />
  )
  const picker = moving && (
    <MovePicker
      node={moving}
      onClose={() => setMoving(null)}
      onPick={(dest) => {
        setMoving(null)
        void moveTo(moving, dest)
      }}
    />
  )

  const importFile = async (file: File, books: number): Promise<void> => {
    const title = file.name.replace(/\.[^.]+$/, '')
    let chapters
    try {
      const { readManuscriptFile } = await import('../manuscriptFile')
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

  return { busy, add, move, rename, synopsis, importFile, menu, moveTo, picker: <>{picker}{exportDialog}{quotesDialog}</>, exportNode: setExporting }
}

/** Pulsante + file nascosto per importare. */
function ImportButton({ onFile, disabled, label, shortcut }: { onFile: (f: File) => void; disabled: boolean; label: string; shortcut?: boolean }): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <button type="button" disabled={disabled} {...(shortcut ? { title: titleWith(BS.importText), ...buttonAttrs(BS.importText) } : {})} onClick={() => input.current?.click()}>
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
              {n.rev && <small className="ms-rev">{n.rev}</small>}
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
                <button type="button" title="Sinossi e appunti (in Mondo)" onClick={() => act.synopsis(n)}>
                  📝
                </button>
                <button type="button" title="Rinomina" onClick={() => act.rename(n)}>
                  ✎
                </button>
                {n.level === 'libro' && (
                  <button type="button" title="Esporta in Word o PDF" onClick={() => act.exportNode(n)}>
                    ⤓ Esporta
                  </button>
                )}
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
          <button type="button" className="primary" disabled={!!act.busy} title={titleWith(BS.newBook)} {...buttonAttrs(BS.newBook)} onClick={() => act.add(null, tree, 'libro')}>
            + Nuovo libro
          </button>
          <ImportButton label="Importa manoscritto…" shortcut disabled={!!act.busy} onFile={(f) => act.importFile(f, tree.length)} />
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
      {act.picker}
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
  // trascinamento: cosa si sta spostando e dove cadrebbe
  const [drag, setDrag] = useState<MsNode | null>(null)
  const [drop, setDrop] = useState<{ path: string; where: 'before' | 'inside' | 'after' } | null>(null)

  /** Dove cadrebbe la parte trascinata su questa riga (o null se lì non può stare). */
  const dropAt = (e: React.DragEvent, n: MsNode): 'before' | 'inside' | 'after' | null => {
    if (!drag || drag.path === n.path || n.path.startsWith(drag.path + '/')) return null
    const r = e.currentTarget.getBoundingClientRect()
    const y = (e.clientY - r.top) / r.height
    const inside = n.kind === 'group' && canContain(n.level!, drag)
    const beside = canContain(levelOf(dirName(n.path), tree), drag)
    if (inside && (!beside || (y > 0.25 && y < 0.75))) return 'inside'
    if (beside) return y < 0.5 ? 'before' : 'after'
    return null
  }

  const dragProps = (n: MsNode): React.HTMLAttributes<HTMLElement> & { draggable: boolean } => ({
    draggable: true,
    onDragStart: (e) => {
      e.stopPropagation()
      e.dataTransfer.effectAllowed = 'linkMove'
      e.dataTransfer.setData('text/plain', n.name)
      // come dall'elenco del Mondo: sul testo si inserisce, ai lati della pagina o sulle linguette si apre
      const item: DragItem = { path: n.path, kind: n.kind === 'scene' ? 'note' : 'folder', note: n.kind === 'scene' ? n.path : n.note }
      e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item))
      setDrag(n)
    },
    onDragEnd: () => {
      setDrag(null)
      setDrop(null)
    },
    onDragOver: (e) => {
      const where = dropAt(e, n)
      if (!where) return setDrop(null)
      e.preventDefault()
      e.stopPropagation()
      e.dataTransfer.dropEffect = 'move'
      if (drop?.path !== n.path || drop.where !== where) setDrop({ path: n.path, where })
    },
    onDrop: (e) => {
      const where = dropAt(e, n)
      const d = drag
      setDrag(null)
      setDrop(null)
      if (!where || !d) return
      e.preventDefault()
      if (where === 'inside') return void act.moveTo(d, n.path)
      const parent = dirName(n.path)
      const list = (parent === MANUSCRIPT_FOLDER ? tree : (findMsNode(tree, parent)?.children ?? [])).filter((x) => x.path !== d.path)
      const i = list.findIndex((x) => x.path === n.path)
      void act.moveTo(d, parent, where === 'before' ? i : i + 1)
    }
  })
  const dropClass = (n: MsNode): string => (drop?.path === n.path ? ' drop-' + drop.where : '') + (drag?.path === n.path ? ' dragging' : '')

  const rows = (list: MsNode[], depth: number): React.JSX.Element[] =>
    list.flatMap((n) => {
      const pad = { paddingLeft: `${0.6 + depth * 0.9}rem` }
      if (n.kind === 'scene')
        return [
          <li key={n.path}>
            <button
              type="button"
              className={'mst-row scene' + (activePath === n.path ? ' active' : '') + dropClass(n)}
              style={pad}
              data-note={n.path}
              {...dragProps(n)}
              onContextMenu={(e) => act.menu(e, n, tree)}
              onClick={(e) => onOpen(n.path, e.ctrlKey || e.metaKey)}
            >
              <span className="mst-icon">✒</span>
              <span className="mst-name">{n.name}</span>
              {n.rev && <small className="ms-rev">{n.rev}</small>}
              <span className="mst-words">{n.words ? fmt(n.words) : ''}</span>
              <span className={'ms-dot ' + n.status} title={STATUSES.find((s) => s.id === n.status)?.label} />
            </button>
          </li>
        ]
      const open = !closed.has(n.path)
      const addScene = CHILD_LEVELS[n.level!].includes('scena')
      return [
        <li key={n.path} className={'mst-group level-' + n.level}>
          <div className={'mst-line' + dropClass(n)} {...dragProps(n)} onContextMenu={(e) => act.menu(e, n, tree)}>
            <button type="button" className="mst-row" style={pad} aria-expanded={open} data-path={n.path} onClick={() => toggleCollapsed(n.path)}>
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
    <div className="mst" onKeyDown={msTreeKeys}>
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
      {act.picker}
    </div>
  )
}

/**
 * Frecce nell'elenco del manoscritto, come nell'elenco del Mondo: su e giù tra le righe visibili,
 * destra apre il gruppo (o entra nel primo figlio), sinistra lo chiude (o torna al genitore).
 */
export function msTreeKeys(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
  const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.mst-overview, .mst-row')]
  const foot = [...e.currentTarget.querySelectorAll<HTMLElement>('.mst-foot button')].filter((b) => !(b as HTMLButtonElement).disabled)
  // in fondo: «+ Libro» e «Importa…»; sinistra e destra tra loro, su torna all'ultima riga
  const f = foot.indexOf(document.activeElement as HTMLElement)
  if (f >= 0) {
    let to: HTMLElement | undefined
    if (e.key === 'ArrowLeft') to = foot[f - 1]
    else if (e.key === 'ArrowRight') to = foot[f + 1]
    else if (e.key === 'ArrowUp') to = rows[rows.length - 1]
    else return
    e.preventDefault()
    to?.focus()
    return
  }
  const i = rows.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  const row = rows[i]
  const group = row.dataset.path ? row : null
  const open = group?.getAttribute('aria-expanded') === 'true'
  const parentRow = (): HTMLElement | undefined =>
    row.closest('li')?.parentElement?.closest('li.mst-group')?.querySelector<HTMLElement>(':scope > .mst-line > .mst-row') ?? undefined
  let next: HTMLElement | undefined
  if (e.key === 'ArrowDown') next = rows[i + 1] ?? foot[0]
  else if (e.key === 'ArrowUp') {
    // dalla prima riga si torna alle linguette Mondo/Manoscritto
    if (i === 0) {
      e.preventDefault()
      focusSideTabs()
      return
    }
    next = rows[i - 1]
  }
  else if (e.key === 'Home') next = rows[0]
  else if (e.key === 'End') next = rows[rows.length - 1]
  else if (e.key === 'ArrowRight') {
    if (group && !open) toggleCollapsed(group.dataset.path!, false)
    else if (group && open && row.closest('li')?.querySelector(':scope > ul')) next = rows[i + 1]
  } else if (e.key === 'ArrowLeft') {
    if (group && open) toggleCollapsed(group.dataset.path!, true)
    else next = parentRow()
  } else return
  // senza questo le frecce fanno scorrere l'elenco
  e.preventDefault()
  next?.focus()
}

/** «Sposta in…»: l'elenco dei posti dove la parte può stare (serve anche dove non si può trascinare, come sul telefono). */
function MovePicker({ node, onClose, onPick }: { node: MsNode; onClose: () => void; onPick: (dest: string) => void }): React.JSX.Element {
  const tree = msTree()
  const options: { path: string; label: string; depth: number }[] = []
  const walk = (list: MsNode[], depth: number): void => {
    for (const g of list) {
      if (g.kind !== 'group' || g.path === node.path) continue
      if (canContain(g.level!, node)) options.push({ path: g.path, label: `${LEVEL_ICON[g.level!]} ${g.name}`, depth })
      walk(g.children, depth + 1)
    }
  }
  walk(tree, 0)
  const here = dirName(node.path)
  return (
    <Modal title={`Sposta «${node.name}»`} onClose={onClose}>
      {options.length ? (
        <ul className="move-list">
          {options.map((o) => (
            <li key={o.path}>
              <button type="button" disabled={o.path === here} style={{ paddingLeft: `${0.6 + o.depth * 1}rem` }} onClick={() => onPick(o.path)}>
                {o.label}
                {o.path === here && ' (è già qui)'}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Non c'è un altro posto adatto: crea prima un libro, un atto o un capitolo.</p>
      )}
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Annulla
        </button>
      </div>
    </Modal>
  )
}
