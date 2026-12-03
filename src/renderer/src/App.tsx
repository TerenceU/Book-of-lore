import { useCallback, useEffect, useState } from 'react'
import { baseName } from '@shared/links'
import { vault, useVault } from './store'
import { Sidebar } from './ui/Sidebar'
import { NoteView } from './ui/NoteView'
import { useDialogs, Modal } from './ui/dialogs'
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

  if (loading) return <div className="splash">Book Of Lore</div>
  return vault.root ? <Workspace key={vault.root} /> : <Welcome />
}

function Welcome(): React.JSX.Element {
  const dialogs = useDialogs()
  const [recent, setRecent] = useState<string[]>([])
  const [report, setReport] = useState<ImportReport | null>(null)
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
      <div className="welcome-card">
        <h1>Book Of Lore</h1>
        <p className="welcome-sub">Il libro dei tuoi mondi</p>
        <div className="welcome-actions">
          <button type="button" className="primary" onClick={async () => open(await window.lore.choose())}>
            Apri la cartella di un mondo…
          </button>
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
        </div>
        <p className="welcome-hint">
          Un mondo è una normale cartella di file Markdown: puoi aprirla anche con Obsidian. Per crearne uno nuovo scegli una
          cartella vuota.
        </p>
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
      const list = t.list.filter((p) => vault.notes.has(p))
      return { list, active: t.active && list.includes(t.active) ? t.active : (list[0] ?? null) }
    } catch {
      return { list: [], active: null }
    }
  })
  const [sideOpen, setSideOpen] = useState(() => window.innerWidth > 900)
  useVault()

  useEffect(() => localStorage.setItem(tabsKey(), JSON.stringify(tabs)), [tabs])

  // schede spostate seguono il file; quelle eliminate si chiudono
  const missing = tabs.list.filter((p) => !vault.notes.has(p))
  useEffect(() => {
    if (!missing.length) return
    setTabs((t) => {
      const map = (p: string | null): string | null => (p ? (vault.currentPath(p) ?? null) : null)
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

  const close = (path: string): void =>
    setTabs((t) => {
      const i = t.list.indexOf(path)
      const list = t.list.filter((p) => p !== path)
      const active = t.active === path ? (list[i] ?? list[i - 1] ?? null) : t.active
      return { list, active }
    })

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!e.ctrlKey) return
      if (e.key === 'w' || e.key === 'W') {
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
        <div className="tabs" role="tablist">
          {tabs.list.map((p) => {
            const n = vault.notes.get(p)
            return (
              <div key={p} className={'tab' + (p === tabs.active ? ' active' : '')} role="presentation">
                <button
                  type="button"
                  role="tab"
                  aria-selected={p === tabs.active}
                  className="tab-label"
                  title={p}
                  onClick={() => setTabs({ ...tabs, active: p })}
                  onAuxClick={(e) => e.button === 1 && close(p)}
                >
                  {n?.type?.icon} {n?.title ?? baseName(p)}
                </button>
                <button type="button" className="tab-close" aria-label={`Chiudi ${n?.title ?? p}`} onClick={() => close(p)}>
                  ×
                </button>
              </div>
            )
          })}
        </div>
        <button
          type="button"
          className="icon-button"
          title="Chiudi il mondo"
          aria-label="Chiudi il mondo"
          onClick={() => vault.close()}
        >
          ⏏
        </button>
      </header>
      <div className="main">
        {sideOpen && <div className="side-backdrop" onClick={() => setSideOpen(false)} />}
        <Sidebar activePath={tabs.active} onOpen={openPath} onRenamed={renamed} />
        <main className="content">
          {active ? (
            <NoteView key={active.path} note={active} onOpenLink={openLink} onOpenPath={openPath} onRenamed={renamed} />
          ) : (
            <div className="empty">
              <p>Scegli una scheda dall'elenco, oppure creane una nuova con il pulsante + accanto a un tipo.</p>
              <p className="hint">Ctrl+T passa dall'elenco al testo · Ctrl+Tab cambia scheda · Ctrl+W la chiude</p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
