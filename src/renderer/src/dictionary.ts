// Il Dizionario: sinonimi dal thesaurus incluso (senza internet) e, se c'è la rete, il Wikizionario
// (significati, sinonimi, contrari, parole collegate, e parole la cui definizione contiene una frase).

import thesUrl from './spell/thes/th_it_IT_v2.dat?url'
import { Thesaurus } from '@shared/thesaurus'
import { type WikiEntry, looksItalian, parseWikitext } from '@shared/wiktionary'

let thes: Promise<Thesaurus> | null = null

/** Il thesaurus (caricato la prima volta che serve, ~2 MB). */
export function getThesaurus(): Promise<Thesaurus> {
  if (!thes) {
    thes = fetch(thesUrl)
      .then((r) => r.text())
      .then((t) => new Thesaurus(t))
    thes.catch(() => (thes = null))
  }
  return thes
}

const API = 'https://it.wiktionary.org/w/api.php'

// Wikimedia rifiuta (429) troppe richieste insieme: al massimo due alla volta, e se dice «aspetta» si riprova.
let running = 0
const waiting: (() => void)[] = []
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

async function api(params: Record<string, string>): Promise<unknown> {
  if (running >= 2) await new Promise<void>((r) => waiting.push(r))
  running++
  try {
    const q = new URLSearchParams({ format: 'json', formatversion: '2', origin: '*', ...params })
    for (let attempt = 0; ; attempt++) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 10000)
      try {
        // Wikimedia chiede che i programmi si presentino (il browser non lascia cambiare lo User-Agent)
        const r = await fetch(`${API}?${q}`, { signal: ctrl.signal, headers: { 'Api-User-Agent': 'BookOfLore/0.1' } })
        if (r.status === 429 && attempt < 2) {
          await sleep(1500 * (attempt + 1))
          continue
        }
        if (!r.ok) throw new Error(r.status === 429 ? 'busy' : `Wikizionario: ${r.status}`)
        return await r.json()
      } finally {
        clearTimeout(timer)
      }
    }
  } finally {
    running--
    waiting.shift()?.()
  }
}

interface Page {
  title: string
  missing?: boolean
  revisions?: { slots: { main: { content: string } } }[]
}

interface Query {
  query?: { pages?: Page[]; normalized?: { from: string; to: string }[]; redirects?: { from: string; to: string }[] }
}

/** Il testo di più pagine con una richiesta sola: titolo chiesto → pagina (seguendo i rinvii). */
async function pages(titles: string[]): Promise<Map<string, Page>> {
  const out = new Map<string, Page>()
  if (!titles.length) return out
  const j = (await api({
    action: 'query',
    prop: 'revisions',
    rvprop: 'content',
    rvslots: 'main',
    redirects: '1',
    titles: titles.slice(0, 50).join('|')
  })) as Query
  const byTitle = new Map((j.query?.pages ?? []).map((pg) => [pg.title, pg]))
  const norm = new Map((j.query?.normalized ?? []).map((n) => [n.from, n.to]))
  const redir = new Map((j.query?.redirects ?? []).map((n) => [n.from, n.to]))
  for (const t of titles) {
    const n = norm.get(t) ?? t
    const pg = byTitle.get(redir.get(n) ?? n)
    if (pg) out.set(t, pg)
  }
  return out
}

const parsePage = (pg: Page | undefined): WikiEntry | null =>
  pg && !pg.missing && pg.revisions ? parseWikitext(pg.title, pg.revisions[0].slots.main.content) : null

const entryCache = new Map<string, Promise<WikiEntry[]>>()

/**
 * Le voci del Wikizionario di più parole o espressioni, con poche richieste (Wikimedia non ne vuole tante).
 * Per una forma flessa («petali») c'è anche la parola base («petalo»). Lista vuota se non c'è.
 */
export function wikiEntriesMany(words: string[]): Promise<Map<string, WikiEntry[]>> {
  const keys = [...new Set(words.map((w) => w.trim().toLowerCase()).filter(Boolean))]
  const todo = keys.filter((k) => !entryCache.has(k))
  if (todo.length) {
    const job = (async () => {
      const got = await pages(todo)
      const first = new Map(todo.map((k) => [k, parsePage(got.get(k))]))
      const bases = [...new Set([...first.values()].flatMap((e) => e?.formOf.slice(0, 3) ?? []))]
      const baseGot = await pages(bases)
      const res = new Map<string, WikiEntry[]>()
      for (const k of todo) {
        const e = first.get(k)
        res.set(k, e ? [e, ...e.formOf.slice(0, 3).flatMap((f) => parsePage(baseGot.get(f)) ?? [])] : [])
      }
      return res
    })()
    for (const k of todo) {
      const one = job.then((r) => r.get(k) ?? [])
      entryCache.set(k, one)
      one.catch(() => entryCache.delete(k))
    }
  }
  return Promise.all(keys.map((k) => entryCache.get(k)!)).then((lists) => new Map(keys.map((k, i) => [k, lists[i]])))
}

/** La voce del Wikizionario di una parola (vedi wikiEntriesMany). */
export function wikiEntries(word: string): Promise<WikiEntry[]> {
  return wikiEntriesMany([word]).then((m) => m.get(word.trim().toLowerCase()) ?? [])
}

export interface Described {
  word: string
  /** Il primo significato, per capire al volo. */
  def: string
}

const describeCache = new Map<string, Promise<Described[]>>()

/**
 * Dizionario al contrario: parole italiane la cui pagina contiene le parole della frase
 * («colore oro» → aureo, aurato, dorato…), con il loro primo significato.
 */
export function describedBy(phrase: string, words: string[]): Promise<Described[]> {
  const key = phrase.trim().toLowerCase()
  let p = describeCache.get(key)
  if (!p) {
    p = (async () => {
      const j = (await api({ action: 'query', list: 'search', srsearch: words.join(' '), srnamespace: '0', srlimit: '40' })) as {
        query?: { search?: { title: string }[] }
      }
      const skip = new Set([key, ...words])
      const titles = (j.query?.search ?? []).map((s) => s.title).filter((t) => looksItalian(t) && t[0] === t[0].toLowerCase() && !skip.has(t.toLowerCase()))
      const out: Described[] = []
      for (const pg of (await pages(titles.slice(0, 25))).values()) {
        const e = parsePage(pg)
        const def = e?.senses[0]?.defs[0]
        if (e && def && !e.formOf.length) out.push({ word: e.title, def })
      }
      // prima le parole il cui significato contiene più parole della frase
      const score = (d: Described): number => words.filter((w) => d.def.toLowerCase().includes(w.slice(0, Math.max(3, w.length - 1)))).length
      const order = new Map(titles.map((t, i) => [t, i]))
      // tengono solo quelle che nel significato nominano tutte le parole (con 3 o più parole: tutte meno una)
      const need = words.length >= 3 ? words.length - 1 : words.length
      return out
        .filter((d) => score(d) >= need)
        .sort((a, b) => score(b) - score(a) || (order.get(a.word) ?? 0) - (order.get(b.word) ?? 0))
        .slice(0, 15)
    })()
    describeCache.set(key, p)
    p.catch(() => describeCache.delete(key))
  }
  return p
}
