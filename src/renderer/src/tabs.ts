// Le schede aperte e i due riquadri della vista affiancata.
// Funzioni pure: lo stato entra, lo stato nuovo esce (così si possono provare nei test).

export type Pane = 'main' | 'side'

export interface Tabs {
  list: string[]
  /** La scheda nel riquadro principale (a sinistra). */
  active: string | null
  /** Vista affiancata accesa. */
  split: boolean
  /** La scheda nel riquadro di destra (null = riquadro vuoto). */
  side: string | null
  /** Il riquadro in cui si apre quello che si sceglie. */
  focus: Pane
}

export const EMPTY_TABS: Tabs = { list: [], active: null, split: false, side: null, focus: 'main' }

/** Ripara uno stato letto dal disco (anche nel vecchio formato {list, active}). */
export function normalizeTabs(t: Partial<Tabs> | null | undefined, keep: (p: string) => boolean): Tabs {
  const list = [...new Set((t?.list ?? []).filter(keep))]
  const ok = (p: string | null | undefined): string | null => (p && list.includes(p) ? p : null)
  const split = !!t?.split
  const active = ok(t?.active) ?? list[0] ?? null
  let side = split ? ok(t?.side) : null
  if (side === active) side = null
  return { list, active, split, side, focus: split && t?.focus === 'side' ? 'side' : 'main' }
}

const other = (p: Pane): Pane => (p === 'main' ? 'side' : 'main')
const shown = (t: Tabs, p: Pane): string | null => (p === 'main' ? t.active : t.side)
const withPane = (t: Tabs, p: Pane, path: string | null): Tabs => (p === 'main' ? { ...t, active: path } : { ...t, side: path })

/** Mostra una scheda già aperta nel riquadro indicato; se era nell'altro, i due si scambiano. */
export function showIn(t: Tabs, path: string, pane: Pane = t.focus): Tabs {
  if (!t.split) return { ...t, active: path, focus: 'main' }
  let next = t
  if (shown(t, other(pane)) === path) next = withPane(next, other(pane), shown(t, pane))
  return { ...withPane(next, pane, path), focus: pane }
}

/** Apre una scheda: se non c'è già, si aggiunge accanto a quella del riquadro attivo. */
export function openTab(t: Tabs, path: string, pane: Pane = t.focus): Tabs {
  if (t.list.includes(path)) return showIn(t, path, pane)
  const here = shown(t, t.split ? pane : 'main')
  const i = here ? t.list.indexOf(here) : -1
  const list = [...t.list]
  list.splice(i < 0 ? list.length : i + 1, 0, path)
  return showIn({ ...t, list }, path, pane)
}

/** Apre la scheda nel riquadro di destra, accendendo la vista affiancata. */
export function openBeside(t: Tabs, path: string): Tabs {
  let next: Tabs = { ...t, split: true }
  if (next.active === path) {
    // la scheda passa a destra; a sinistra resta un'altra scheda aperta
    const i = next.list.indexOf(path)
    next = { ...next, active: next.list.filter((p) => p !== path)[Math.max(0, i - 1)] ?? null }
  }
  return openTab(next, path, 'side')
}

/** Accende o spegne la vista affiancata. */
export function toggleSplit(t: Tabs): Tabs {
  if (t.split) return { ...t, split: false, side: null, focus: 'main' }
  const i = t.active ? t.list.indexOf(t.active) : -1
  const rest = t.list.filter((p) => p !== t.active)
  // a destra la scheda che segue quella attiva (o la precedente)
  const side = rest[Math.min(Math.max(i, 0), rest.length - 1)] ?? null
  return { ...t, split: true, side, focus: 'side' }
}

/** Chiude una scheda; il riquadro che la mostrava passa a una vicina. */
export function closeTab(t: Tabs, path: string): Tabs {
  const i = t.list.indexOf(path)
  if (i < 0) return t
  const list = t.list.filter((p) => p !== path)
  const pick = (avoid: string | null): string | null => {
    const near = [list[i], list[i - 1], ...list.slice(i + 1), ...list.slice(0, Math.max(0, i - 1)).reverse()]
    return near.find((p) => p !== undefined && p !== avoid) ?? null
  }
  let { active, side } = t
  if (active === path) active = pick(t.split ? side : null)
  if (side === path) side = pick(active)
  return { ...t, list, active, side }
}

/** Sostituisce i percorsi (file spostati o rinominati); null = file sparito. */
export function remapTabs(t: Tabs, map: (p: string) => string | null): Tabs {
  const list = [...new Set(t.list.map(map).filter((p): p is string => !!p))]
  const m = (p: string | null): string | null => {
    const q = p ? map(p) : null
    return q && list.includes(q) ? q : null
  }
  let active = m(t.active)
  let side = m(t.side)
  if (!active) active = list.find((p) => p !== side) ?? null
  if (side === active) side = null
  return { ...t, list, active, side }
}

/** Ctrl+Tab: la scheda dopo (o prima) quella del riquadro attivo. */
export function cycleTab(t: Tabs, dir: 1 | -1): Tabs {
  if (t.list.length < 2) return t
  const pane = t.split ? t.focus : 'main'
  const i = t.list.indexOf(shown(t, pane) ?? '')
  const n = (i + dir + t.list.length) % t.list.length
  return showIn(t, t.list[n], pane)
}
