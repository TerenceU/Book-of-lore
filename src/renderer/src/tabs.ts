// Le schede aperte e i due riquadri della vista affiancata.
// Come i gruppi di VS Code: ogni riquadro ha le sue linguette. Una scheda sta in un riquadro solo
// (due editor sullo stesso file si pesterebbero i piedi nel salvare): aprirla nell'altro la sposta.
// Funzioni pure: lo stato entra, lo stato nuovo esce (così si possono provare nei test).

export type Pane = 'main' | 'side'

export interface Tabs {
  /** Le linguette del riquadro principale (a sinistra). */
  list: string[]
  /** La scheda nel riquadro principale. */
  active: string | null
  /** Vista affiancata accesa. */
  split: boolean
  /** Le linguette del riquadro di destra (vuote se la vista non è affiancata). */
  sideList: string[]
  /** La scheda nel riquadro di destra (null = riquadro vuoto). */
  side: string | null
  /** Il riquadro in cui si apre quello che si sceglie. */
  focus: Pane
}

export const EMPTY_TABS: Tabs = { list: [], active: null, split: false, sideList: [], side: null, focus: 'main' }

/** Ripara uno stato letto dal disco (anche nei formati di prima: {list, active} e con una lista sola). */
export function normalizeTabs(t: Partial<Tabs> | null | undefined, keep: (p: string) => boolean): Tabs {
  let list = [...new Set((t?.list ?? []).filter(keep))]
  let sideList = [...new Set((t?.sideList ?? []).filter(keep))].filter((p) => !list.includes(p))
  const split = !!t?.split
  let side = t?.side && keep(t.side) ? t.side : null
  // formato di prima: una lista sola, la scheda di destra stava dentro
  if (split && !t?.sideList && side && side !== t?.active) {
    list = list.filter((p) => p !== side)
    sideList = [side]
  }
  if (!split) {
    list = [...list, ...sideList]
    sideList = []
  }
  const active = t?.active && list.includes(t.active) ? t.active : (list[0] ?? null)
  side = side && sideList.includes(side) ? side : (sideList[0] ?? null)
  return { list, active, split, sideList, side, focus: split && t?.focus === 'side' ? 'side' : 'main' }
}

const other = (p: Pane): Pane => (p === 'main' ? 'side' : 'main')
export const listOf = (t: Tabs, p: Pane): string[] => (p === 'main' ? t.list : t.sideList)
export const shownIn = (t: Tabs, p: Pane): string | null => (p === 'main' ? t.active : t.side)
/** Il riquadro che contiene la scheda (null se non è aperta). */
export const paneOf = (t: Tabs, path: string): Pane | null =>
  t.list.includes(path) ? 'main' : t.split && t.sideList.includes(path) ? 'side' : null

const setPane = (t: Tabs, p: Pane, list: string[], shown: string | null): Tabs =>
  p === 'main' ? { ...t, list, active: shown } : { ...t, sideList: list, side: shown }

/** La vicina da mostrare quando la scheda in posizione `i` se ne va. */
const neighbour = (list: string[], i: number): string | null => list[i] ?? list[i - 1] ?? list[list.length - 1] ?? null

/** Toglie la scheda dal suo riquadro; se era quella mostrata, passa a una vicina. */
function removeFrom(t: Tabs, p: Pane, path: string): Tabs {
  const cur = listOf(t, p)
  const i = cur.indexOf(path)
  if (i < 0) return t
  const list = cur.filter((x) => x !== path)
  const shown = shownIn(t, p) === path ? neighbour(list, i) : shownIn(t, p)
  return setPane(t, p, list, shown)
}

/**
 * Un riquadro rimasto senza linguette (prima ne aveva) si chiude, come un gruppo vuoto di VS Code.
 * Il riquadro di destra appena acceso e ancora vuoto invece resta.
 */
function tidy(t: Tabs, before: Tabs): Tabs {
  if (!t.split) return t
  if (!t.sideList.length && before.sideList.length) return { ...t, split: false, side: null, focus: 'main' }
  if (!t.list.length && before.list.length) return { ...t, list: t.sideList, active: t.side, split: false, sideList: [], side: null, focus: 'main' }
  return t
}

/** Mette la scheda nel riquadro indicato (accanto a quella mostrata) e la mostra. */
function placeIn(t: Tabs, path: string, pane: Pane): Tabs {
  let next = t
  const from = paneOf(t, path)
  if (from && from !== pane) next = removeFrom(next, from, path)
  const cur = listOf(next, pane)
  if (!cur.includes(path)) {
    const here = shownIn(next, pane)
    const i = here ? cur.indexOf(here) : -1
    const list = [...cur]
    list.splice(i < 0 ? list.length : i + 1, 0, path)
    next = setPane(next, pane, list, shownIn(next, pane))
  }
  return { ...setPane(next, pane, listOf(next, pane), path), focus: pane }
}

/** Mostra una scheda già aperta: nel suo riquadro, oppure in quello indicato (spostandola). */
export function showIn(t: Tabs, path: string, pane?: Pane): Tabs {
  if (!t.split) return t.list.includes(path) ? { ...t, active: path, focus: 'main' } : openTab(t, path)
  const where = pane ?? paneOf(t, path) ?? t.focus
  return tidy(placeIn(t, path, where), t)
}

/**
 * Apre una scheda nel riquadro attivo (o in quello indicato).
 * Se è già aperta nell'altro riquadro, senza un riquadro indicato si mostra lì; con un riquadro, ci si sposta.
 */
export function openTab(t: Tabs, path: string, pane?: Pane): Tabs {
  if (!t.split) return placeIn({ ...t, focus: 'main' }, path, 'main')
  const where = pane ?? paneOf(t, path) ?? t.focus
  return tidy(placeIn(t, path, where), t)
}

/** Apre la scheda nel riquadro di destra, accendendo la vista affiancata. */
export function openBeside(t: Tabs, path: string): Tabs {
  const next: Tabs = t.split ? t : { ...t, split: true, sideList: [], side: null }
  return tidy(placeIn(next, path, 'side'), next)
}

/** Sposta la scheda nell'altro riquadro (accende la vista affiancata se serve). */
export function moveToOther(t: Tabs, path: string): Tabs {
  const from = paneOf(t, path)
  if (!from) return t
  if (from === 'main') return openBeside(t, path)
  return tidy(placeIn(t, path, 'main'), t)
}

/** Accende o spegne la vista affiancata. */
export function toggleSplit(t: Tabs): Tabs {
  if (t.split) {
    // le linguette di destra tornano in fondo a quelle di sinistra
    return { ...t, list: [...t.list, ...t.sideList], split: false, sideList: [], side: null, focus: 'main' }
  }
  const i = t.active ? t.list.indexOf(t.active) : -1
  const rest = t.list.filter((p) => p !== t.active)
  // a destra va la scheda che segue quella attiva (o la precedente); se è l'unica, destra resta vuota
  const side = rest[Math.min(Math.max(i, 0), rest.length - 1)] ?? null
  if (!side) return { ...t, split: true, sideList: [], side: null, focus: 'side' }
  return { ...t, list: t.list.filter((p) => p !== side), split: true, sideList: [side], side, focus: 'side' }
}

/** Chiude una scheda; il suo riquadro passa a una vicina. */
export function closeTab(t: Tabs, path: string): Tabs {
  const p = paneOf(t, path)
  return p ? tidy(removeFrom(t, p, path), t) : t
}

/** Chiude le altre linguette del riquadro della scheda. */
export function closeOthers(t: Tabs, path: string): Tabs {
  const p = paneOf(t, path)
  return p ? { ...setPane(t, p, [path], path), focus: p } : t
}

/** Sostituisce i percorsi (file spostati o rinominati); null = file sparito. */
export function remapTabs(t: Tabs, map: (p: string) => string | null): Tabs {
  const list = [...new Set(t.list.map(map).filter((p): p is string => !!p))]
  const sideList = [...new Set(t.sideList.map(map).filter((p): p is string => !!p))].filter((p) => !list.includes(p))
  const pick = (p: string | null, l: string[]): string | null => {
    const q = p ? map(p) : null
    return q && l.includes(q) ? q : (l[0] ?? null)
  }
  return tidy({ ...t, list, active: pick(t.active, list), sideList, side: pick(t.side, sideList) }, t)
}

/** Ctrl+Tab: la scheda dopo (o prima) quella del riquadro attivo, tra le sue linguette. */
export function cycleTab(t: Tabs, dir: 1 | -1): Tabs {
  const pane = t.split ? t.focus : 'main'
  const list = listOf(t, pane)
  if (list.length < 2) return t
  const i = list.indexOf(shownIn(t, pane) ?? '')
  const n = (i + dir + list.length) % list.length
  return setPane(t, pane, list, list[n])
}

/** Tutte le schede aperte, nei due riquadri. */
export const allTabs = (t: Tabs): string[] => [...t.list, ...t.sideList]

/**
 * Una voce trascinata su un lato della pagina: si apre affiancata, da quel lato.
 * A destra è «apri a destra»; a sinistra la scheda che c'era passa a destra e la nuova prende il suo posto.
 */
export function openSplit(t: Tabs, path: string, where: Pane): Tabs {
  if (where === 'side') return openBeside(t, path)
  const base: Tabs = t.split ? t : { ...t, split: true, sideList: [], side: null }
  const cur = base.active
  const moved = cur && cur !== path ? placeIn(base, cur, 'side') : base
  return { ...placeIn(moved, path, 'main'), focus: 'main' }
}

/**
 * Una linguetta trascinata: va nel riquadro indicato, prima della linguetta in posizione `index`
 * (contata nella fila come si vede adesso; senza indice, in fondo). Serve anche a riordinare.
 */
export function moveTab(t: Tabs, path: string, pane: Pane, index?: number): Tabs {
  const from = paneOf(t, path)
  if (!from) return t
  if (!t.split && pane === 'side') return splitWithTab(t, path, 'side')
  let next = from !== pane ? removeFrom(t, from, path) : t
  const before = listOf(t, pane)
  const cur = listOf(next, pane).filter((x) => x !== path)
  let i = index ?? before.length
  if (from === pane && before.indexOf(path) < i) i--
  cur.splice(Math.max(0, Math.min(i, cur.length)), 0, path)
  next = setPane(next, pane, cur, path)
  return tidy({ ...next, focus: pane }, t)
}

/**
 * Una linguetta trascinata su un lato della pagina (vista singola): si divide, la linguetta va da quel lato
 * e le altre dall'altro. Con la vista già divisa passa semplicemente nel riquadro di quel lato.
 */
export function splitWithTab(t: Tabs, path: string, where: Pane): Tabs {
  if (t.split) return moveTab(t, path, where)
  const i = t.list.indexOf(path)
  if (i < 0) return t
  const rest = t.list.filter((p) => p !== path)
  if (!rest.length) return t
  const restShown = t.active && t.active !== path ? t.active : neighbour(rest, i)
  return where === 'side'
    ? { ...t, list: rest, active: restShown, split: true, sideList: [path], side: path, focus: 'side' }
    : { ...t, list: [path], active: path, split: true, sideList: rest, side: restShown, focus: 'main' }
}
