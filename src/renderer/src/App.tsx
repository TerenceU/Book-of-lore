import { useCallback, useEffect, useState } from 'react'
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
import { startAutoExport, stopAutoExport } from './autoExport'
import { isScene } from '@shared/manuscript'
import { libriRoot } from './libri'
import { openMenuAtFocus } from './keyMenu'

/** Schede che non sono file (es. la linea del tempo). */
const isVirtual = (p: string): boolean => p.startsWith("::")
import type { ImportReport } from '@shared/api'

interface Tabs {
  list: string[]
  active: string | null
}

const tabsKey = (): string => `bol-tabs:${vault.root}`

export function App(): React.JSX.Element {
  useVault()
  const [loading, setLoading] = useState(true)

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
      {loading ? (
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
      const t = JSON.parse(localStorage.getItem(tabsKey()) ?? '') as Tabs
      const list = t.list.filter((p) => isVirtual(p) || vault.notes.has(p))
      return { list, active: t.active && list.includes(t.active) ? t.active : (list[0] ?? null) }
    } catch {
      return { list: [], active: null }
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

  useEffect(() => localStorage.setItem(tabsKey(), JSON.stringify(tabs)), [tabs])

  // schede spostate seguono il file; quelle eliminate si chiudono
  const missing = tabs.list.filter((p) => !isVirtual(p) && !vault.notes.has(p))
  useEffect(() => {
    if (!missing.length) return
    setTabs((t) => {
      const map = (p: string | null): string | null => (p ? (isVirtual(p) ? p : (vault.currentPath(p) ?? null)) : null)
      const list = [...new Set(t.list.map(map).filter((p): p is string => !!p))]
      const active = map(t.active)
      return { list, active: active && list.includes(active) ? active : (list[list.length - 1] ?? null) }
    })
  }, [missing.join('|')])

  const openPath = useCallback((path: string, newTab: boolean) => {
    setTabs((t) => {
      if (t.list.includes(path)) return { ...t, active: path }
      const list = [...t.list]
      const i = t.active ? list.indexOf(t.active) : -1
      // senza Ctrl la scheda attiva viene sostituita, come in un browser
      if (!newTab && i >= 0) list[i] = path
      else list.splice(i + 1, 0, path)
      return { list, active: path }
    })
    if (window.innerWidth <= 900) setSideOpen(false)
  }, [])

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
    setTabs((t) => ({ list: t.list.map(map), active: t.active && map(t.active) }))
  }, [])

  // la vecchia cartella «Capitoli» ora si chiama «Libri»: si chiede una volta sola se rinominarla
  useEffect(() => {
    const old = libriRoot()
    if (old.toLowerCase() === 'libri') return
    const key = `bol-libri-chiesto:${vault.root}`
    try {
      if (localStorage.getItem(key)) return
      localStorage.setItem(key, '1')
    } catch {
      return
    }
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

  const close = (path: string): void =>
    setTabs((t) => {
      const i = t.list.indexOf(path)
      const list = t.list.filter((p) => p !== path)
      const active = t.active === path ? (list[i] ?? list[i - 1] ?? null) : t.active
      return { list, active }
    })

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'F6' && !document.querySelector('.modal-back')) {
        e.preventDefault()
        cycleZone(e.shiftKey ? -1 : 1, () => setSideOpen(true))
        return
      }
      if (!e.ctrlKey && !e.metaKey) return
      // Ctrl+. : il menu del tasto destro, da tastiera
      if (e.key === '.' || e.code === 'Period') {
        if (openMenuAtFocus()) e.preventDefault()
        return
      }
      if (!e.ctrlKey) return
      if (e.code === 'Space' || (e.shiftKey && (e.key === 'f' || e.key === 'F'))) setSearchOpen((o) => !o)
      else if (e.key === 'l' || e.key === 'L') openPath(TIMELINE_TAB, true)
      else if (e.key === 'm' || e.key === 'M') openPath(MANUSCRIPT_TAB, true)
      else if (e.key === 'w' || e.key === 'W') {
        if (tabs.active) close(tabs.active)
      } else if (e.key === 'Tab' && tabs.list.length > 1) {
        const i = tabs.list.indexOf(tabs.active ?? '')
        const n = (i + (e.shiftKey ? -1 : 1) + tabs.list.length) % tabs.list.length
        setTabs({ ...tabs, active: tabs.list[n] })
      } else if (e.key === 't' || e.key === 'T') {
        // Ctrl+T: dall'albero al testo e ritorno
        const inTree = (document.activeElement as HTMLElement | null)?.closest('.sidebar')
        if (inTree) document.querySelector<HTMLElement>('.note .ProseMirror')?.focus()
        else {
          setSideOpen(true)
          setTimeout(() => {
            const row = document.querySelector<HTMLElement>('.tree-row.active') ?? document.querySelector<HTMLElement>('.tree-row')
            row?.focus()
          })
        }
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const active = tabs.active ? vault.notes.get(tabs.active) : undefined
  const rootName = baseName((vault.root ?? '').replace(/\\/g, '/'))

  return (
    <div className={'app' + (sideOpen ? ' side-open' : '')}>
      <header className="topbar">
        <button
          type="button"
          className="icon-button"
          aria-label={sideOpen ? 'Nascondi l\'elenco' : 'Mostra l\'elenco'}
          aria-expanded={sideOpen}
          onClick={() => setSideOpen(!sideOpen)}
        >
          ☰
        </button>
        <span className="world-name" title={vault.root ?? ''}>
          {rootName}
        </span>
        <div
          className="tabs"
          role="tablist"
          aria-label="Schede aperte"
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
              close(tabs.list[i])
              setTimeout(() => document.querySelector<HTMLElement>('.tab.active .tab-label')?.focus())
            } else if (e.key === 'ArrowDown') {
              document.querySelector<HTMLElement>('.note .ProseMirror')?.focus()
            } else return
            e.preventDefault()
            if (j !== i) {
              btns[j].focus()
              setTabs({ ...tabs, active: tabs.list[j] })
            }
          }}
        >
          {tabs.list.map((p) => {
            const n = vault.notes.get(p)
            return (
              <div key={p} className={'tab' + (p === tabs.active ? ' active' : '')} role="presentation">
                <button
                  type="button"
                  role="tab"
                  aria-selected={p === tabs.active}
                  tabIndex={p === tabs.active ? 0 : -1}
                  className="tab-label"
                  title={p}
                  onClick={() => setTabs({ ...tabs, active: p })}
                  onAuxClick={(e) => e.button === 1 && close(p)}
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
        <button
          type="button"
          className="icon-button"
          title="Manoscritto (Ctrl+M)"
          aria-label="Manoscritto"
          onClick={() => openPath(MANUSCRIPT_TAB, true)}
        >
          📖
        </button>
        <button
          type="button"
          className="icon-button"
          title="Linea del tempo (Ctrl+L)"
          aria-label="Linea del tempo"
          onClick={() => openPath(TIMELINE_TAB, true)}
        >
          ⏳
        </button>
        <button
          type="button"
          className="icon-button"
          title="Cerca (Ctrl+Spazio)"
          aria-label="Cerca"
          onClick={() => setSearchOpen(true)}
        >
          🔍
        </button>
        <button
          type="button"
          className="icon-button"
          title="Chiudi il mondo"
          aria-label="Chiudi il mondo"
          onClick={() => vault.close()}
        >
          ⏏
        </button>
        <SettingsButton />
      </header>
      <div className="main">
        {sideOpen && <div className="side-backdrop" onClick={() => setSideOpen(false)} />}
        <Sidebar activePath={tabs.active} onOpen={openPath} onRenamed={renamed} />
        <main className="content">
          {tabs.active === TIMELINE_TAB ? (
            <TimelineView onOpen={openPath} />
          ) : tabs.active === MANUSCRIPT_TAB ? (
            <ManuscriptView onOpen={openPath} />
          ) : active && isScene(active.path) ? (
            <WritingView key={active.path} note={active} onOpenLink={openLink} onOpenPath={openPath} onRenamed={renamed} />
          ) : active ? (
            <NoteView key={active.path} note={active} onOpenLink={openLink} onOpenPath={openPath} onRenamed={renamed} />
          ) : (
            <div className="empty">
              <p>Scegli una scheda dall'elenco, oppure creane una nuova con il pulsante + accanto a un tipo.</p>
              {window.lore.platform === 'android' ? (
                <p className="hint">📖 manoscritto · 🔍 cerca · ⏳ linea del tempo · ☰ apre l'elenco delle schede</p>
              ) : (
                <p className="hint">Ctrl+Spazio cerca · Ctrl+M manoscritto · Ctrl+L linea del tempo · F6 passa da una zona all'altra · Ctrl+T dall'elenco al testo · Ctrl+Tab cambia scheda · Ctrl+W la chiude</p>
              )}
            </div>
          )}
        </main>
      </div>
      {searchOpen && <SearchDialog onClose={() => setSearchOpen(false)} onOpen={openPath} />}
    </div>
  )
}

/** Zone dell'interfaccia raggiungibili con F6 / Maiusc+F6, nell'ordine in cui compaiono. */
const ZONES: { box: string; target: string[] }[] = [
  { box: '.sidebar', target: ['.tree-row[tabindex="0"]', '.mst-row.active', '.mst-row', '.sidebar-search input'] },
  { box: '.tabs', target: ['.tab.active .tab-label', '.tab-label'] },
  { box: '.note-body', target: ['.note .ProseMirror'] },
  { box: '.writing-page', target: ['.writing .ProseMirror'] },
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
