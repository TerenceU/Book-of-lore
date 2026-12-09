// Pannello «Dizionario» sulla destra: sinonimi, significati, contrari, parole collegate per una parola
// o una frase. Un clic su una parola la mette nel testo al posto della selezione; «›» la cerca a sua volta.

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type Thesaurus, contentWords } from '@shared/thesaurus'
import type { WikiEntry } from '@shared/wiktionary'
import { type Described, describedBy, getThesaurus, wikiEntriesMany } from '../dictionary'

export interface DictionaryTarget {
  /** Il testo da cercare (all'inizio: quello selezionato). */
  query: string
  /** Il testo che c'è adesso nel punto da sostituire, e quello di partenza (null: niente da sostituire). */
  current: string | null
  original: string | null
}

interface Props {
  target: DictionaryTarget
  onPick: (word: string) => void
  onClose: () => void
}

type Online = { state: 'loading' } | { state: 'error'; busy: boolean } | { state: 'ok'; entries: WikiEntry[]; described: Described[]; perWord: Map<string, WikiEntry[]> }

export function DictionaryPanel({ target, onPick, onClose }: Props): React.JSX.Element {
  const [history, setHistory] = useState<string[]>([target.query])
  const [input, setInput] = useState(target.query)
  const [thes, setThes] = useState<Thesaurus | null>(null)
  const [thesError, setThesError] = useState(false)
  const [online, setOnline] = useState<Online>({ state: 'loading' })
  const [retry, setRetry] = useState(0)
  const panel = useRef<HTMLElement>(null)
  const term = history[history.length - 1]

  // nuova selezione dal testo: si riparte da quella
  useEffect(() => {
    setHistory([target.query])
    setInput(target.query)
  }, [target.query])

  useEffect(() => {
    getThesaurus().then(setThes, () => setThesError(true))
  }, [])

  useEffect(() => {
    setInput(term)
    panel.current?.querySelector('.dict-body')?.scrollTo(0, 0)
    const words = contentWords(term)
    const lookFor = words.length ? words : [term.toLowerCase()]
    const phrase = lookFor.length > 1
    let alive = true
    setOnline({ state: 'loading' })
    ;(async () => {
      const parts = phrase ? lookFor.slice(0, 6) : []
      // tutte le voci con una richiesta sola (Wikimedia blocca chi ne fa troppe)
      const [all, described] = await Promise.all([
        wikiEntriesMany([term, ...parts]),
        describedBy(term, lookFor)
      ])
      if (!alive) return
      const perWord = new Map<string, WikiEntry[]>(parts.map((w) => [w, all.get(w) ?? []]))
      setOnline({ state: 'ok', entries: all.get(term.trim().toLowerCase()) ?? [], described, perWord })
    })().catch((err: Error) => alive && setOnline({ state: 'error', busy: err.message === 'busy' }))
    return () => {
      alive = false
    }
  }, [term, retry])

  const go = (w: string): void => {
    const t = w.trim()
    if (t && t !== term) setHistory((h) => [...h, t])
  }

  const words = contentWords(term)
  const phrase = words.length > 1
  const canReplace = target.current !== null
  const shown = new Set<string>([term.toLowerCase()])

  /** Una parola: clic = nel testo (o cerca, se non c'è niente da sostituire); › = cerca. */
  const chip = (w: string, key?: string): React.JSX.Element => {
    shown.add(w.toLowerCase())
    return (
      <span className="dict-chip" key={key ?? w}>
        <button type="button" className="dict-word" title={canReplace ? `Metti «${w}» nel testo` : `Cerca «${w}»`} onClick={() => (canReplace ? onPick(w) : go(w))}>
          {w}
        </button>
        {canReplace && (
          <button type="button" className="dict-go" title={`Cerca «${w}»`} aria-label={`Cerca ${w}`} onClick={() => go(w)}>
            ›
          </button>
        )}
      </span>
    )
  }
  /** Solo le parole non ancora mostrate più su. */
  const fresh = (ws: string[]): string[] => {
    const seen = new Set<string>()
    return ws.filter((w) => {
      const k = w.toLowerCase()
      if (shown.has(k) || seen.has(k)) return false
      seen.add(k)
      return true
    })
  }
  const chips = (ws: string[]): React.JSX.Element | null => {
    const list = fresh(ws)
    return list.length ? <div className="dict-chips">{list.map((w) => chip(w))}</div> : null
  }

  const thesSection = (word: string): React.JSX.Element | null => {
    const e = thes?.lookup(word)
    if (!e) return null
    return (
      <>
        {e.word.toLowerCase() !== word.toLowerCase() && <p className="dict-note">Da «{e.word}»</p>}
        {e.senses.map((s, i) => {
          const c = chips(s.words)
          return c ? (
            <div className="dict-sense" key={i}>
              {(s.pos || s.gloss) && (
                <div className="dict-sense-label">
                  {s.pos}
                  {s.pos && s.gloss ? ' · ' : ''}
                  {s.gloss}
                </div>
              )}
              {c}
            </div>
          ) : null
        })}
      </>
    )
  }

  // ---- contenuto ----
  const entries = online.state === 'ok' ? online.entries : []
  const offlineMain = thes ? thesSection(term) : null
  const wikiSyn = chips(entries.flatMap((e) => e.sinonimi))
  const contrari = chips(entries.flatMap((e) => e.contrari))
  const described = online.state === 'ok' ? online.described.filter((d) => !shown.has(d.word.toLowerCase())) : []
  for (const d of described) shown.add(d.word.toLowerCase())
  const related = chips([...entries.flatMap((e) => e.collegate), ...(thes && !phrase ? thes.related(term, 24) : [])])

  return createPortal(
    <aside
      ref={panel}
      className="dict-panel"
      aria-label="Dizionario"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          onClose()
        }
      }}
    >
      <header className="dict-head">
        <button type="button" className="dict-back" disabled={history.length < 2} title="Indietro" aria-label="Indietro" onClick={() => setHistory((h) => h.slice(0, -1))}>
          ‹
        </button>
        <form
          className="dict-search"
          onSubmit={(e) => {
            e.preventDefault()
            go(input)
          }}
        >
          <input value={input} onChange={(e) => setInput(e.target.value)} aria-label="Parola o frase da cercare" placeholder="Parola o frase…" />
        </form>
        <button type="button" className="dict-close" title="Chiudi (Esc)" aria-label="Chiudi" onClick={onClose}>
          ✕
        </button>
      </header>
      {canReplace && (
        <div className="dict-target">
          Clic su una parola per metterla al posto di «{target.current}»
          {target.original !== null && target.original !== target.current && (
            <button type="button" className="link-button" onClick={() => onPick(target.original!)}>
              rimetti «{target.original}»
            </button>
          )}
        </div>
      )}
      <div className="dict-body">
        {!thes && !thesError && <p className="dict-note">Carico il dizionario…</p>}
        {thesError && <p className="dict-note">Il dizionario dei sinonimi non si è caricato.</p>}

        {offlineMain && (
          <section>
            <h3>Sinonimi</h3>
            {offlineMain}
          </section>
        )}

        {entries.some((e) => e.senses.length) && (
          <section>
            <h3>Significato</h3>
            {entries.map((e) =>
              e.senses.map((s, i) => <Meaning key={e.title + i} title={entries.length > 1 || e.title !== term.toLowerCase() ? e.title : ''} pos={s.pos} defs={s.defs} />)
            )}
          </section>
        )}

        {wikiSyn && (
          <section>
            <h3>{offlineMain ? 'Altri sinonimi' : 'Sinonimi'}</h3>
            {wikiSyn}
          </section>
        )}

        {contrari && (
          <section>
            <h3>Contrari</h3>
            {contrari}
          </section>
        )}

        {described.length > 0 && (
          <section>
            <h3>{phrase ? 'Parole che lo dicono' : 'Parole che la nominano'}</h3>
            <ul className="dict-described">
              {described.map((d) => (
                <li key={d.word}>
                  {chip(d.word)}
                  <span className="dict-def">{d.def}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {related && (
          <section>
            <h3>Parole collegate</h3>
            {related}
          </section>
        )}

        {phrase &&
          words.slice(0, 6).map((w) => {
            const off = thes ? thesSection(w) : null
            const we = online.state === 'ok' ? (online.perWord.get(w) ?? []) : []
            const syn = chips(we.flatMap((e) => [...e.sinonimi, ...e.collegate]))
            if (!off && !syn) return null
            return (
              <details key={w} className="dict-word-part">
                <summary>
                  Per «{w}»
                  <button type="button" className="link-button" onClick={() => go(w)}>
                    cerca
                  </button>
                </summary>
                {off}
                {syn}
              </details>
            )
          })}

        {online.state === 'loading' && <p className="dict-note">Cerco nel Wikizionario…</p>}
        {online.state === 'error' && (
          <p className="dict-note">
            {online.busy
              ? 'Il Wikizionario chiede di aspettare un momento (troppe ricerche di fila): riprova tra poco.'
              : 'Wikizionario non raggiungibile (serve internet): qui sopra solo il dizionario incluso.'}
            {' '}
            <button type="button" className="link-button" onClick={() => setRetry((n) => n + 1)}>
              Riprova
            </button>
          </p>
        )}
        {online.state === 'ok' && thes && !offlineMain && !entries.length && !described.length && !related && !phrase && (
          <p className="dict-note">Niente per «{term}». Prova con un'altra forma (es. il singolare, l'infinito).</p>
        )}
        <p className="dict-credits">Sinonimi: thesaurus di LibreOffice (GPL 3). Significati: Wikizionario (CC BY-SA).</p>
      </div>
    </aside>,
    document.body
  )
}

function Meaning({ title, pos, defs }: { title: string; pos: string; defs: string[] }): React.JSX.Element {
  const [all, setAll] = useState(false)
  const list = all ? defs : defs.slice(0, 4)
  return (
    <div className="dict-meaning">
      <div className="dict-sense-label">
        {title && <b>{title}</b>}
        {title && pos ? ' · ' : ''}
        {pos}
      </div>
      <ol>
        {list.map((d, i) => (
          <li key={i}>{d}</li>
        ))}
      </ol>
      {defs.length > 4 && (
        <button type="button" className="link-button" onClick={() => setAll(!all)}>
          {all ? 'meno' : `altri ${defs.length - 4}`}
        </button>
      )}
    </div>
  )
}
