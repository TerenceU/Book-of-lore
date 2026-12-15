import { useCallback, useEffect, useRef, useState } from 'react'
import { baseName } from '@shared/links'
import { vault, useVault } from './store'
import { Sidebar } from './ui/Sidebar'
import { NoteView } from './ui/NoteView'
import { useDialogs, Modal } from './ui/dialogs'
import { SearchDialog } from './ui/SearchDialog'
import { TimelineView, TIMELINE_TAB } from './ui/TimelineView'
import { loadCalendar } from './calendarStore'
import { SettingsButton, VersionTag } from './ui/Settings'
import { UpdateChecker } from './ui/UpdateChecker'
import { ManuscriptView, MANUSCRIPT_TAB } from './ui/ManuscriptView'
import { WritingView } from './ui/WritingView'
import { loadWriting, onTimerDone } from './writingStore'
import { flushWorldPrefs, getPref, loadWorldPrefs, setPref, worldPrefsRoot } from './worldPrefs'
import { startAutoExport, stopAutoExport } from './autoExport'
import { isScene } from '@shared/manuscript'
import { libriRoot } from './libri'
import { openMenuAtFocus } from './keyMenu'
import { TicReportPanel } from './ui/TicReportPanel'
import { draggedNote, droppedItem, isTabDrag, isTreeDrag, TAB_DRAG } from './ui/drag'
import { StatusBar } from './ui/StatusBar'
import { allTabs, closeOthers, closeTab, cycleTab, EMPTY_TABS, listOf, moveTab, moveToOther, normalizeTabs, paneOf, openBeside, openSplit, openTab, remapTabs, showIn, shownIn, splitWithTab, toggleSplit, type Pane, type Tabs } from './tabs'
import { KeyHints } from './ui/KeyHints'
import { focusSideTabs } from './ui/arrowNav'
import { APP_SHORTCUTS, BUTTON_SHORTCUTS as BS, SEARCH_ALT, type Combo, buttonAttrs, keyAttrs, matches, titleWith } from './shortcuts'

/** Schede che non sono file (es. la linea del tempo). */
const isVirtual = (p: string): boolean => p.startsWith("::")
import type { ImportReport } from '@shared/api'


export function App(): React.JSX.Element {
  useVault()
  const [loading, setLoading] = useState(true)
  // le preferenze del mondo (.bookoflore/preferenze.json) si leggono prima di mostrarlo
  const [prefsFor, setPrefsFor] = useState<string | null>(() => worldPrefsRoot())
  const root = vault.root
  useEffect(() => {
    if (!root || prefsFor === root) return
    let live = true
    void loadWorldPrefs(root).finally(() => live && setPrefsFor(root))
    return () => {
      live = false
    }
  }, [root, prefsFor])

  useEffect(() => {
    const off = window.lore.onEvent((e) => vault.apply(e))
    window.lore
      .current()
      .then(async (root) => {
        if (root) vault.load(await window.lore.open(root))
      })
      .catch((e) => console.error(e))
      .finally(() => setLoading(false))
    return off
  }, [])

  return (
    <>
      <UpdateChecker />
      {loading || (root && prefsFor !== root) ? (
        <div className="splash">
          Book Of Lore
          <VersionTag />
        </div>
      ) : vault.root ? (
        <Workspace key={vault.root} />
      ) : (
        <Welcome />
      )}
    </>
  )
}

function Welcome(): React.JSX.Element {
  const dialogs = useDialogs()
  const [recent, setRecent] = useState<string[]>([])
  const [report, setReport] = useState<ImportReport | null>(null)
  const mobile = window.lore.platform === 'android'
  useEffect(() => {
    window.lore.recent().then(setRecent)
  }, [])
  const open = async (root: string | null): Promise<void> => {
    if (!root) return
    try {
      vault.load(await window.lore.open(root))
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }
  return (
    <main className="welcome">
      <SettingsButton className="welcome-settings" />
      <div className="welcome-card">
        <h1>Book Of Lore</h1>
        <p className="welcome-sub">Il libro dei tuoi mondi</p>
        <div className="welcome-actions">
          <button
            type="button"
            className="primary"
            onClick={async () => {
              try {
                await open(await window.lore.choose())
              } catch (e) {
                dialogs.toast((e as Error).message)
              }
            }}
          >
            {mobile ? 'Scegli il mondo su OneDrive…' : 'Apri la cartella di un mondo…'}
          </button>
          {!mobile && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const r = await window.lore.importFa()
                  if (r) setReport(r)
                } catch (e) {
                  dialogs.toast((e as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, ''))
                }
              }}
            >
              Importa da Fantasia Archive…
            </button>
          )}
        </div>
        <p className="welcome-hint">
          {mobile
            ? "I mondi stanno su OneDrive: sul PC basta tenere la cartella del mondo dentro OneDrive e resta tutto allineato."
            : 'Un mondo è una normale cartella di file Markdown: puoi aprirla anche con Obsidian. Per crearne uno nuovo scegli una cartella vuota.'}
        </p>
        {window.lore.logout && (
          <button
            type="button"
            className="link-button"
            onClick={async () => {
              await window.lore.logout!()
              dialogs.toast('Account Microsoft scollegato')
            }}
          >
            Scollega l'account Microsoft
          </button>
        )}
        {recent.length > 0 && (
          <>
            <h2>Aperti di recente</h2>
            <ul className="recent">
              {recent.map((r) => (
                <li key={r}>
                  <button type="button" className="link-button" onClick={() => open(r)} title={r}>
                    {baseName(r.replace(/\\/g, '/'))} <small>{r}</small>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <VersionTag />
      {report && (
        <Modal title="Importazione completata" onClose={() => setReport(null)} wide>
          <p>
            Create <b>{report.files}</b> schede in <code>{report.root}</code>.
          </p>
          <p>{Object.entries(report.counts).map(([k, v]) => `${k}: ${v}`).join(' · ')}</p>
          {report.warnings.length > 0 && (
            <details>
              <summary>{report.warnings.length} avvisi</summary>
              <ul className="warnings">
                {report.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="modal-buttons">
            <button type="button" className="primary" onClick={() => open(report.root)}>
              Apri il mondo
            </button>
          </div>
        </Modal>
      )}
    </main>
  )
}

function Workspace(): React.JSX.Element {
  const dialogs = useDialogs()
  const [tabs, setTabs] = useState<Tabs>(() => {
    try {
      const saved = getPref('schede')
      return saved ? normalizeTabs(saved as Tabs, (p) => isVirtual(p) || vault.notes.has(p)) : EMPTY_TABS
    } catch {
      return EMPTY_TABS
    }
  })
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth > 900)
  const [searchOpen, setSearchOpen] = useState(false)
  useEffect(() => {
    void loadCalendar(vault.root)
    void loadWriting(vault.root)
    void startAutoExport(vault.root)
    return stopAutoExport
  }, [])
  useEffect(() => onTimerDone(() => dialogs.toast('⏰ Tempo! Il timer di scrittura è finito.')), [dialogs])
  useVault()

  useEffect(() => setPref('schede', tabs), [tabs])

  // schede spostate seguono il file; quelle eliminate si chiudono
  const missing = allTabs(tabs).filter((p) => !isVirtual(p) && !vault.notes.has(p))
  useEffect(() => {
    if (!missing.length) return
    setTabs((t) => remapTabs(t, (p) => (isVirtual(p) ? p : (vault.currentPath(p) ?? null))))
  }, [missing.join('|')])

  // ogni scheda scelta si apre in una sua linguetta (o torna a quella già aperta), nel riquadro attivo.
  // Il secondo argomento (il vecchio Ctrl+clic) non serve più: resta per chi lo passa ancora.
  const openIn = useCallback((path: string, pane?: Pane) => {
    setTabs((t) => openTab(pane ? { ...t, focus: pane } : t, path, pane))
    if (window.innerWidth <= 900) setSideOpen(false)
  }, [])
  const openPath = useCallback((path: string, _newTab?: boolean) => openIn(path), [openIn])
  const paneOpeners = {
    main: useCallback((path: string, _n?: boolean) => openIn(path, 'main'), [openIn]),
    side: useCallback((path: string, _n?: boolean) => openIn(path, 'side'), [openIn])
  }

  const openLink = useCallback(
    async (target: string, newTab: boolean) => {
      const n = vault.resolve(target)
      if (n) return openPath(n.path, newTab)
      const ok = await dialogs.confirm('Scheda inesistente', `"${target}" non esiste ancora. Vuoi crearla?`, 'Crea')
      if (!ok) return
      const p = await vault.createNote('', target.split('/').pop()!)
      openPath(p, newTab)
    },
    [openPath, dialogs]
  )

  const renamed = useCallback((oldPath: string, newPath: string) => {
    const map = (p: string): string =>
      oldPath.endsWith('/') ? (p.startsWith(oldPath) ? newPath + p.slice(oldPath.length) : p) : p === oldPath ? newPath : p
    setTabs((t) => remapTabs(t, map))
  }, [])

  // la vecchia cartella «Capitoli» ora si chiama «Libri»: si chiede una volta sola se rinominarla
  useEffect(() => {
    const old = libriRoot()
    if (old.toLowerCase() === 'libri') return
    if (getPref('libriChiesto')) return
    setPref('libriChiesto', true)
    void (async () => {
      const ok = await dialogs.confirm(
        'Capitoli → Libri',
        `In Mondo la sezione «${old}» ora si chiama «Libri» (sinossi e appunti di libri, atti e capitoli). Rinomino anche la cartella sul disco? I collegamenti restano validi.`,
        'Rinomina'
      )
      if (!ok) return
      try {
        const nd = await vault.renameFolder(old, 'Libri')
        renamed(old + '/', nd + '/')
      } catch (e) {
        dialogs.toast((e as Error).message)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const close = (path: string): void => setTabs((t) => closeTab(t, path))
  // ---- voci trascinate dagli elenchi verso i riquadri ----
  // Vista singola: ai lati della pagina si apre affiancata. Vista affiancata: sulle linguette di un riquadro.
  // Al centro della pagina decide il testo (menu «Inserisci nel testo», vedi Editor.tsx).
  // Anche le linguette si trascinano: tra i due riquadri, sui lati (per dividere) e nella fila (per riordinarle).
  type Zone = 'left' | 'right' | 'tabs-main' | 'tabs-side' | 'pane-main' | 'pane-side'
  const [dragging, setDragging] = useState(false)
  const [zone, setZone] = useState<Zone | null>(null)
  /** Dove cadrebbe la linguetta trascinata: riquadro e posizione nella fila. */
  const [tabMark, setTabMark] = useState<{ pane: Pane; index: number } | null>(null)
  const isPanelDrag = (dt: DataTransfer | null): boolean => isTreeDrag(dt) || isTabDrag(dt)
  /** La linguetta che si sta trascinando (durante il trascinamento i dati non si leggono). */
  const draggedTab = useRef<string | null>(null)
  const draggingRef = useRef(false)
  useEffect(() => {
    const over = (e: DragEvent): void => {
      if (!draggingRef.current && (isTreeDrag(e.dataTransfer) || isTabDrag(e.dataTransfer))) {
        draggingRef.current = true
        setDragging(true)
      }
    }
    const end = (e: Event): void => {
      // uscendo dalla finestra arriva un dragleave senza destinazione
      if (e.type === 'dragleave' && (e as DragEvent).relatedTarget) return
      draggingRef.current = false
      setDragging(false)
      setZone(null)
      setTabMark(null)
      if (e.type === 'dragend') draggedTab.current = null // dopo il rilascio (il drop arriva prima)
    }
    document.addEventListener('dragover', over, true)
    document.addEventListener('dragend', end, true)
    document.addEventListener('drop', end, true)
    document.addEventListener('dragleave', end, true)
    return () => {
      document.removeEventListener('dragover', over, true)
      document.removeEventListener('dragend', end, true)
      document.removeEventListener('drop', end, true)
      document.removeEventListener('dragleave', end, true)
    }
  }, [])
  /** La zona di un lato della pagina sotto il puntatore (solo con la vista singola). */
  const edgeAt = (e: React.DragEvent<HTMLElement>): Zone | null => {
    if (tabs.split || window.lore.platform === 'android') return null
    const r = e.currentTarget.getBoundingClientRect()
    const w = Math.min(200, Math.max(70, r.width * 0.18))
    const x = e.clientX - r.left
    return x < w ? 'left' : x > r.width - w ? 'right' : null
  }
  /** Dove andrebbe una linguetta lasciata qui: un lato della pagina (vista singola) o un riquadro (vista divisa). */
  const tabZoneAt = (e: React.DragEvent<HTMLElement>): Zone | null => {
    if (!tabs.split) return edgeAt(e)
    const col = (e.target as HTMLElement).closest('.pane-col')
    const z: Zone | null = col?.classList.contains('pane-col-side') ? 'pane-side' : col ? 'pane-main' : null
    // il riquadro dove la linguetta sta già non la riceve
    return z && draggedTab.current && z === 'pane-' + paneOf(tabs, draggedTab.current) ? null : z
  }
  const dropOpen = (e: React.DragEvent, z: Zone): void => {
    const tab = e.dataTransfer.getData(TAB_DRAG)
    if (tab) {
      setZone(null)
      setTabMark(null)
      if (z === 'left' || z === 'right') {
        if (tabs.list.length < 2) return dialogs.toast('Per affiancare servono almeno due schede aperte')
        setTabs((t) => splitWithTab(t, tab, z === 'left' ? 'main' : 'side'))
      }
      else if (z === 'pane-main' || z === 'pane-side') setTabs((t) => moveTab(t, tab, z === 'pane-side' ? 'side' : 'main'))
      return
    }
    const item = droppedItem(e.dataTransfer)
    const note = item && draggedNote(item)
    setZone(null)
    if (!note) return dialogs.toast('È una cartella senza scheda: non c\'è niente da aprire')
    if (z === 'left' || z === 'right') setTabs((t) => openSplit(t, note, z === 'left' ? 'main' : 'side'))
    else setTabs((t) => openTab(t, note, z === 'tabs-side' ? 'side' : 'main'))
  }
  /** Le linguette come zona di rilascio: la voce si apre in quel riquadro. */
  /** La posizione nella fila sotto il puntatore: prima della prima linguetta che ha il centro più a destra. */
  const tabIndexAt = (strip: HTMLElement, x: number): number => {
    const tabsEls = [...strip.querySelectorAll<HTMLElement>(':scope > .tab')]
    const i = tabsEls.findIndex((el) => {
      const r = el.getBoundingClientRect()
      return x < r.left + r.width / 2
    })
    return i < 0 ? tabsEls.length : i
  }
  const tabDropProps = (pane: Pane): React.HTMLAttributes<HTMLElement> => ({
    onDragOver: (e) => {
      if (!isPanelDrag(e.dataTransfer)) return
      e.preventDefault()
      if (isTabDrag(e.dataTransfer)) {
        e.dataTransfer.dropEffect = 'move'
        const index = tabIndexAt(e.currentTarget, e.clientX)
        if (tabMark?.pane !== pane || tabMark.index !== index) setTabMark({ pane, index })
      } else e.dataTransfer.dropEffect = 'link'
      if (zone !== 'tabs-' + pane) setZone(('tabs-' + pane) as Zone)
    },
    onDragLeave: (e) => {
      if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
      setZone((z) => (z === 'tabs-' + pane ? null : z))
      setTabMark((m) => (m?.pane === pane ? null : m))
    },
    onDrop: (e) => {
      if (!isPanelDrag(e.dataTransfer)) return
      e.preventDefault()
      const tab = e.dataTransfer.getData(TAB_DRAG)
      if (tab) {
        const index = tabIndexAt(e.currentTarget, e.clientX)
        setZone(null)
        setTabMark(null)
        setTabs((t) => moveTab(t, tab, pane, index))
      } else dropOpen(e, ('tabs-' + pane) as Zone)
    }
  })

  /** La scheda del riquadro attivo (quella evidenziata e collegata all'elenco). */
  const focusedPath = tabs.split && tabs.focus === 'side' ? tabs.side : tabs.active

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'F6' && !document.querySelector('.modal-back')) {
        e.preventDefault()
        cycleZone(e.shiftKey ? -1 : 1, () => setSideOpen(true))
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      // Ctrl+. : il menu del tasto destro, da tastiera
      if (matches(e, APP_SHORTCUTS.menu.combo)) {
        if (openMenuAtFocus()) e.preventDefault()
        return
      }
      if (!e.ctrlKey) return
      // stessa regola dei pulsanti (matches in shortcuts.ts): vale con ogni tastiera
      const is = (s: { combo: Combo }): boolean => matches(e, s.combo)
      if (is(APP_SHORTCUTS.search) || is(SEARCH_ALT)) setSearchOpen((o) => !o)
      else if (is(APP_SHORTCUTS.timeline)) openPath(TIMELINE_TAB, true)
      else if (is(APP_SHORTCUTS.manuscript)) openPath(MANUSCRIPT_TAB, true)
      else if (is(APP_SHORTCUTS.closeTab)) {
        if (focusedPath) close(focusedPath)
      } else if (e.key === 'Tab') {
        setTabs((t) => cycleTab(t, e.shiftKey ? -1 : 1))
      } else if (is(APP_SHORTCUTS.split)) {
        setTabs(toggleSplit)
      } else if (is(APP_SHORTCUTS.tree)) {
        // Ctrl+T: dall'albero al testo e ritorno
        const inTree = (document.activeElement as HTMLElement | null)?.closest('.sidebar')
        if (inTree) document.querySelector<HTMLElement>('.pane.focused .ProseMirror, .pane .ProseMirror')?.focus()
        else {
          // si arriva sulle linguette Mondo/Manoscritto; da lì le frecce (vedi arrowNav.ts)
          setSideOpen(true)
          setTimeout(focusSideTabs)
        }
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /** Le linguette di un riquadro: in alto se la vista è una sola, sopra ogni riquadro se è affiancata. */
  const tabStrip = (pane: Pane): React.JSX.Element => {
    const list = listOf(tabs, pane)
    return (
      <div
        className={'tabs' + (dragging && tabs.split ? ' drop-zone' : '') + (zone === 'tabs-' + pane ? ' drop-on' : '')}
        {...tabDropProps(pane)}
        role="tablist"
        aria-label={tabs.split ? (pane === 'main' ? 'Schede a sinistra' : 'Schede a destra') : 'Schede aperte'}
        onKeyDown={(e) => {
          // frecce tra le schede aperte, Canc per chiuderle
          const btns = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.tab-label')]
          const i = btns.indexOf(document.activeElement as HTMLButtonElement)
          if (i < 0) return
          let j = i
          if (e.key === 'ArrowRight') j = (i + 1) % btns.length
          else if (e.key === 'ArrowLeft') j = (i - 1 + btns.length) % btns.length
          else if (e.key === 'Home') j = 0
          else if (e.key === 'End') j = btns.length - 1
          else if (e.key === 'Delete') {
            close(list[i])
            setTimeout(() => document.querySelector<HTMLElement>('.tab.active .tab-label, .tab.shown .tab-label')?.focus())
          } else if (e.key === 'ArrowDown') {
            document.querySelector<HTMLElement>('.pane.focused .ProseMirror, .pane .ProseMirror')?.focus()
          } else return
          e.preventDefault()
          if (j !== i) {
            btns[j].focus()
            setTabs((t) => showIn(t, listOf(t, pane)[j], pane))
          }
        }}
      >
        {list.map((p) => {
          const n = vault.notes.get(p)
          const isShown = p === shownIn(tabs, pane)
          // la linguetta del riquadro attivo col filo dorato; quella mostrata nell'altro riquadro, chiara ma senza filo
          const i = list.indexOf(p)
          const mark =
            tabMark?.pane === pane ? (tabMark.index === i ? ' drop-before' : tabMark.index === list.length && i === list.length - 1 ? ' drop-after' : '') : ''
          const cls = 'tab' + (p === focusedPath ? ' active' : isShown ? ' shown' : '') + mark
          return (
            <div
              key={p}
              className={cls}
              role="presentation"
              draggable={window.lore.platform !== 'android'}
              onDragStart={(e) => {
                draggedTab.current = p
                e.dataTransfer.setData(TAB_DRAG, p)
                e.dataTransfer.effectAllowed = 'move'
              }}
              // tasto centrale: chiude (senza preventDefault, con tante schede partirebbe lo scorrimento automatico)
              onMouseDown={(e) => e.button === 1 && e.preventDefault()}
              onAuxClick={(e) => e.button === 1 && close(p)}
              onContextMenu={(e) => {
                e.preventDefault()
                dialogs.menu(e.clientX, e.clientY, [
                  tabs.split
                    ? { label: pane === 'main' ? 'Sposta a destra' : 'Sposta a sinistra', action: () => setTabs((t) => moveToOther(t, p)) }
                    : { label: 'Apri a destra (affiancata)', action: () => setTabs((t) => openBeside(t, p)) },
                  { separator: true, label: '' },
                  { label: 'Chiudi', action: () => close(p) },
                  { label: 'Chiudi le altre', action: () => setTabs((t) => closeOthers(t, p)) }
                ])
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={isShown}
                tabIndex={isShown ? 0 : -1}
                className="tab-label"
                title={p}
                // Alt+clic: la scheda passa nell'altro riquadro
                onClick={(e) => setTabs((t) => (e.altKey ? moveToOther(t, p) : showIn(t, p, pane)))}
              >
                {p === TIMELINE_TAB ? '⏳ Linea del tempo' : p === MANUSCRIPT_TAB ? '📖 Manoscritto' : <>{isScene(p) ? '✒' : n?.type?.icon} {n?.title ?? baseName(p)}</>}
              </button>
              <button type="button" className="tab-close" tabIndex={-1} aria-label={`Chiudi ${n?.title ?? p}`} onClick={() => close(p)}>
                ×
              </button>
            </div>
          )
        })}
      </div>
    )
  }

  const rootName = baseName((vault.root ?? '').replace(/\\/g, '/'))

  return (
    <div className={'app' + (sideOpen ? ' side-open' : '')}>
      {window.lore.platform !== 'android' && <KeyHints />}
      <header className="topbar">
        <div className="topbar-left">
          <button
            type="button"
            className="icon-button"
            aria-label={sideOpen ? 'Nascondi l\'elenco' : 'Mostra l\'elenco'}
            aria-expanded={sideOpen}
            title={titleWith(BS.toggleList)}
            {...buttonAttrs(BS.toggleList)}
            onClick={() => setSideOpen(!sideOpen)}
          >
            ☰
          </button>
          <span className="world-name" title={vault.root ?? ''}>
            {rootName}
          </span>
        </div>
        {tabs.split ? <div className="tabs tabs-spacer" /> : tabStrip('main')}
        {window.lore.platform !== 'android' && (
          <button
            type="button"
            className={'icon-button split-button' + (tabs.split ? ' on' : '')}
            title={tabs.split ? 'Chiudi la vista affiancata (Ctrl+\\)' : 'Affianca due schede (Ctrl+\\)'}
            {...keyAttrs(APP_SHORTCUTS.split)}
            aria-label="Vista affiancata"
            aria-pressed={tabs.split}
            onClick={() => setTabs(toggleSplit)}
          >
            ◫
          </button>
        )}
        <button
          type="button"
          className="icon-button"
          title={titleWith(APP_SHORTCUTS.manuscript)}
          {...keyAttrs(APP_SHORTCUTS.manuscript)}
          aria-label="Manoscritto"
          onClick={() => openPath(MANUSCRIPT_TAB, true)}
        >
          📖
        </button>
        <button
          type="button"
          className="icon-button"
          title={titleWith(APP_SHORTCUTS.timeline)}
          {...keyAttrs(APP_SHORTCUTS.timeline)}
          aria-label="Linea del tempo"
          onClick={() => openPath(TIMELINE_TAB, true)}
        >
          ⏳
        </button>
        <button
          type="button"
          className="icon-button"
          title={titleWith(APP_SHORTCUTS.search)}
          {...keyAttrs(APP_SHORTCUTS.search)}
          aria-label="Cerca"
          onClick={() => setSearchOpen(true)}
        >
          🔍
        </button>
        <button
          type="button"
          className="icon-button"
          title={titleWith(BS.closeWorld)}
          {...buttonAttrs(BS.closeWorld)}
          aria-label="Chiudi il mondo"
          onClick={() => {
            // le preferenze in attesa vanno scritte ora, finché il mondo aperto è ancora questo
            void flushWorldPrefs()
            vault.close()
          }}
        >
          ⏏
        </button>
        <SettingsButton />
      </header>
      <div className="main">
        {sideOpen && <div className="side-backdrop" onClick={() => setSideOpen(false)} />}
        <Sidebar activePath={focusedPath} onOpen={openPath} onRenamed={renamed} />
        <div
          className={'panes' + (tabs.split ? ' split' : '')}
          onDragOverCapture={(e) => {
            if (isTabDrag(e.dataTransfer)) {
              // una linguetta: sui lati divide (vista singola), sopra un riquadro ci va (vista divisa); il testo non la riceve mai
              if ((e.target as HTMLElement).closest('.tabs')) return
              e.stopPropagation()
              const z = tabZoneAt(e)
              if (z !== zone) setZone(z)
              if (tabMark) setTabMark(null)
              if (!z) return
              e.preventDefault()
              e.dataTransfer.dropEffect = 'move'
              return
            }
            if (!isTreeDrag(e.dataTransfer)) return
            const z = edgeAt(e)
            if (z !== zone && (z || zone === 'left' || zone === 'right')) setZone(z)
            if (!z) return
            // sui lati la pagina non riceve niente: si apre affiancata
            e.preventDefault()
            e.stopPropagation()
            e.dataTransfer.dropEffect = 'link'
          }}
          onDropCapture={(e) => {
            if (isTabDrag(e.dataTransfer)) {
              if ((e.target as HTMLElement).closest('.tabs')) return
              e.preventDefault()
              e.stopPropagation()
              // la zona si ricalcola dal punto di rilascio (lo stato potrebbe essere già stato azzerato)
              const z = tabZoneAt(e)
              if (z) dropOpen(e, z)
              else setZone(null)
              return
            }
            const z = isTreeDrag(e.dataTransfer) ? edgeAt(e) : null
            if (!z) return
            e.preventDefault()
            e.stopPropagation()
            dropOpen(e, z)
          }}
        >
          {dragging && !tabs.split && window.lore.platform !== 'android' && (
            <>
              <div className={'drop-edge left' + (zone === 'left' ? ' drop-on' : '')} aria-hidden="true">
                <span>Apri affiancata a sinistra</span>
              </div>
              <div className={'drop-edge right' + (zone === 'right' ? ' drop-on' : '')} aria-hidden="true">
                <span>Apri affiancata a destra</span>
              </div>
            </>
          )}
          {(tabs.split ? (['main', 'side'] as const) : (['main'] as const)).map((pane) => {
            const path = pane === 'main' ? tabs.active : tabs.side
            const focused = tabs.split && tabs.focus === pane
            const takeFocus = (): void => {
              if (tabs.split && tabs.focus !== pane) setTabs((t) => ({ ...t, focus: pane }))
            }
            const content = (
              <main
                key={pane}
                className={'content pane pane-' + pane + (focused ? ' focused' : '')}
                onMouseDownCapture={takeFocus}
                onFocusCapture={takeFocus}
              >
                <PaneContent
                  path={path}
                  side={pane === 'side'}
                  active={!tabs.split || tabs.focus === pane}
                  onOpenPath={paneOpeners[pane]}
                  onOpenLink={openLink}
                  onRenamed={renamed}
                  onCloseSplit={() => setTabs(toggleSplit)}
                />
              </main>
            )
            if (!tabs.split) return content
            return (
              <div
                key={pane}
                className={'pane-col pane-col-' + pane + (focused ? ' focused' : '') + (zone === 'pane-' + pane ? ' drop-pane' : '')}
                onMouseDownCapture={takeFocus}
              >
                {tabStrip(pane)}
                {content}
              </div>
            )
          })}
        </div>
      </div>
      <StatusBar />
      {searchOpen && <SearchDialog onClose={() => setSearchOpen(false)} onOpen={openPath} />}
      <TicReportPanel onOpen={openPath} />
    </div>
  )
}

interface PaneProps {
  path: string | null
  side: boolean
  /** Il riquadro attivo (o l'unico): la sua scena usa la barra di stato. */
  active: boolean
  onOpenPath: (path: string, newTab?: boolean) => void
  onOpenLink: (target: string, newTab: boolean) => void | Promise<void>
  onRenamed: (oldPath: string, newPath: string) => void
  onCloseSplit: () => void
}

/** Il contenuto di un riquadro: scheda, scena, manoscritto o linea del tempo. */
function PaneContent({ path, side, active, onOpenPath, onOpenLink, onRenamed, onCloseSplit }: PaneProps): React.JSX.Element {
  const note = path ? vault.notes.get(path) : undefined
  if (path === TIMELINE_TAB) return <TimelineView onOpen={onOpenPath} />
  if (path === MANUSCRIPT_TAB) return <ManuscriptView onOpen={onOpenPath} />
  if (note && isScene(note.path))
    return <WritingView key={note.path} note={note} active={active} onOpenLink={onOpenLink} onOpenPath={onOpenPath} onRenamed={onRenamed} />
  if (note) return <NoteView key={note.path} note={note} onOpenLink={onOpenLink} onOpenPath={onOpenPath} onRenamed={onRenamed} />
  if (side)
    return (
      <div className="empty">
        <p>Riquadro di destra: scegli una scheda dall'elenco o dalle linguette in alto e si apre qui.</p>
        <p className="hint">Il riquadro con il filo dorato è quello in cui si apre ciò che scegli. Alt+clic su una linguetta la manda a destra.</p>
        <button type="button" onClick={onCloseSplit}>
          Chiudi la vista affiancata
        </button>
      </div>
    )
  return (
    <div className="empty">
      <p>Scegli una scheda dall'elenco, oppure creane una nuova con il pulsante + accanto a un tipo.</p>
      {window.lore.platform === 'android' ? (
        <p className="hint">📖 manoscritto · 🔍 cerca · ⏳ linea del tempo · ☰ apre l'elenco delle schede</p>
      ) : (
        <p className="hint">
          Ctrl+Spazio cerca · Ctrl+M manoscritto · Ctrl+L linea del tempo · F6 passa da una zona all'altra · Ctrl+T dall'elenco al testo · Ctrl+Tab cambia
          scheda · Ctrl+W la chiude · Ctrl+\ affianca due schede
        </p>
      )}
    </div>
  )
}

/** Zone dell'interfaccia raggiungibili con F6 / Maiusc+F6, nell'ordine in cui compaiono. */
const ZONES: { box: string; target: string[] }[] = [
  { box: '.sidebar', target: ['.tree-row[tabindex="0"]', '.mst-row.active', '.mst-row', '.sidebar-search input'] },
  { box: '.tabs', target: ['.tab.active .tab-label', '.tab-label'] },
  { box: '.note-body', target: ['.pane.focused .note .ProseMirror', '.note .ProseMirror'] },
  { box: '.writing-page', target: ['.pane.focused .writing .ProseMirror', '.writing .ProseMirror'] },
  { box: '.note-side', target: ['.fields input, .fields select, .fields button', '.note-side summary'] }
]

function cycleZone(dir: 1 | -1, openSidebar: () => void): void {
  const here = ZONES.findIndex((z) => (document.activeElement as HTMLElement | null)?.closest(z.box))
  for (let step = 1; step <= ZONES.length; step++) {
    const z = ZONES[(((here < 0 ? (dir > 0 ? -1 : 0) : here) + dir * step) % ZONES.length + ZONES.length) % ZONES.length]
    if (z.box === '.sidebar' && !document.querySelector('.side-open')) {
      openSidebar()
      setTimeout(() => document.querySelector<HTMLElement>(z.target[0])?.focus())
      return
    }
    for (const sel of z.target) {
      const el = document.querySelector<HTMLElement>(sel)
      if (el && el.offsetParent !== null) {
        el.focus()
        return
      }
    }
  }
}
