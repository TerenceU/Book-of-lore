// Le schede che compaiono passando col mouse (solo su PC): nel testo (editor/HoverCard.tsx) e accanto
// all'elenco a sinistra (SideCard.tsx). Qui le parti comuni: i tempi per aprire e chiudere, la scheda che
// fluttua (e segue un poco il mouse vicino ai bordi) e la sezione con l'anteprima di una scheda del Mondo.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { notePreview } from '@shared/preview'
import { STATUSES, countText, inManuscript, sceneStatus } from '@shared/manuscript'
import { useCalendar } from '../calendarStore'
import type { Note } from '../store'

/** Solo con un mouse vero (PC), non sul telefono. */
export const HOVER_DEVICE =
  typeof window !== 'undefined' && window.lore?.platform !== 'android' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches

/** Attesa col mouse fermo prima di aprire la scheda, e prima di passare a un'altra voce. */
const SHOW_DELAY = 380
const SWITCH_DELAY = 160
/** Tempo per portare il mouse dalla parola (o dalla riga) alla scheda. */
const HIDE_DELAY = 220
/** Di quanto la scheda segue il mouse (frazione della distanza dal centro, fino a MAGNET_MAX px). */
const MAGNET = 0.035
const MAGNET_MAX = 6
const MAGNET_RANGE = 48

export interface Anchor {
  left: number
  top: number
  bottom: number
}

/**
 * Quando aprire, cambiare e chiudere la scheda. `want` riceve quello che c'è adesso sotto il mouse (o col fuoco):
 * la stessa cosa la tiene aperta, un'altra la sostituisce dopo un attimo, niente la chiude se il mouse non va sulla scheda.
 */
export function useHoverCard<T extends { key: string }>() {
  const [shown, setShown] = useState<T | null>(null)
  const t = useRef({ key: '', pending: '', showTimer: 0, hideTimer: 0, overCard: false })
  const api = useMemo(() => {
    const s = t.current
    const keep = (): void => {
      window.clearTimeout(s.hideTimer)
      s.hideTimer = 0
    }
    const cancelShow = (): void => {
      window.clearTimeout(s.showTimer)
      s.pending = ''
    }
    const hideNow = (): void => {
      cancelShow()
      keep()
      s.key = ''
      s.overCard = false
      setShown(null)
    }
    const hideSoon = (): void => {
      if (s.hideTimer || !s.key) return
      s.hideTimer = window.setTimeout(() => {
        s.hideTimer = 0
        if (!s.overCard) hideNow()
      }, HIDE_DELAY)
    }
    const want = (found: T | null): void => {
      if (found && found.key === s.key) {
        keep()
        cancelShow()
        return
      }
      if (!found) {
        cancelShow()
        hideSoon()
        return
      }
      if (found.key === s.pending) return
      cancelShow()
      s.pending = found.key
      s.showTimer = window.setTimeout(
        () => {
          keep()
          s.pending = ''
          s.key = found.key
          setShown(found)
        },
        s.key ? SWITCH_DELAY : SHOW_DELAY
      )
    }
    const cardEvents = {
      onMouseEnter: (): void => {
        s.overCard = true
        keep()
        cancelShow()
      },
      onMouseLeave: (): void => {
        s.overCard = false
        hideSoon()
      }
    }
    return { want, hideNow, cardEvents }
  }, [])
  useEffect(
    () => () => {
      window.clearTimeout(t.current.showTimer)
      window.clearTimeout(t.current.hideTimer)
    },
    []
  )
  return { shown, ...api }
}

/**
 * La scheda che fluttua: sotto (o sopra) la parola, oppure a destra dell'elenco, sempre dentro la finestra.
 * Si sposta di qualche pixel verso il mouse quando ci si avvicina ai bordi.
 */
export function FloatingCard({
  anchor,
  placement,
  label,
  events,
  children
}: {
  anchor: Anchor
  placement: 'below' | 'right'
  label: string
  events: { onMouseEnter: () => void; onMouseLeave: () => void }
  children: React.ReactNode
}): React.JSX.Element {
  const card = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const c = card.current
    if (!c) return
    const { width, height } = c.getBoundingClientRect()
    const fitTop = (top: number): number => Math.max(8, Math.min(top, window.innerHeight - height - 8))
    let left: number
    let top: number
    if (placement === 'right') {
      left = Math.min(anchor.left, window.innerWidth - width - 8)
      top = fitTop(anchor.top - 8)
    } else {
      const gap = 6
      left = Math.max(8, Math.min(anchor.left - 12, window.innerWidth - width - 8))
      const below = anchor.bottom + gap
      top = below + height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - gap - height)
    }
    c.style.left = `${left}px`
    c.style.top = `${top}px`
    c.classList.toggle('above', placement === 'below' && top < anchor.top)
  }, [anchor, placement])

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const onMove = (e: MouseEvent): void => {
      const c = card.current
      if (!c) return
      const r = c.getBoundingClientRect()
      const near =
        e.clientX > r.left - MAGNET_RANGE && e.clientX < r.right + MAGNET_RANGE && e.clientY > r.top - MAGNET_RANGE && e.clientY < r.bottom + MAGNET_RANGE
      const pull = (d: number): number => (near ? Math.max(-MAGNET_MAX, Math.min(MAGNET_MAX, d * MAGNET)) : 0)
      c.style.setProperty('--hc-x', `${pull(e.clientX - (r.left + r.width / 2)).toFixed(1)}px`)
      c.style.setProperty('--hc-y', `${pull(e.clientY - (r.top + r.height / 2)).toFixed(1)}px`)
    }
    document.addEventListener('mousemove', onMove)
    return () => document.removeEventListener('mousemove', onMove)
  }, [])

  return createPortal(
    <div ref={card} className={'hover-card ' + placement} role="dialog" aria-label={label} {...events}>
      {children}
    </div>,
    document.body
  )
}

export interface CardAction {
  label: string
  run: () => void
  /** Azione principale (in evidenza). */
  main?: boolean
}

/** Una parte della scheda: occhiello, titolo, testo e pulsanti. Premere un pulsante chiude la scheda (`done`). */
export function CardSection({
  kicker,
  title,
  children,
  actions,
  done,
  note
}: {
  kicker: React.ReactNode
  title?: React.ReactNode
  children?: React.ReactNode
  actions: CardAction[]
  done: () => void
  /** Riga piccola sotto i pulsanti (un promemoria). */
  note?: React.ReactNode
}): React.JSX.Element {
  return (
    <section className="hc-section">
      <header>{kicker}</header>
      {title != null && <h4 className="hc-title">{title}</h4>}
      {children}
      {actions.length > 0 && (
        <footer className="hc-actions">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              className={a.main ? 'main' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                done()
                a.run()
              }}
            >
              {a.label}
            </button>
          ))}
        </footer>
      )}
      {note != null && <p className="hc-note">{note}</p>}
    </section>
  )
}

/** L'anteprima di una scheda: tipo, nome, altri nomi, inizio del testo, qualche campo, etichette. */
export function NoteSection({ note, actions, done }: { note: Note; actions: CardAction[]; done: () => void }): React.JSX.Element {
  const cal = useCalendar()
  const pv = notePreview(note, cal)
  const type = note.type
  // una scena del manoscritto: parole e stato al posto dei campi
  const scene = inManuscript(note.path)
  if (scene) {
    const status = sceneStatus(note.fm.stato)
    pv.fields = [
      { label: 'Parole', value: countText(note.body).words.toLocaleString('it-IT') },
      { label: 'Stato', value: STATUSES.find((s) => s.id === status)?.label ?? status }
    ]
  }
  return (
    <CardSection
      kicker={
        <span className={'hc-kicker' + (type ? ` wc-${type.id}` : '')}>
          {scene ? '✒ Scena' : `${type?.icon ?? '📄'} ${type?.singular ?? 'Scheda'}`}
        </span>
      }
      title={pv.title}
      actions={actions}
      done={done}
    >
      {pv.aliases.length > 0 && <p className="hc-aliases">detto anche {pv.aliases.join(', ')}</p>}
      {pv.text ? <p className="hc-text">{pv.text}</p> : <p className="hc-text faint">Scheda ancora vuota.</p>}
      {pv.fields.length > 0 && (
        <dl className="hc-fields">
          {pv.fields.map((f) => (
            <div key={f.label}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {pv.tags.length > 0 && (
        <p className="hc-tags">
          {pv.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </p>
      )}
    </CardSection>
  )
}
