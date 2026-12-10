// La scheda accanto all'elenco a sinistra (solo su PC): l'anteprima della voce sotto il mouse, o di quella
// raggiunta con le frecce. Le righe che hanno una scheda portano data-note col percorso del file.

import { useEffect } from 'react'
import { vault } from '../store'
import { type Anchor, FloatingCard, NoteSection, useHoverCard } from './PreviewCard'

interface Shown {
  key: string
  path: string
  anchor: Anchor
}

/** Distanza tra l'elenco e la scheda. */
const GAP = 8

export function SideCard({ container, onOpen }: { container: React.RefObject<HTMLElement | null>; onOpen: (path: string, newTab: boolean) => void }): React.JSX.Element | null {
  const { shown, want, hideNow, cardEvents } = useHoverCard<Shown>()

  useEffect(() => {
    const nav = container.current
    if (!nav) return
    const rowOf = (t: EventTarget | null): HTMLElement | null => (t instanceof Element ? t.closest<HTMLElement>('[data-note]') : null)
    const found = (row: HTMLElement | null): Shown | null => {
      const path = row?.dataset.note
      if (!row || !path || !vault.notes.has(path)) return null
      const r = row.getBoundingClientRect()
      return { key: path, path, anchor: { left: nav.getBoundingClientRect().right + GAP, top: r.top, bottom: r.bottom } }
    }
    const onOver = (e: MouseEvent): void => {
      if (!e.buttons) want(found(rowOf(e.target)))
    }
    const onLeave = (): void => want(null)
    // con le frecce: solo se il fuoco arriva da tastiera (un clic apre già la scheda)
    const onFocus = (e: FocusEvent): void => {
      const row = rowOf(e.target)
      if (row?.matches(':focus-visible')) want(found(row))
      else if (!row) want(null)
    }
    const onBlur = (e: FocusEvent): void => {
      if (!(e.relatedTarget instanceof Node && nav.contains(e.relatedTarget))) hideNow()
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === 'ContextMenu') hideNow()
    }
    const events: [string, EventListener, boolean?][] = [
      ['mouseover', onOver as EventListener],
      ['mouseleave', onLeave],
      ['focusin', onFocus as EventListener],
      ['focusout', onBlur as EventListener],
      ['keydown', onKey as EventListener],
      ['mousedown', hideNow],
      ['contextmenu', hideNow],
      ['dragstart', hideNow],
      ['scroll', hideNow, true]
    ]
    for (const [name, fn, capture] of events) nav.addEventListener(name, fn, capture)
    window.addEventListener('blur', hideNow)
    return () => {
      for (const [name, fn, capture] of events) nav.removeEventListener(name, fn, capture)
      window.removeEventListener('blur', hideNow)
    }
  }, [container, want, hideNow])

  const note = shown ? vault.notes.get(shown.path) : undefined
  if (!shown || !note) return null
  return (
    <FloatingCard anchor={shown.anchor} placement="right" label="Anteprima della scheda" events={cardEvents}>
      <NoteSection note={note} actions={[{ label: '↗ Apri', main: true, run: () => onOpen(note.path, false) }]} done={hideNow} />
    </FloatingCard>
  )
}
