// Ctrl+. apre da tastiera lo stesso menu del tasto destro, dove si trova il fuoco:
// nel testo al punto del cursore, altrove sull'elemento attivo (riga dell'elenco, scena…).
// Si manda un «tasto destro» finto all'elemento: così vale per ogni menu dell'app, anche futuro.

/** Il punto in cui aprire il menu: il cursore nel testo, o l'inizio dell'elemento. */
function anchorPoint(el: HTMLElement): { x: number; y: number } {
  const sel = window.getSelection()
  if (el.isContentEditable && sel && sel.rangeCount && el.contains(sel.focusNode)) {
    const r = document.createRange()
    r.setStart(sel.focusNode!, sel.focusOffset)
    r.collapse(true)
    const rect = r.getClientRects()[0] ?? r.getBoundingClientRect()
    if (rect && (rect.height || rect.left || rect.top)) return { x: rect.left, y: rect.top + rect.height / 2 }
    // riga vuota: il cursore non ha un rettangolo, si usa l'elemento che lo contiene
    const node = sel.focusNode instanceof HTMLElement ? sel.focusNode : sel.focusNode?.parentElement
    const b = (node ?? el).getBoundingClientRect()
    return { x: b.left + 2, y: b.top + Math.min(b.height / 2, 12) }
  }
  const b = el.getBoundingClientRect()
  return { x: b.left + Math.min(24, b.width / 2), y: b.top + b.height / 2 }
}

/** Apre il menu del tasto destro dell'elemento con il fuoco. False se non c'è niente con il fuoco. */
export function openMenuAtFocus(): boolean {
  const el = document.activeElement
  if (!(el instanceof HTMLElement) || el === document.body || el.closest('.context-menu')) return false
  const { x, y } = anchorPoint(el)
  el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2 }))
  return true
}
