// Menu di scelta dell'app al posto dei <datalist> del sistema (neri, e che uscivano dalla finestra):
// - MultiPicker: più scelte, con caselle e ricerca; resta aperto finché non si clicca fuori o si preme Esc
// - ComboInput: una casella di testo con i suggerimenti sotto (si sceglie con un clic o con le frecce)
// Il riquadro sta sempre dentro la finestra: sotto se c'è posto, altrimenti sopra, con lo scorrimento.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const MARGIN = 8
const MAX_H = 320

/** Riquadro sotto (o sopra) `anchor`, dentro la finestra. Si chiude cliccando fuori o con Esc. */
function Popover({ anchor, onClose, children, label }: { anchor: HTMLElement; onClose: () => void; children: React.ReactNode; label: string }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  close.current = onClose

  const place = (): void => {
    const b = box.current
    if (!b) return
    const r = anchor.getBoundingClientRect()
    const below = window.innerHeight - r.bottom - MARGIN * 2
    const above = r.top - MARGIN * 2
    const up = below < 180 && above > below
    const maxH = Math.max(120, Math.min(MAX_H, up ? above : below))
    b.style.maxHeight = `${maxH}px`
    b.style.minWidth = `${Math.max(r.width, 220)}px`
    const width = b.getBoundingClientRect().width
    b.style.left = `${Math.max(MARGIN, Math.min(r.left, window.innerWidth - width - MARGIN))}px`
    const h = Math.min(b.scrollHeight, maxH)
    b.style.top = `${up ? Math.max(MARGIN, r.top - 4 - h) : r.bottom + 4}px`
  }

  useLayoutEffect(place)
  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      const t = e.target as Node
      if (!box.current?.contains(t) && !anchor.contains(t)) close.current()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close.current()
      }
    }
    const onMove = (): void => place()
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    window.addEventListener('resize', onMove)
    window.addEventListener('scroll', onMove, true)
    return () => {
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      window.removeEventListener('resize', onMove)
      window.removeEventListener('scroll', onMove, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor])

  return createPortal(
    <div ref={box} className="picker-pop" role="dialog" aria-label={label}>
      {children}
    </div>,
    document.body
  )
}

const norm = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()

/** Le voci che corrispondono alla ricerca: prima quelle che cominciano così. */
export function filterOptions(options: string[], q: string, max = 200): string[] {
  const k = norm(q.trim())
  if (!k) return options.slice(0, max)
  const start: string[] = []
  const inside: string[] = []
  for (const o of options) {
    const n = norm(o)
    if (n.startsWith(k)) start.push(o)
    else if (n.includes(k)) inside.push(o)
  }
  return [...start, ...inside].slice(0, max)
}

/**
 * Più scelte da un elenco: etichette con ✕ e un pulsante che apre l'elenco con le caselle.
 * Ogni clic mette o toglie la spunta e l'elenco resta aperto.
 */
export function MultiPicker({
  values,
  options,
  onChange,
  empty = 'nessuna',
  label = 'Scegli',
  allowNew = false,
  labelOf,
  hintOf
}: {
  values: string[]
  options: string[]
  onChange: (v: string[]) => void
  /** Scritta quando non c'è nessuna scelta. */
  empty?: string
  label?: string
  /** Si può aggiungere anche una parola che non è nell'elenco. */
  allowNew?: boolean
  /** Il nome da mostrare per un valore (se i valori sono codici). */
  labelOf?: (v: string) => string
  /** Suggerimento al passaggio del mouse (es. esempi di un gruppo). */
  hintOf?: (v: string) => string | undefined
}): React.JSX.Element {
  const nome = labelOf ?? ((v: string) => v)
  const btn = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  // si cerca sui nomi mostrati, si salvano i valori
  const byName = new Map(options.map((o) => [nome(o), o]))
  const list = filterOptions([...byName.keys()], q).map((n) => byName.get(n)!)
  const nuova = allowNew && q.trim() && !options.some((o) => norm(nome(o)) === norm(q.trim())) ? q.trim() : null
  const rows = [...(nuova ? [nuova] : []), ...list]
  const toggle = (w: string): void => onChange(values.includes(w) ? values.filter((x) => x !== w) : [...values, w])

  useEffect(() => setHi(0), [q])
  useEffect(() => {
    document.querySelector('.picker-pop li.hi')?.scrollIntoView({ block: 'nearest' })
  }, [hi])

  return (
    <span className="picker">
      {values.length === 0 && <span className="muted">{empty}</span>}
      {values.map((w) => (
        <span key={w} className="picker-tag" title={hintOf?.(w)}>
          {nome(w)}
          <button type="button" aria-label={`Togli ${nome(w)}`} onClick={() => onChange(values.filter((x) => x !== w))}>
            ✕
          </button>
        </span>
      ))}
      <button ref={btn} type="button" className="picker-open" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Fatto' : '＋ Scegli…'}
      </button>
      {open && btn.current && (
        <Popover anchor={btn.current} onClose={() => setOpen(false)} label={label}>
          <input
            className="picker-search"
            autoFocus
            value={q}
            placeholder="Cerca…"
            aria-label="Cerca"
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault()
                setHi((h) => Math.min(rows.length - 1, h + 1))
              } else if (e.key === 'ArrowUp') {
                e.preventDefault()
                setHi((h) => Math.max(0, h - 1))
              } else if (e.key === 'Enter' && rows[hi]) {
                e.preventDefault()
                toggle(rows[hi])
              }
            }}
          />
          <ul role="listbox" aria-multiselectable="true">
            {rows.map((w, i) => (
              <li key={(w === nuova ? 'new:' : '') + w} className={i === hi ? 'hi' : undefined} onMouseEnter={() => setHi(i)}>
                <label title={w === nuova ? undefined : hintOf?.(w)}>
                  <input type="checkbox" checked={values.includes(w)} onChange={() => toggle(w)} />
                  {w === nuova ? <em>＋ aggiungi «{w}»</em> : nome(w)}
                </label>
              </li>
            ))}
            {!rows.length && <li className="muted picker-none">Nessuna parola trovata</li>}
          </ul>
          {hintOf && rows[hi] && hintOf(rows[hi]) && <div className="picker-hint">{hintOf(rows[hi])}</div>}
          <div className="picker-foot">
            <span className="muted">{values.length} scelte</span>
            <button type="button" onClick={() => setOpen(false)}>
              Fatto
            </button>
          </div>
        </Popover>
      )}
    </span>
  )
}

/** Casella di testo con i suggerimenti presi da un elenco (al posto di <datalist>). */
export function ComboInput({
  value,
  options,
  onChange,
  onPick,
  keepOpen = false,
  ...rest
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
  /** Scelta dall'elenco (se manca, vale onChange). */
  onPick?: (v: string) => void
  /** Per gli elenchi a più scelte: dopo una scelta i suggerimenti restano aperti. */
  keepOpen?: boolean
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>): React.JSX.Element {
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(-1)
  const list = filterOptions(options, value, 60).filter((o) => o !== value)
  const pick = (v: string): void => {
    ;(onPick ?? onChange)(v)
    if (!keepOpen) setOpen(false)
    setHi(-1)
  }
  return (
    <>
      <input
        {...rest}
        ref={input}
        value={value}
        autoComplete="off"
        onFocus={(e) => {
          setOpen(true)
          rest.onFocus?.(e)
        }}
        onBlur={(e) => {
          setOpen(false)
          rest.onBlur?.(e)
        }}
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setHi(-1)
        }}
        onKeyDown={(e) => {
          if (open && list.length && e.key === 'ArrowDown') {
            e.preventDefault()
            setHi((h) => Math.min(list.length - 1, h + 1))
          } else if (open && list.length && e.key === 'ArrowUp') {
            e.preventDefault()
            setHi((h) => Math.max(0, h - 1))
          } else if (open && e.key === 'Enter' && hi >= 0 && list[hi]) {
            e.preventDefault()
            pick(list[hi])
            return
          }
          rest.onKeyDown?.(e)
        }}
      />
      {open && list.length > 0 && input.current && (
        <Popover anchor={input.current} onClose={() => setOpen(false)} label="Suggerimenti">
          <ul role="listbox">
            {list.map((o, i) => (
              <li
                key={o}
                role="option"
                aria-selected={i === hi}
                className={'picker-option' + (i === hi ? ' hi' : '')}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(o)
                }}
                onMouseEnter={() => setHi(i)}
              >
                {o}
              </li>
            ))}
          </ul>
        </Popover>
      )}
    </>
  )
}
