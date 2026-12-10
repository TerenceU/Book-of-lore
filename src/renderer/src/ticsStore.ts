// Tic di scrittura del libro: si calcolano su tutte le scene del libro (un tic si vede solo sul libro intero)
// e si ricalcolano qualche secondo dopo l'ultima modifica, non a ogni tasto. L'editor li evidenzia.

import freqUrl from './spell/freq/it_freq.txt?url'
import { tokenize } from '@shared/proofing'
import { bookOf, inManuscript, scenesInOrder, type MsNode } from '@shared/manuscript'
import { FreqList, type Tic, TicMatcher, type TicSettings, countTics, findTics, markdownParagraphs, parseTicList } from '@shared/tics'
import { findMsNode, msTree } from './libri'
import { vault } from './store'
import { getEditorPrefs } from './editorPrefs'

let freq: FreqList | null = null
let freqLoading: Promise<FreqList | null> | null = null

/** La lista delle frequenze dell'italiano (~0,6 MB, caricata la prima volta che serve). */
export function loadFreq(): Promise<FreqList | null> {
  if (freq) return Promise.resolve(freq)
  if (!freqLoading)
    freqLoading = fetch(freqUrl)
      .then((r) => r.text())
      .then((t) => (freq = new FreqList(t)))
      .catch(() => {
        freqLoading = null
        return null
      })
  return freqLoading
}

/** Le parole dei nomi del Mondo (personaggi, luoghi…): non sono tic. */
function worldWords(): Set<string> {
  const out = new Set<string>()
  for (const n of vault.notes.values()) {
    if (inManuscript(n.path)) continue
    for (const w of n.title.toLowerCase().split(/[^\p{L}']+/u)) if (w.length >= 3) out.add(w)
  }
  return out
}

/** Le scene sotto un nodo del manoscritto (libro, atto, capitolo o scena), in ordine di lettura. */
export function scenesUnder(path: string): MsNode[] {
  const tree = msTree()
  const node = findMsNode(tree, path)
  return node ? scenesInOrder([node]) : []
}

/** Il nodo del libro di una scena. */
export const bookPath = (scenePath: string): string | null => {
  const b = bookOf(scenePath)
  return b ? `${scenePath.split('/')[0]}/${b}` : null
}

const paragraphsOf = (scenes: MsNode[]): string[] => scenes.flatMap((s) => markdownParagraphs(vault.notes.get(s.path)?.body ?? ''))

/** I tic di un pezzo del manoscritto, con le impostazioni di adesso. */
export async function computeTics(path: string, settings: TicSettings = getEditorPrefs().tics): Promise<{ tics: Tic[]; scenes: MsNode[] }> {
  const scenes = scenesUnder(path)
  const paras = paragraphsOf(scenes)
  if (settings.modo === 'lista') return { tics: countTics(parseTicList(settings.lista), paras, tokenize), scenes }
  // i tic si cercano sempre sul libro intero, anche per un capitolo: poi si contano nel pezzo scelto
  const book = bookPath(path + '/x') ?? path
  const bookScenes = book === path ? scenes : scenesUnder(book)
  const f = settings.italiano ? await loadFreq() : null
  const names = worldWords()
  const tics = findTics(book === path ? paras : paragraphsOf(bookScenes), tokenize, { settings, freq: f, isName: (w) => names.has(w) })
  return { tics: book === path ? tics : countTics(tics, paras, tokenize), scenes }
}

// ---- evidenziazione nell'editor: un elenco per libro, ricalcolato con calma ----

interface Entry {
  key: string
  version: number
  matcher: TicMatcher
  timer?: number
}

const cache = new Map<string, Entry>()
/** Libri che si stanno ricalcolando. */
const running = new Set<string>()
const listeners = new Set<() => void>()
const QUIET = 4000

export function onTicsChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const prefsKey = (s: TicSettings): string => JSON.stringify(s)

async function recompute(book: string, key: string): Promise<void> {
  if (running.has(book)) return
  running.add(book)
  const version = vault.version
  try {
    const { tics } = await computeTics(book)
    cache.set(book, { key, version, matcher: new TicMatcher(tics.filter((t) => t.count > 0 || t.kind === 'lista')) })
  } catch {
    return
  } finally {
    running.delete(book)
  }
  listeners.forEach((fn) => fn())
}

/**
 * Chi riconosce i tic nel libro di una scena (null finché non è pronto, o fuori dal manoscritto).
 * Se il libro è cambiato si continua a usare l'elenco vecchio e se ne prepara uno nuovo.
 */
export function ticMatcherFor(scenePath: string | undefined): TicMatcher | null {
  if (!scenePath) return null
  const book = bookPath(scenePath)
  if (!book) return null
  const s = getEditorPrefs().tics
  const key = prefsKey(s)
  const e = cache.get(book)
  if (!e || e.key !== key) {
    // impostazioni cambiate: si ricalcola subito
    if (e) window.clearTimeout(e.timer)
    void recompute(book, key)
    return e && s.modo === 'lista' ? null : (e?.matcher ?? null)
  }
  if (e.version !== vault.version && !running.has(book)) {
    window.clearTimeout(e.timer)
    e.timer = window.setTimeout(() => void recompute(book, key), QUIET)
  }
  return e.matcher
}
