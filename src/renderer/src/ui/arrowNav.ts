// Muoversi con le frecce invece che con Ctrl+qualcosa: nell'elenco a sinistra
// (linguette Mondo/Manoscritto → elenco → pulsanti in fondo) e nella finestra Opzioni.
// Dentro un campo di testo le frecce restano del campo: Tab fa uscire, e si riprende con le frecce.

/** Un elemento dove le frecce servono a scrivere o a cambiare valore (campo, tendina, cursore). */
export function isTyping(el: Element | null): boolean {
  if (!el) return false
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true
  if (el instanceof HTMLInputElement) return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'color'].includes(el.type)
  return (el as HTMLElement).isContentEditable
}

/** Le cose su cui ci si può fermare, in ordine, dentro `root`. */
export function focusables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), select, textarea, [tabindex]:not([tabindex="-1"])')].filter(
    (el) => !(el as HTMLButtonElement).disabled && !el.hidden && !el.closest('[hidden]') && el.getClientRects().length > 0
  )
}

/** La linguetta scelta tra Mondo e Manoscritto (in cima all'elenco). */
export function focusSideTabs(): boolean {
  const tab = document.querySelector<HTMLElement>('.side-tabs [aria-selected="true"]') ?? document.querySelector<HTMLElement>('.side-tabs [role=tab]')
  tab?.focus()
  return !!tab
}

/** Dalle linguette all'elenco: la riga della scheda aperta, se si vede, altrimenti la prima. */
export function focusSideList(): boolean {
  const side = document.querySelector<HTMLElement>('.sidebar')
  const row =
    side?.querySelector<HTMLElement>('.tree-row.active, .mst-row.active, .mst-overview.active') ??
    side?.querySelector<HTMLElement>('.tree-row, .mst-overview, .mst-row')
  row?.focus()
  row?.scrollIntoView?.({ block: 'nearest' })
  return !!row
}

/** Frecce sulle linguette: sinistra/destra cambiano linguetta, giù o Invio portano nell'elenco. */
export function sideTabsKeys(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
  const tabs = [...e.currentTarget.querySelectorAll<HTMLElement>('[role=tab]')]
  const i = tabs.indexOf(document.activeElement as HTMLElement)
  if (i < 0) return
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const j = i + (e.key === 'ArrowLeft' ? -1 : 1)
    if (j >= 0 && j < tabs.length) {
      tabs[j].click()
      tabs[j].focus()
    }
  } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
    // l'elenco cambia dopo il clic: si aspetta che sia disegnato
    setTimeout(focusSideList)
  } else return
  e.preventDefault()
}

/**
 * Frecce nella finestra Opzioni: su e giù tra le sezioni (si aprono subito), destra entra nella
 * sezione, su e giù tra i suoi campi, sinistra torna alle sezioni; in fondo c'è «Chiudi».
 */
export function settingsKeys(e: React.KeyboardEvent<HTMLElement>): void {
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return
  const el = document.activeElement as HTMLElement | null
  if (!el || isTyping(el)) return
  const root = e.currentTarget
  const nav = [...root.querySelectorAll<HTMLElement>('.settings-nav button')]
  const body = root.querySelector<HTMLElement>('.settings-body')
  const items = body ? focusables(body) : []
  const close = root.querySelector<HTMLElement>('.modal-buttons button')
  const activeNav = (): HTMLElement | undefined => nav.find((b) => b.classList.contains('active')) ?? nav[0]
  let next: HTMLElement | null | undefined
  const n = nav.indexOf(el)
  const b = items.indexOf(el)
  if (n >= 0) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      next = e.key === 'ArrowUp' ? nav[n - 1] : (nav[n + 1] ?? close)
      // la sezione si apre subito, come una linguetta
      if (next && next !== close) next.click()
    } else if (e.key === 'ArrowRight') {
      // la sezione appena aperta: si aspetta che sia disegnata
      e.preventDefault()
      setTimeout(() => (body ? focusables(body)[0] : undefined)?.focus())
      return
    } else return
  } else if (b >= 0) {
    if (e.key === 'ArrowUp') next = items[b - 1] ?? activeNav()
    else if (e.key === 'ArrowDown') next = items[b + 1] ?? close
    else if (e.key === 'ArrowLeft') next = activeNav()
    else if (e.key === 'Enter' && el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio')) {
      el.click()
      e.preventDefault()
      return
    } else return
  } else if (el === close) {
    if (e.key === 'ArrowUp') next = items[items.length - 1] ?? activeNav()
    else if (e.key === 'ArrowLeft') next = activeNav()
    else return
  } else return
  e.preventDefault()
  next?.focus()
}
