// Tenendo premuto Ctrl per un attimo compare l'aiuto: su ogni pulsante con una scorciatoia
// un'etichetta col tasto da premere (es. «I» sul corsivo, «⇧8» sull'elenco, «Alt+K» per Ctrl+Alt+K),
// e in basso l'elenco delle scorciatoie che non hanno un pulsante.
// I pulsanti si segnano con data-shortcut (vedi keyAttrs in shortcuts.ts); quelli segnati con
// buttonAttrs vengono anche «premuti» dalla loro scorciatoia (pressShortcutButton).

import { useEffect, useState } from 'react'
import { APP_SHORTCUTS, EDITOR_SHORTCUTS, type Shortcut, hintText, pressShortcutButton } from '../shortcuts'

/** Dopo quanto tempo con Ctrl premuto compare l'aiuto (così Ctrl+I veloce non lo fa lampeggiare). */
export const HINT_DELAY = 450

interface Badge {
  key: string
  x: number
  y: number
  alt: boolean
  shift: boolean
}

/** Scorciatoie senza un pulsante: vanno nell'elenco in basso. */
const LEGEND_TEXT: Shortcut[] = [EDITOR_SHORTCUTS.underline, EDITOR_SHORTCUTS.paragraph]
const LEGEND_APP: Shortcut[] = [APP_SHORTCUTS.closeTab, APP_SHORTCUTS.nextTab, APP_SHORTCUTS.tree, APP_SHORTCUTS.menu]

/** Le etichette dei pulsanti visibili (solo quelli della finestra in primo piano, se ce n'è una). */
function collect(): Badge[] {
  const modal = [...document.querySelectorAll<HTMLElement>('.modal-back')].pop()
  const scope: ParentNode = modal ?? document
  const out: Badge[] = []
  for (const el of scope.querySelectorAll<HTMLElement>('[data-shortcut]')) {
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) continue
    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) continue
    out.push({ key: el.dataset.shortcut ?? '', x: r.right, y: r.bottom, alt: el.hasAttribute('data-shortcut-alt'), shift: el.hasAttribute('data-shortcut-shift') })
  }
  return out
}

export function KeyHints(): React.JSX.Element | null {
  const [badges, setBadges] = useState<Badge[] | null>(null)
  /** Alt o Maiusc premuti insieme a Ctrl: si mettono in risalto le scorciatoie che li usano. */
  const [mods, setMods] = useState({ alt: false, shift: false })
  const [inEditor, setInEditor] = useState(false)

  useEffect(() => {
    let timer = 0
    let shown = false
    const hide = (): void => {
      window.clearTimeout(timer)
      timer = 0
      if (shown) {
        shown = false
        setBadges(null)
      }
    }
    const onDown = (e: KeyboardEvent): void => {
      if (e.key === 'Control') {
        if (e.repeat || timer || shown) return
        if (e.altKey || e.shiftKey || e.metaKey) return
        timer = window.setTimeout(() => {
          timer = 0
          shown = true
          setMods({ alt: false, shift: false })
          setInEditor(!!document.querySelector('.ProseMirror'))
          setBadges(collect())
        }, HINT_DELAY)
        return
      }
      // Alt e Maiusc non chiudono l'aiuto: lo filtrano
      if ((e.key === 'Alt' || e.key === 'Shift') && e.ctrlKey) {
        setMods({ alt: e.altKey, shift: e.shiftKey })
        if (e.key === 'Alt') e.preventDefault()
        return
      }
      // qualsiasi altro tasto: la combinazione è stata usata (se è quella di un pulsante, lo si preme)
      hide()
      pressShortcutButton(e)
    }
    const onUp = (e: KeyboardEvent): void => {
      if (e.key === 'Control') hide()
      else if (e.key === 'Alt' || e.key === 'Shift') setMods({ alt: e.altKey, shift: e.shiftKey })
    }
    window.addEventListener('keydown', onDown, true)
    window.addEventListener('keyup', onUp, true)
    window.addEventListener('blur', hide)
    window.addEventListener('mousedown', hide, true)
    window.addEventListener('wheel', hide, { passive: true })
    window.addEventListener('resize', hide)
    return () => {
      hide()
      window.removeEventListener('keydown', onDown, true)
      window.removeEventListener('keyup', onUp, true)
      window.removeEventListener('blur', hide)
      window.removeEventListener('mousedown', hide, true)
      window.removeEventListener('wheel', hide)
      window.removeEventListener('resize', hide)
    }
  }, [])

  if (!badges) return null
  const dim = (alt: boolean, shift: boolean): boolean => alt !== mods.alt || shift !== mods.shift
  const row = (s: Shortcut): React.JSX.Element => (
    <li key={s.id} className={dim(!!s.combo.alt, !!s.combo.shift) ? 'dim' : ''}>
      <kbd>{hintText(s.combo)}</kbd> {s.label}
    </li>
  )
  return (
    <div className="key-hints" aria-hidden="true">
      {badges.map((b, i) => (
        <span key={i} className={'key-badge' + (dim(b.alt, b.shift) ? ' dim' : '')} style={{ left: b.x, top: b.y }}>
          {b.key}
        </span>
      ))}
      <div className="key-legend">
        <strong>Ctrl +</strong>
        <ul>
          {inEditor && LEGEND_TEXT.map(row)}
          {LEGEND_APP.map(row)}
        </ul>
      </div>
    </div>
  )
}
