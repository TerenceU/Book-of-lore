// Tic di scrittura del libro: si calcolano su tutte le scene del libro (un tic si vede solo sul libro intero)
// e si ricalcolano qualche secondo dopo l'ultima modifica, non a ogni tasto. L'editor li evidenzia.
// La ricerca gira in un thread a parte (tics.worker.ts); se quello non parte si fa qui.

import freqUrl from './spell/freq/it_freq.txt?url'
import TicsWorker from './tics.worker?worker'
import { bookOf, inManuscript, scenesInOrder, type MsNode } from '@shared/manuscript'
import { FreqList, type Tic, TicMatcher, type TicSettings, markdownParagraphs } from '@shared/tics'
import { type TicsJob, analyzeTics } from './ticsAnalyze'
import type { TicsRequest } from './tics.worker'
import { findMsNode, msTree } from './libri'
import { type Note, vault } from './store'
import { getEditorPrefs } from './editorPrefs'

let freqText: Promise<string | null> | null = null

/** La lista delle frequenze dell'italiano (~0,6 MB, caricata la prima volta che serve). */
function loadFreqText(): Promise<string | null> {
  if (!freqText)
    freqText = fetch(freqUrl)
      .then((r) => r.text())
      .catch(() => {
        freqText = null
        return null
      })
  return freqText
}

let freqList: FreqList | null = null

// ---- thread a parte ----

/** undefined: non ancora provato; null: non disponibile (si lavora qui). */
let worker: Worker | null | undefined
let freqSent = false
let nextId = 0
const waiting = new Map<number, { resolve: (t: Tic[]) => void; reject: (e: Error) => void }>()
/** Oltre questo tempo il thread a parte si considera bloccato. */
const WORKER_TIMEOUT = 30000

function getWorker(): Worker | null {
  if (worker !== undefined) return worker
  worker = null
  try {
    const w = new TicsWorker()
    w.onmessage = (e: MessageEvent<{ id: number; tics?: Tic[]; error?: string }>) => {
      const p = waiting.get(e.data.id)
      waiting.delete(e.data.id)
      if (e.data.tics) p?.resolve(e.data.tics)
      else p?.reject(new Error(e.data.error))
    }
    w.onerror = () => {
      w.terminate()
      worker = null
      for (const p of waiting.values()) p.reject(new Error('thread dei tic non disponibile'))
      waiting.clear()
    }
    worker = w
  } catch {
    worker = null
  }
  return worker
}

async function analyze(job: TicsJob): Promise<Tic[]> {
  const useFreq = job.settings.italiano && job.settings.modo !== 'lista'
  const text = useFreq ? await loadFreqText() : null
  const w = typeof Worker === 'undefined' ? null : getWorker()
  if (w) {
    try {
      return await new Promise<Tic[]>((resolve, reject) => {
        const id = ++nextId
        const timer = setTimeout(() => {
          waiting.delete(id)
          reject(new Error('tempo scaduto'))
        }, WORKER_TIMEOUT)
        const done = <T,>(fn: (v: T) => void) => (v: T): void => {
          clearTimeout(timer)
          fn(v)
        }
        waiting.set(id, { resolve: done(resolve), reject: done(reject) })
        const req: TicsRequest = { id, ...job, useFreq: !!text, freq: text && !freqSent ? text : undefined }
        if (text) freqSent = true
        w.postMessage(req)
      })
    } catch {
      /* il thread a parte non risponde: si cerca qui */
    }
  }
  if (text && !freqList) freqList = new FreqList(text)
  return analyzeTics(job, text ? freqList : null)
}

// ---- testo del libro ----

/** Le parole dei nomi del Mondo (personaggi, luoghi…): non sono tic. */
function worldWords(): string[] {
  const out = new Set<string>()
  for (const n of vault.notes.values()) {
    if (inManuscript(n.path)) continue
    for (const w of n.title.toLowerCase().split(/[^\p{L}']+/u)) if (w.length >= 3) out.add(w)
  }
  return [...out]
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

/** Paragrafi di ogni scena: si rifanno solo per le scene cambiate (una scheda cambiata è un oggetto nuovo). */
const parasCache = new WeakMap<Note, string[]>()
function parasOf(path: string): string[] {
  const n = vault.notes.get(path)
  if (!n) return []
  let p = parasCache.get(n)
  if (!p) parasCache.set(n, (p = markdownParagraphs(n.body)))
  return p
}
const paragraphsOf = (scenes: MsNode[]): string[] => scenes.flatMap((s) => parasOf(s.path))

/** I tic di un pezzo del manoscritto, con le impostazioni di adesso. */
export async function computeTics(path: string, settings: TicSettings = getEditorPrefs().tics): Promise<{ tics: Tic[]; scenes: MsNode[] }> {
  const scenes = scenesUnder(path)
  const paras = paragraphsOf(scenes)
  // i tic si cercano sempre sul libro intero, anche per un capitolo: poi si contano nel pezzo scelto
  const book = bookPath(path + '/x') ?? path
  const whole = book === path || settings.modo === 'lista'
  const tics = await analyze({
    book: whole ? paras : paragraphsOf(scenesUnder(book)),
    part: whole ? null : paras,
    settings,
    names: settings.modo === 'lista' ? [] : worldWords()
  })
  return { tics, scenes }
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
