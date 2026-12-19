import { useEffect, useMemo, useRef, useState } from 'react'
import { SearchIndex, SearchHit } from '@shared/search'
import { TYPES, TYPE_BY_ID } from '@shared/schema'
import { vault } from '../store'
import { Modal } from './dialogs'
import { revealIn } from '../editor/reveal'
import { locateNeedles } from '../editor/findReplace'

// Un solo indice per tutta l'app, aggiornato solo per le schede cambiate.
let index = new SearchIndex()
let indexRoot: string | null = null

export function syncIndex(): SearchIndex {
  if (indexRoot !== vault.root) {
    index = new SearchIndex()
    indexRoot = vault.root
  }
  for (const p of index.paths()) if (!vault.notes.has(p)) index.remove(p)
  for (const n of vault.notes.values())
    index.set({ path: n.path, title: n.title, type: n.type?.id, fm: n.fm, body: n.body }, n.text)
  return index
}

const LAST_QUERY = 'bol-search'

export function SearchDialog({
  onClose,
  onOpen
}: {
  onClose: () => void
  onOpen: (path: string, newTab: boolean) => void
}): React.JSX.Element {
  const [query, setQuery] = useState(() => sessionStorage.getItem(LAST_QUERY) ?? '')
  const [type, setType] = useState('')
  const [sel, setSel] = useState(0)
  /** Le schede di cui si vedono tutti i punti del testo. */
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLUListElement>(null)

  const idx = useMemo(() => syncIndex(), [])
  const hits: SearchHit[] = useMemo(() => idx.search(query, { type: type || undefined, limit: 80 }), [idx, query, type])

  useEffect(() => {
    input.current?.focus()
    input.current?.select()
  }, [])
  useEffect(() => {
    sessionStorage.setItem(LAST_QUERY, query)
    setSel(0)
    setExpanded(new Set())
  }, [query, type])
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  /** Apre la scheda e, se la parola è nel testo, ci porta il cursore (la volta `nth`, da 0). */
  const open = (h: SearchHit | undefined, newTab: boolean, nth = 0): void => {
    if (!h) return
    onOpen(h.path, newTab)
    onClose()
    if (!h.count) return
    const needles = h.needles
    // dopo che la finestra si è chiusa, così il cursore resta nel testo
    window.setTimeout(() => revealIn(h.path, (doc) => locateNeedles(doc, needles, nth)))
  }
  const toggle = (path: string): void =>
    setExpanded((s) => {
      const n = new Set(s)
      if (n.has(path)) n.delete(path)
      else n.add(path)
      return n
    })

  return (
    <Modal title="Cerca nel mondo" onClose={onClose} wide>
      <div
        className="search"
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setSel((s) => Math.min(s + 1, hits.length - 1))
          else if (e.key === 'ArrowUp') setSel((s) => Math.max(s - 1, 0))
          else if (e.key === 'PageDown') setSel((s) => Math.min(s + 8, hits.length - 1))
          else if (e.key === 'PageUp') setSel((s) => Math.max(s - 8, 0))
          else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('.hit-more, .hit-matches')) open(hits[sel], e.ctrlKey || e.metaKey)
          else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && caretAtEnd(e.target) && hits[sel]?.count > 1) {
            const p = hits[sel].path
            if (expanded.has(p) !== (e.key === 'ArrowRight')) toggle(p)
          } else return
          e.preventDefault()
        }}
      >
        <div className="search-bar">
          <input
            ref={input}
            type="search"
            aria-label="Testo da cercare"
            placeholder='Parole da cercare; "frase esatta" tra virgolette'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="Tipo di scheda" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Tutti i tipi</option>
            {TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.icon} {t.plural}
              </option>
            ))}
          </select>
        </div>
        <p className="search-count" aria-live="polite">
          {query.trim() ? (hits.length ? `${hits.length}${hits.length === 80 ? '+' : ''} risultati` : 'Nessun risultato') : 'Cerca in titoli, altri nomi, campi e testo.'}
        </p>
        <ul className="search-results" ref={list} role="listbox" aria-label="Risultati">
          {hits.map((h, i) => (
            <li
              key={h.path}
              data-i={i}
              role="option"
              aria-selected={i === sel}
              className={i === sel ? 'sel' : ''}
              onMouseMove={() => setSel(i)}
              onClick={(e) => open(h, e.ctrlKey || e.metaKey)}
            >
              <div className="hit-head">
                <span aria-hidden>{(h.type && TYPE_BY_ID.get(h.type)?.icon) || '📄'}</span>
                <b>{h.title}</b>
                <span className="hit-where">{h.where !== 'titolo' ? `nel ${h.where === 'nomi' ? 'nome' : h.where === 'campi' ? 'campo' : 'testo'}` : ''}</span>
                <span className="hit-path">{h.path.split('/').slice(0, -1).join(' › ')}</span>
              </div>
              {h.snippet.length > 0 && (
                <div className="hit-snippet">
                  <Snippet segs={h.snippet} />
                </div>
              )}
              {h.count > 1 && (
                <button
                  type="button"
                  className="hit-more"
                  aria-expanded={expanded.has(h.path)}
                  onClick={(e) => {
                    e.stopPropagation()
                    toggle(h.path)
                  }}
                >
                  {expanded.has(h.path) ? '▾' : '▸'} {h.count} volte nel testo
                </button>
              )}
              {expanded.has(h.path) && (
                <ol className="hit-matches">
                  {h.matches.map((m) => (
                    <li key={m.nth}>
                      <button
                        type="button"
                        title="Vai a questo punto (Ctrl+clic: in una nuova scheda)"
                        onClick={(e) => {
                          e.stopPropagation()
                          open(h, e.ctrlKey || e.metaKey, m.nth)
                        }}
                      >
                        <Snippet segs={m.snippet} />
                      </button>
                    </li>
                  ))}
                  {h.count > h.matches.length && <li className="hit-matches-more">… e altre {h.count - h.matches.length}</li>}
                </ol>
              )}
            </li>
          ))}
        </ul>
        <p className="hint">↑↓ per scegliere · Invio porta alla parola · Ctrl+Invio in una nuova scheda · → mostra tutti i punti · Esc chiude</p>
      </div>
    </Modal>
  )
}

function Snippet({ segs }: { segs: SearchHit['snippet'] }): React.JSX.Element {
  return <>{segs.map((s, j) => (s.mark ? <mark key={j}>{s.text}</mark> : <span key={j}>{s.text}</span>))}</>
}

/** Le frecce ← → aprono e chiudono l'elenco dei punti solo se non servono a muovere il cursore nella casella. */
function caretAtEnd(t: EventTarget): boolean {
  if (!(t instanceof HTMLInputElement)) return true
  return t.selectionStart === t.value.length && t.selectionEnd === t.value.length
}
