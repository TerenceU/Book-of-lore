// Pannello «Tic di scrittura» a destra (dove sta il Dizionario): i tic di un libro, capitolo o scena, quante
// volte compaiono e dove. Un clic su un punto apre la scena e lo seleziona nell'editor; 📖 apre il Dizionario.

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { tokenize } from '@shared/proofing'
import { TIC_CATEGORIES, type Tic, type TicKind, TicMatcher, markdownParagraphs } from '@shared/tics'
import { vault } from '../store'
import { useEditorPrefs } from '../editorPrefs'
import { computeTics } from '../ticsStore'
import { openTicReport, revealTic, useTicReport } from '../ticReport'
import { DictionaryPanel } from './DictionaryPanel'

interface Place {
  path: string
  scene: string
  /** Quale volta nella scena (da 0). */
  nth: number
  before: string
  hit: string
  after: string
}

interface Row {
  tic: Tic
  places: Place[]
}

const MAX_PLACES = 300
const fmt = (n: number): string => n.toLocaleString('it-IT')

const KIND_LABEL: Record<TicKind, string> = {
  ...(Object.fromEntries(TIC_CATEGORIES.map((c) => [c.id, c.label])) as Record<Exclude<TicKind, 'lista'>, string>),
  lista: 'La tua lista'
}
const KIND_ORDER: TicKind[] = ['lista', 'parole', 'espressioni', 'gesti', 'filtro', 'inizi', 'punteggiatura']
const swatchOf = (k: TicKind): string => 'tc-' + k

type State = { state: 'loading' } | { state: 'error'; msg: string } | { state: 'ok'; rows: Row[]; words: number; scenes: number }

export function TicReportPanel({ onOpen }: { onOpen: (path: string, newTab: boolean) => void }): React.JSX.Element | null {
  const target = useTicReport()
  const prefs = useEditorPrefs()
  const [st, setSt] = useState<State>({ state: 'loading' })
  const [openId, setOpenId] = useState<string | null>(null)
  const [dictFor, setDictFor] = useState<string | null>(null)
  const [again, setAgain] = useState(0)
  const settingsKey = JSON.stringify(prefs.tics)

  useEffect(() => {
    if (!target) return
    let alive = true
    setSt({ state: 'loading' })
    ;(async () => {
      const { tics, scenes } = await computeTics(target.path, prefs.tics)
      const found = tics.filter((t) => t.count > 0)
      const m = new TicMatcher(found)
      const rows = new Map<string, Row>(found.map((t) => [t.id, { tic: t, places: [] }]))
      for (const s of scenes) {
        const nth = new Map<string, number>()
        for (const p of markdownParagraphs(vault.notes.get(s.path)?.body ?? '')) {
          for (const h of m.match(p, tokenize(p))) {
            const n = nth.get(h.tic.id) ?? 0
            nth.set(h.tic.id, n + 1)
            const row = rows.get(h.tic.id)!
            if (row.places.length >= MAX_PLACES) continue
            row.places.push({
              path: s.path,
              scene: s.name,
              nth: n,
              before: p.slice(Math.max(0, h.from - 40), h.from).replace(/^\S*\s/, '').replace(/￼/g, '…'),
              hit: p.slice(h.from, h.to),
              after: p.slice(h.to, h.to + 40).replace(/\s\S*$/, '').replace(/￼/g, '…')
            })
          }
        }
      }
      const list = [...rows.values()].sort((a, b) => KIND_ORDER.indexOf(a.tic.kind) - KIND_ORDER.indexOf(b.tic.kind) || b.tic.count - a.tic.count)
      if (alive) setSt({ state: 'ok', rows: list, words: scenes.reduce((n, s) => n + s.words, 0), scenes: scenes.length })
    })().catch((e: Error) => alive && setSt({ state: 'error', msg: e.message }))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.path, settingsKey, again])

  useEffect(() => {
    setOpenId(null)
    setDictFor(null)
  }, [target?.path])

  const groups = useMemo(() => {
    if (st.state !== 'ok') return []
    return KIND_ORDER.map((k) => ({ kind: k, rows: st.rows.filter((r) => r.tic.kind === k) })).filter((g) => g.rows.length)
  }, [st])

  if (!target) return null
  const close = (): void => openTicReport(null)
  const lista = prefs.tics.modo === 'lista'

  const go = (p: Place, tic: Tic): void => {
    revealTic(p.path, tic, p.nth)
    onOpen(p.path, false)
  }

  const row = (r: Row): React.JSX.Element => {
    const isOpen = openId === r.tic.id
    // le volte raggruppate per scena
    const byScene: { path: string; scene: string; places: Place[] }[] = []
    if (isOpen)
      for (const p of r.places) {
        const last = byScene[byScene.length - 1]
        if (last && last.path === p.path) last.places.push(p)
        else byScene.push({ path: p.path, scene: p.scene, places: [p] })
      }
    const word = r.tic.punct ? null : r.tic.label.replace(/[*…]$/g, '').split(',')[0].trim()
    return (
      <li key={r.tic.id} className="tr-row">
        <button type="button" className="cm-group-head" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : r.tic.id)}>
          <span className={'cm-swatch ' + swatchOf(r.tic.kind)} />
          <span className="tr-label">{r.tic.label}</span>
          <span className="cm-count">{fmt(r.tic.count)}</span>
          <span className="cm-caret">{isOpen ? '▾' : '▸'}</span>
        </button>
        {isOpen && (
          <div className="tr-detail">
            <p className="tr-why">{r.tic.why}</p>
            {word && (
              <button type="button" className="link-button" onClick={() => setDictFor(word)}>
                📖 Cerca alternative nel Dizionario
              </button>
            )}
            {byScene.map((g) => (
              <div key={g.path} className="tr-scene">
                <div className="tr-scene-name">{g.scene}</div>
                <ul className="cm-list">
                  {g.places.map((p) => (
                    <li key={p.nth}>
                      <button type="button" title="Mostra nel testo" onClick={() => go(p, r.tic)}>
                        <span className="cm-snip">
                          …{p.before}
                          <b>{p.hit}</b>
                          {p.after}…
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {r.places.length < r.tic.count && <p className="cm-more">Mostrate le prime {MAX_PLACES} volte.</p>}
          </div>
        )}
      </li>
    )
  }

  return createPortal(
    <>
      <aside
        className="dict-panel tic-panel"
        aria-label="Tic di scrittura"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            close()
          }
        }}
      >
        <header className="dict-head">
          <span className="tr-title" title={target.path}>
            Tic · {target.name}
          </span>
          <button type="button" title="Cerca di nuovo" aria-label="Cerca di nuovo" onClick={() => setAgain((n) => n + 1)}>
            ↻
          </button>
          <button type="button" className="dict-close" title="Chiudi (Esc)" aria-label="Chiudi" onClick={close}>
            ✕
          </button>
        </header>
        <div className="dict-body">
          {st.state === 'loading' && <p className="cm-empty">Cerco i tic…</p>}
          {st.state === 'error' && <p className="cm-empty">Ricerca non riuscita: {st.msg}</p>}
          {st.state === 'ok' && (
            <>
              <p className="tr-summary">
                {fmt(st.words)} parole in {fmt(st.scenes)} {st.scenes === 1 ? 'scena' : 'scene'} ·{' '}
                {lista ? 'tic della tua lista' : `ricerca automatica, sensibilità ${prefs.tics.sensibilita}`}
              </p>
              {lista && !prefs.tics.lista.trim() && <p className="cm-empty">La lista è vuota: scrivi i tuoi tic in Opzioni › Manoscritto › Ricerca tic.</p>}
              {groups.length === 0 && (!lista || prefs.tics.lista.trim()) && <p className="cm-empty">Nessun tic trovato.</p>}
              {groups.map((g) => (
                <section key={g.kind}>
                  <h3>{KIND_LABEL[g.kind]}</h3>
                  <ul className="tr-list">{g.rows.map(row)}</ul>
                </section>
              ))}
            </>
          )}
        </div>
      </aside>
      {dictFor !== null && <DictionaryPanel target={{ query: dictFor, current: null, original: null }} onPick={() => undefined} onClose={() => setDictFor(null)} />}
    </>,
    document.body
  )
}

