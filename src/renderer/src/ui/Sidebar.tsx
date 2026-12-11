import { useEffect, useMemo, useRef, useState } from 'react'
import { TYPE_BY_FOLDER, TypeDef } from '@shared/schema'
import { baseName, dirName } from '@shared/links'
import { isFolderNote, vault, useVault } from '../store'
import { TreeNode, buildTree, filterTree } from '../tree'
import { MenuItem, useDialogs } from './dialogs'
import { VersionTag } from './Settings'
import { MANUSCRIPT_FOLDER, inManuscript } from '@shared/manuscript'
import { MANUSCRIPT_TAB, ManuscriptTree, setAllCollapsed, useAnyMsOpen } from './ManuscriptView'
import { createInLibri, firstSceneOf, generateInManuscript, manuscriptFor, mondoLevelOf } from '../libri'
import { type MondoLevel, MONDO_LEVEL_LABEL, childLevels } from '@shared/libriLevels'
import { SideCard } from './SideCard'
import { HOVER_DEVICE } from './PreviewCard'
import { DRAG_TYPE, type DragItem, droppedItem } from './drag'
import { insertItems } from './insertMenu'
import { focusSideTabs, sideTabsKeys } from './arrowNav'
import { useCalendar } from '../calendarStore'

interface Props {
  activePath: string | null
  onOpen: (path: string, newTab: boolean) => void
  onRenamed: (oldPath: string, newPath: string) => void
}


const EXPANDED_KEY = 'bol-expanded'
const SIDE_KEY = 'bol-elenco'
const LINK_KEY = 'bol-elenco-segue'

type Side = 'mondo' | 'manoscritto'
const sideFor = (p: string | null): Side | null =>
  !p ? null : p === MANUSCRIPT_TAB || inManuscript(p) ? 'manoscritto' : p.startsWith('::') ? null : 'mondo'

/** Piccola icona a tratto (stile Lucide) per la barra dell'elenco: prende il colore del testo. */
function ToolIcon({ d }: { d: string[] }): React.JSX.Element {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {d.map((p) => (
        <path key={p} d={p} />
      ))}
    </svg>
  )
}

export function Sidebar({ activePath, onOpen, onRenamed }: Props): React.JSX.Element {
  const version = useVault()
  const dialogs = useDialogs()
  // il calendario serve ai campi con le date nel menu «Inserisci nel testo»: si tiene caricato
  useCalendar()
  const [query, setQuery] = useState('')
  const [side, setSide] = useState<Side>(() => {
    try {
      return localStorage.getItem(SIDE_KEY) === 'manoscritto' ? 'manoscritto' : 'mondo'
    } catch {
      return 'mondo'
    }
  })
  const choose = (s: Side): void => {
    setSide(s)
    try {
      localStorage.setItem(SIDE_KEY, s)
    } catch {
      /* solo comodità */
    }
  }
  // come «Collega all'editor» di VS Code: se acceso, l'elenco segue quello che si apre
  // (una scena porta al Manoscritto, una scheda al Mondo); spento, l'elenco resta dov'è
  const [linked, setLinked] = useState(() => {
    try {
      return localStorage.getItem(LINK_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggleLinked = (): void => {
    const on = !linked
    setLinked(on)
    try {
      localStorage.setItem(LINK_KEY, on ? '1' : '0')
    } catch {
      /* solo comodità */
    }
    const s = on ? sideFor(activePath) : null
    if (s) choose(s)
  }
  useEffect(() => {
    if (!linked) return
    const s = sideFor(activePath)
    if (s) choose(s)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePath])
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(`${EXPANDED_KEY}:${vault.root}`) ?? '[]'))
    } catch {
      return new Set()
    }
  })
  useEffect(() => {
    localStorage.setItem(`${EXPANDED_KEY}:${vault.root}`, JSON.stringify([...expanded]))
  }, [expanded])

  // apre i rami fino alla scheda attiva
  useEffect(() => {
    if (!activePath) return
    let d = dirName(activePath)
    const add: string[] = []
    while (d) {
      if (!expanded.has(d)) add.push(d)
      d = dirName(d)
    }
    if (add.length) setExpanded((s) => new Set([...s, ...add]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activePath])

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const tree = useMemo(() => buildTree().filter((n) => n.path !== MANUSCRIPT_FOLDER), [version])
  const shown = useMemo(() => filterTree(tree, query), [tree, query])
  // la riga raggiungibile con Tab: quella della scheda aperta, altrimenti la prima
  const focusKey = useMemo(() => {
    const find = (list: TreeNode[]): string | undefined => {
      for (const n of list) {
        if (activePath && n.note?.path === activePath) return n.key
        const k = find(n.children)
        if (k) return k
      }
      return undefined
    }
    return find(shown) ?? shown[0]?.key
  }, [shown, activePath])
  const filtering = query.trim().length > 0

  const anyMsOpen = useAnyMsOpen()
  // nel Mondo contano solo le cartelle che esistono ancora (in `expanded` possono restare chiavi vecchie)
  const anyOpen =
    side === 'manoscritto'
      ? anyMsOpen
      : (() => {
          const has = (list: TreeNode[]): boolean => list.some((n) => n.kind === 'folder' && (expanded.has(n.key) || has(n.children)))
          return has(tree)
        })()

  /** Apre o chiude tutte le cartelle dell'elenco che si vede (Mondo o Manoscritto). */
  const expandAll = (open: boolean): void => {
    if (side === 'manoscritto') return setAllCollapsed(!open)
    if (!open) return setExpanded(new Set())
    const keys: string[] = []
    const walk = (list: TreeNode[]): void => {
      for (const n of list)
        if (n.kind === 'folder') {
          keys.push(n.key)
          walk(n.children)
        }
    }
    walk(tree)
    setExpanded(new Set(keys))
  }

  const toggle = (key: string, open?: boolean): void =>
    setExpanded((s) => {
      const n = new Set(s)
      if (open ?? !n.has(key)) n.add(key)
      else n.delete(key)
      return n
    })

  const typeFor = (folder: string): TypeDef | undefined => TYPE_BY_FOLDER.get(folder.split('/')[0].toLowerCase())

  const newNote = async (folder: string): Promise<void> => {
    // in Mondo › Libri si crea il livello giusto (libro, capitolo, appunti); con due scelte decide il menu
    const lv = mondoLevelOf(folder)
    if (lv !== undefined && childLevels(lv).length === 1) return newInLibri(folder, childLevels(lv)[0])
    const type = typeFor(folder)
    const name = await dialogs.prompt(`Nuova scheda${type ? ` — ${type.singular}` : ''}`, '', 'Crea')
    if (!name) return
    try {
      const p = await vault.createNote(folder, name, type)
      toggle(folder, true)
      onOpen(p, false)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  /** Nuovo libro, atto, capitolo o scheda di appunti dentro `parent` (cartella o scheda di Mondo › Libri). */
  const newInLibri = async (parent: string, level: MondoLevel): Promise<void> => {
    const what = level === 'appunti' ? 'Nuova scheda di appunti' : `Nuovo ${MONDO_LEVEL_LABEL[level].toLowerCase()}`
    const name = (await dialogs.prompt(what, '', level === 'appunti' ? 'Crea' : `Crea ${MONDO_LEVEL_LABEL[level].toLowerCase()}`))?.trim()
    if (!name) return
    try {
      let where = parent
      if (vault.notes.has(parent) && !isFolderNote(parent)) {
        // una scheda semplice diventa nota cartella per poter avere figli
        where = await vault.makeFolderNote(parent)
        onRenamed(parent, where)
      }
      const p = await createInLibri(where, level, name)
      toggle(isFolderNote(where) ? dirName(where) : where, true)
      onOpen(p, false)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const newChild = async (node: TreeNode): Promise<void> => {
    if (node.kind === 'folder') return newNote(node.path)
    // una scheda semplice diventa nota cartella per poter avere figli
    try {
      const np = await vault.makeFolderNote(node.path)
      onRenamed(node.path, np)
      await newNote(dirName(np))
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const newFolder = async (parent: string): Promise<void> => {
    const name = await dialogs.prompt('Nuova cartella', '', 'Crea')
    if (!name) return
    try {
      await vault.createFolder(parent, name)
      toggle(parent, true)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const rename = async (node: TreeNode): Promise<void> => {
    const name = await dialogs.prompt('Rinomina', node.name, 'Rinomina')
    if (!name || name === node.name) return
    try {
      if (node.kind === 'note') onRenamed(node.path, await vault.renameNote(node.path, name))
      else {
        const oldNote = node.note?.path
        const nd = await vault.renameFolder(node.path, name)
        if (oldNote) onRenamed(oldNote, `${nd}/${baseName(nd)}.md`)
        // le schede aperte dentro la cartella cambiano percorso
        onRenamed(node.path + '/', nd + '/')
      }
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const remove = async (node: TreeNode): Promise<void> => {
    const what = node.kind === 'folder' ? `la cartella "${node.name}" con tutto il contenuto` : `la scheda "${node.name}"`
    const ok = await dialogs.confirm('Eliminare?', `Sposto nel Cestino ${what}. Si può recuperare dal Cestino di Windows.`, 'Sposta nel Cestino', true)
    if (!ok) return
    try {
      await vault.trash(node.path)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const menuFor = (node: TreeNode): MenuItem[] => {
    const isTypeRoot = node.kind === 'folder' && !dirName(node.path) && !!typeFor(node.path)
    const libriPath = node.note?.path ?? node.path
    // Mondo › Libri: si crea il livello giusto; sotto il capitolo solo appunti, che non vanno nel manoscritto
    const level = mondoLevelOf(libriPath)
    const items: MenuItem[] =
      level !== undefined
        ? [
            ...childLevels(level).map((l) => ({
              label:
                l === 'libro'
                  ? '📕 Nuovo libro'
                  : l === 'appunti'
                    ? 'Nuova scheda di appunti (non va nel manoscritto)'
                    : `Nuovo ${MONDO_LEVEL_LABEL[l].toLowerCase()}`,
              action: () => void newInLibri(libriPath, l)
            })),
            { separator: true, label: '' }
          ]
        : [
            { label: node.kind === 'folder' ? 'Nuova scheda qui' : 'Nuova scheda figlia', action: () => newChild(node) },
            { label: 'Nuova cartella', action: () => newFolder(node.kind === 'folder' ? node.path : dirName(node.path)) },
            { separator: true, label: '' }
          ]
    if (node.note || node.kind === 'note') items.push({ label: 'Apri in una nuova scheda', action: () => onOpen(node.note!.path, true) })
    if (node.note) items.push(insertMenu(node.note.path))
    // Mondo › Libri: la parte corrispondente nel manoscritto (atti e capitoli; dagli appunti, il loro capitolo)
    if (level === 'atto' || level === 'capitolo' || level === 'appunti') {
      const ms = manuscriptFor(libriPath)
      items.push(
        ms
          ? { label: '📖 Apri nel manoscritto', action: () => void openInManuscript(libriPath) }
          : { label: '📖 Genera capitolo nel manoscritto', action: () => void openInManuscript(libriPath) },
        { separator: true, label: '' }
      )
    }
    if (!isTypeRoot) items.push({ label: 'Rinomina…', action: () => rename(node) })
    items.push({ label: window.lore.platform === 'android' ? 'Apri in OneDrive' : 'Mostra in Esplora risorse', action: () => window.lore.reveal(node.note?.path ?? node.path) })
    if (!isTypeRoot) items.push({ separator: true, label: '' }, { label: 'Elimina…', danger: true, action: () => remove(node) })
    return items
  }

  /** «Inserisci nel testo» (vedi insertMenu.ts). */
  const insertMenu = (path: string): MenuItem => ({ label: '✎ Inserisci nel testo', children: insertItems(path, dialogs.toast) })

  /** Apre (creandolo se manca) il capitolo del manoscritto che corrisponde a una scheda di Mondo › Libri. */
  const openInManuscript = async (path: string): Promise<void> => {
    try {
      const r = await generateInManuscript(path)
      if (!r) return dialogs.toast('Scegli un capitolo dentro un libro (Libri › Libro › Capitolo)')
      const g = manuscriptFor(path)
      const scene = g && (g.level === 'capitolo' || g.level === 'parte') ? await firstSceneOf(r.path) : null
      if (r.created) dialogs.toast(`Creato nel manoscritto: ${r.path.split('/').slice(1).join(' › ')}`)
      onOpen(scene ?? MANUSCRIPT_TAB, true)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const moveTo = async (drag: DragItem, dest: string): Promise<void> => {
    try {
      const np = await vault.move(drag.path, drag.kind, dest)
      if (np === drag.path) return
      if (drag.kind === "folder") {
        onRenamed(drag.path + "/", np + "/")
      } else onRenamed(drag.path, np)
      if (dest) toggle(dest, true)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const listRef = useRef<HTMLUListElement>(null)
  const navRef = useRef<HTMLElement>(null)

  return (
    <nav className="sidebar" aria-label="Elenco" ref={navRef}>
      <div className="side-tools" role="toolbar" aria-label="Opzioni dell'elenco">
        <button
          type="button"
          className={`side-tool${linked ? ' on' : ''}`}
          aria-pressed={linked}
          aria-label="Elenco ed editor allineati"
          title={
            linked
              ? 'Elenco ed editor allineati: aprendo una scena si passa al Manoscritto, aprendo una scheda al Mondo. Clic per staccarli.'
              : "Elenco ed editor staccati: l'elenco resta dov'è. Clic per allinearli."
          }
          onClick={toggleLinked}
        >
          <ToolIcon d={['M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71', 'M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71']} />
        </button>
        {/* un pulsante solo: se c'è qualcosa di aperto chiude tutto, altrimenti apre tutto (e cambia icona) */}
        <button
          type="button"
          className="side-tool"
          aria-label={anyOpen ? 'Chiudi tutte' : 'Apri tutte'}
          title={anyOpen ? 'Chiudi tutte le cartelle' : 'Apri tutte le cartelle'}
          onClick={() => expandAll(!anyOpen)}
        >
          <ToolIcon d={anyOpen ? ['m7 20 5-5 5 5', 'm7 4 5 5 5-5'] : ['m7 15 5 5 5-5', 'm7 9 5-5 5 5']} />
        </button>
      </div>
      <div className="side-tabs" role="tablist" aria-label="Che cosa mostrare" onKeyDown={sideTabsKeys}>
        <button type="button" role="tab" aria-selected={side === 'mondo'} className={side === 'mondo' ? 'on' : ''} onClick={() => choose('mondo')}>
          🗺 Mondo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={side === 'manoscritto'}
          className={side === 'manoscritto' ? 'on' : ''}
          onClick={() => choose('manoscritto')}
        >
          📖 Manoscritto
        </button>
      </div>
      {side === 'manoscritto' ? (
        <ManuscriptTree activePath={activePath} onOpen={onOpen} />
      ) : (
        <>
      <div className="sidebar-search">
        <input
          type="search"
          placeholder="Filtra per nome…"
          aria-label="Filtra le schede per nome"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              listRef.current?.querySelector<HTMLElement>('.tree-row')?.focus()
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              focusSideTabs()
            } else if (e.key === 'Escape') setQuery('')
          }}
        />
      </div>
      <ul className="tree" role="tree" ref={listRef} onKeyDown={(e) => treeKeys(e, listRef.current!)}>
        {shown.map((n) => (
          <Row
            key={n.key}
            node={n}
            depth={0}
            expanded={expanded}
            forceOpen={filtering}
            activePath={activePath}
            focusKey={focusKey}
            toggle={toggle}
            onOpen={onOpen}
            onMenu={(x, y, node) => dialogs.menu(x, y, menuFor(node))}
            onNew={newNote}
            onMove={moveTo}
          />
        ))}
      </ul>
        </>
      )}
      <VersionTag />
      {HOVER_DEVICE && <SideCard container={navRef} onOpen={onOpen} />}
    </nav>
  )
}

function Row({
  node,
  depth,
  expanded,
  forceOpen,
  activePath,
  focusKey,
  toggle,
  onOpen,
  onMenu,
  onNew,
  onMove
}: {
  node: TreeNode
  depth: number
  expanded: Set<string>
  forceOpen: boolean
  activePath: string | null
  focusKey: string | undefined
  toggle: (k: string, open?: boolean) => void
  onOpen: (path: string, newTab: boolean) => void
  onMenu: (x: number, y: number, n: TreeNode) => void
  onNew: (folder: string) => void
  onMove: (drag: DragItem, dest: string) => void
}): React.JSX.Element {
  const isFolder = node.kind === 'folder'
  const open = isFolder && (forceOpen || expanded.has(node.key))
  const notePath = node.note?.path
  const active = !!notePath && notePath === activePath
  const typeRoot = isFolder && depth === 0 && TYPE_BY_FOLDER.get(node.path.toLowerCase())
  const fm = node.note?.fm
  const style: React.CSSProperties = {
    paddingLeft: 8 + depth * 14,
    color: typeof fm?.colore === 'string' && fm.colore.startsWith('#') ? fm.colore : undefined,
    background: typeof fm?.sfondo === 'string' && fm.sfondo.startsWith('#') ? fm.sfondo : undefined
  }
  const activate = (e: React.MouseEvent | React.KeyboardEvent): void => {
    if (notePath) onOpen(notePath, e.ctrlKey || e.metaKey)
    else if (isFolder) toggle(node.key)
  }
  const count = isFolder ? countNotes(node) : 0
  return (
    <li role="treeitem" aria-expanded={isFolder ? open : undefined} aria-selected={active}>
      <div
        className={'tree-row' + (active ? ' active' : '') + (typeRoot ? ' type-root' : '') + (fm?.finito ? ' done' : '') + (fm?.morto ? ' dead' : '') + (fm?.minore ? ' minor' : '')}
        style={style}
        tabIndex={node.key === focusKey ? 0 : -1}
        data-key={node.key}
        data-note={notePath}
        data-folder={isFolder ? '1' : undefined}
        onClick={activate}
        onMouseDown={(e) => e.button === 1 && e.preventDefault()}
        onAuxClick={(e) => e.button === 1 && notePath && onOpen(notePath, true)}
        draggable={!typeRoot}
        onDragStart={(e) => {
          const item: DragItem = { path: node.path, kind: node.kind, note: node.note?.path }
          e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item))
          e.dataTransfer.effectAllowed = "linkMove"
        }}
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = "move"
          e.currentTarget.classList.add("drop")
        }}
        onDragLeave={(e) => e.currentTarget.classList.remove("drop")}
        onDrop={(e) => {
          e.currentTarget.classList.remove("drop")
          const item = droppedItem(e.dataTransfer)
          if (!item) return
          e.preventDefault()
          // su una cartella si entra; su una scheda si finisce accanto a lei
          onMove(item, isFolder ? node.path : dirName(node.path))
        }}
        onContextMenu={(e) => {
          e.preventDefault()
          onMenu(e.clientX, e.clientY, node)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') activate(e)
          else if (e.key === 'ArrowRight' && isFolder && !open) toggle(node.key, true)
          else if (e.key === 'ArrowLeft' && isFolder && open) toggle(node.key, false)
          else if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
            const r = e.currentTarget.getBoundingClientRect()
            onMenu(r.left + 24, r.bottom, node)
          } else return
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        {isFolder ? (
          <span
            className={'twisty' + (open ? ' open' : '')}
            onClick={(e) => {
              e.stopPropagation()
              toggle(node.key)
            }}
            aria-hidden
          >
            ▸
          </span>
        ) : (
          <span className="twisty leaf" aria-hidden />
        )}
        <span className="tree-icon" aria-hidden>
          {typeRoot ? typeRoot.icon : isFolder && !node.note ? '📁' : (node.type?.icon ?? '📄')}
        </span>
        <span className="tree-name">{typeRoot ? typeRoot.plural : node.name}</span>
        {isFolder && count > 0 && <span className="tree-count">{count}</span>}
        {typeRoot && (
          <button
            type="button"
            className="tree-add"
            title={typeRoot.id === 'capitoli' ? 'Nuovo libro' : `Nuova scheda: ${typeRoot.singular}`}
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation()
              onNew(node.path)
            }}
          >
            +
          </button>
        )}
      </div>
      {open && node.children.length > 0 && (
        <ul role="group">
          {node.children.map((c) => (
            <Row
              key={c.key}
              node={c}
              depth={depth + 1}
              expanded={expanded}
              forceOpen={forceOpen}
              activePath={activePath}
            focusKey={focusKey}
              toggle={toggle}
              onOpen={onOpen}
              onMenu={onMenu}
              onNew={onNew}
              onMove={onMove}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

function countNotes(n: TreeNode): number {
  let c = 0
  for (const k of n.children) c += k.kind === 'note' ? 1 : (k.note ? 1 : 0) + countNotes(k)
  return c
}

/** Frecce su e giù tra le righe visibili; sinistra torna al genitore. */
function treeKeys(e: React.KeyboardEvent, list: HTMLElement): void {
  const rows = [...list.querySelectorAll<HTMLElement>('.tree-row')]
  const i = rows.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  let next: HTMLElement | undefined
  if (e.key === 'ArrowDown') next = rows[i + 1]
  else if (e.key === 'ArrowUp') {
    // dalla prima riga si torna alle linguette Mondo/Manoscritto
    if (i === 0) {
      e.preventDefault()
      focusSideTabs()
      return
    }
    next = rows[i - 1]
  } else if (e.key === 'Home') next = rows[0]
  else if (e.key === 'End') next = rows[rows.length - 1]
  else if (e.key === 'ArrowLeft') next = rows[i].closest('ul[role=group]')?.parentElement?.querySelector<HTMLElement>('.tree-row') ?? undefined
  else if (e.key === 'ArrowRight' && rows[i].dataset.folder) next = rows[i + 1]
  else return
  e.preventDefault()
  next?.focus()
}
