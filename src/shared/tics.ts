// Tic di scrittura: parole, espressioni, gesti e attacchi di frase che l'autore ripete in tutto il libro.
// Due modi: la ricerca automatica (confronta il libro con l'italiano comune e cerca le espressioni che
// tornano spesso nei propri testi) o una lista scritta a mano. Le categorie filtrano la ricerca automatica.

import { sentences } from './style'
import type { Token } from './proofing'

export type TicCategory = 'parole' | 'espressioni' | 'gesti' | 'filtro' | 'inizi' | 'punteggiatura'
/** Categoria di un tic trovato: una della ricerca automatica, o della lista personale. */
export type TicKind = TicCategory | 'lista'
export type TicSensitivity = 'bassa' | 'media' | 'alta'

export const TIC_CATEGORIES: { id: TicCategory; label: string; desc: string; example: string }[] = [
  { id: 'parole', label: 'Parole', desc: 'Parole usate molto più che nell’italiano comune', example: 'improvvisamente' },
  { id: 'espressioni', label: 'Espressioni tue', desc: 'Gruppi di parole che tornano spesso nei tuoi testi', example: 'in un batter d’occhio' },
  { id: 'gesti', label: 'Gesti', desc: 'Gesti ripetuti dei personaggi: sospirò, annuì, scosse la testa…', example: 'annuì' },
  { id: 'filtro', label: 'Verbi filtro', desc: 'Vide che, sentì che, si accorse…: mettono un filtro tra il lettore e la scena', example: 'si accorse' },
  { id: 'inizi', label: 'Inizi di frase', desc: 'Frasi che cominciano troppo spesso allo stesso modo (Poi, Mentre, col gerundio…)', example: 'Poi' },
  { id: 'punteggiatura', label: 'Punteggiatura', desc: 'Troppi puntini di sospensione o punti esclamativi', example: '…' }
]

export interface TicSettings {
  /** Ricerca automatica o solo la lista personale. */
  modo: 'automatica' | 'lista'
  /** Confronto con l'italiano comune (lista di frequenze). */
  italiano: boolean
  /** Confronto coi propri testi: espressioni che tornano spesso nel libro. */
  testi: boolean
  categorie: Record<TicCategory, boolean>
  sensibilita: TicSensitivity
  /** Lista personale: un tic per riga; «sospir*» vale per sospirò, sospirando… */
  lista: string
}

export const DEFAULT_TIC_SETTINGS: TicSettings = {
  modo: 'automatica',
  italiano: true,
  testi: true,
  categorie: { parole: true, espressioni: true, gesti: true, filtro: true, inizi: true, punteggiatura: true },
  sensibilita: 'media',
  lista: ''
}

export function cleanTicSettings(raw: unknown): TicSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<TicSettings>
  const bool = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)
  const cats = (r.categorie && typeof r.categorie === 'object' ? r.categorie : {}) as Partial<Record<TicCategory, unknown>>
  return {
    modo: r.modo === 'lista' ? 'lista' : 'automatica',
    italiano: bool(r.italiano, true),
    testi: bool(r.testi, true),
    categorie: Object.fromEntries(TIC_CATEGORIES.map((c) => [c.id, bool(cats[c.id], true)])) as Record<TicCategory, boolean>,
    sensibilita: r.sensibilita === 'bassa' || r.sensibilita === 'alta' ? r.sensibilita : 'media',
    lista: typeof r.lista === 'string' ? r.lista : ''
  }
}

// ---------------------------------------------------------------------------
// Frequenze dell'italiano comune

/** Lista di frequenze: «parola conteggio» per riga, la prima riga «#totale N». */
export class FreqList {
  readonly total: number
  private readonly counts = new Map<string, number>()
  private readonly ranks = new Map<string, number>()

  constructor(text: string) {
    let total = 0
    let rank = 0
    for (const line of text.split('\n')) {
      if (!line) continue
      const sp = line.lastIndexOf(' ')
      if (line.startsWith('#totale')) {
        total = Number(line.slice(sp + 1))
        continue
      }
      const w = line.slice(0, sp)
      if (this.counts.has(w)) continue
      this.counts.set(w, Number(line.slice(sp + 1)))
      this.ranks.set(w, ++rank)
    }
    this.total = total || [...this.counts.values()].reduce((a, b) => a + b, 0)
  }

  count(w: string): number {
    return this.counts.get(w) ?? 0
  }

  /** Posizione nella classifica (1 = la più usata), Infinity se non c'è. */
  rank(w: string): number {
    return this.ranks.get(w) ?? Infinity
  }
}

// ---------------------------------------------------------------------------
// Parole del testo

export interface Unit {
  from: number
  to: number
  /** Minuscola, con l'apostrofo dritto. */
  w: string
  /** Scritta con la maiuscola. */
  cap: boolean
}

/** Le parole di un paragrafo, con gli articoli apostrofati staccati: «dell'oro» → «dell'», «oro». */
export function units(tokens: Token[]): Unit[] {
  const out: Unit[] = []
  for (const t of tokens) {
    const plain = t.text.replace(/’/g, "'")
    const el = /^(\p{L}{1,6}')(?=\p{L})/u.exec(plain)
    if (el) {
      out.push({ from: t.from, to: t.from + el[1].length, w: el[1].toLowerCase(), cap: /^\p{Lu}/u.test(plain) })
      const rest = plain.slice(el[1].length)
      out.push({ from: t.from + el[1].length, to: t.to, w: rest.toLowerCase(), cap: /^\p{Lu}/u.test(rest) })
    } else out.push({ from: t.from, to: t.to, w: plain.toLowerCase(), cap: /^\p{Lu}/u.test(plain) })
  }
  return out
}

/** Pezzi di frase senza punteggiatura in mezzo (le espressioni non scavalcano virgole e punti). */
function segments(text: string, us: Unit[]): Unit[][] {
  const out: Unit[][] = []
  let cur: Unit[] = []
  for (let i = 0; i < us.length; i++) {
    if (cur.length) {
      const gap = text.slice(us[i - 1].to, us[i].from)
      if (/[^\s'’]/.test(gap)) {
        out.push(cur)
        cur = []
      }
    }
    cur.push(us[i])
  }
  if (cur.length) out.push(cur)
  return out
}

/** Parole che da sole non fanno un tic: articoli, preposizioni, pronomi, ausiliari, congiunzioni. */
const STOP = new Set(
  (
    'il lo la i gli le un uno una un\' l\' di a da in con su per tra fra del dello della dei degli delle dal dallo dalla dai dagli dalle ' +
    'al allo alla ai agli alle nel nello nella nei negli nelle sul sullo sulla sui sugli sulle col coi d\' dell\' all\' dall\' nell\' sull\' ' +
    'e ed o od ma però che chi cui non né come se anche più meno già poi ora qui qua lì là ci vi si ne mi ti me te ' +
    'lui lei noi voi loro egli ella esso essa essi esse c\' m\' t\' s\' v\' n\' quell\' quest\' ' +
    'suo sua suoi sue mio mia miei mie tuo tua tuoi tue nostro nostra nostri nostre vostro vostra loro ' +
    'questo questa questi queste quello quella quelli quelle quel quei quegli ' +
    'è era erano sono sei siamo siete fu furono sarà sarebbe sia fosse fossero essere stato stata stati state ero eri ' +
    'ho hai ha abbiamo avete hanno aveva avevano avevo ebbe avere avuto avesse ' +
    'tutto tutta tutti tutte ogni quando dove mentre perché poiché quindi allora così sempre mai ancora quasi solo cosa ' +
    'molto poco tanto troppo niente nulla qualcosa qualcuno nessuno altro altra altri altre stesso stessa ' +
    'disse chiese rispose fece fare fatto'
  ).split(/\s+/)
)

/** Parole a cui un'espressione può cominciare pur essendo comuni: «si morse il labbro», «gli occhi…». */
const OPENERS_OK = new Set(['si', 'mi', 'ti', 'ci', 'vi', 'ne', 'in', 'con', 'a', 'per', 'di', 'da', 'senza', 'come', 'non'])
/** Parole che non chiudono un'espressione (la lascerebbero a metà). */
const BAD_END = new Set([
  ...'il lo la i gli le un uno una di a da in con su per tra fra e ed o od ma che chi cui non né come se si mi ti ci vi ne del della dei degli delle al alla ai agli alle nel nella nei negli nelle sul sulla sui'.split(' '),
  "l'",
  "un'",
  "d'",
  "dell'",
  "all'",
  "nell'",
  "dall'",
  "sull'",
  "c'"
])

// ---------------------------------------------------------------------------
// Gesti e verbi filtro

/** Gesti tipici dei personaggi: radici (con * finale) o espressioni. */
const GESTURES: string[] = [
  'sospir*',
  'annu*',
  'sorris*',
  'sorrid*',
  'sogghign*',
  'ghign*',
  'scosse la testa',
  'scosse il capo',
  'scuot* la testa',
  'scuot* il capo',
  'alzò le spalle',
  'scrollò le spalle',
  'strinse le spalle',
  'spallucce',
  'sopracciglio',
  'sopracciglia',
  'aggrott*',
  'si morse il labbro',
  'mordendosi il labbro',
  'si morse le labbra',
  'deglut*',
  'sbuff*',
  'strinse i pugni',
  'serrò i pugni',
  'strinse i denti',
  'digrign*',
  'sbatté le palpebre',
  'sbatt* le ciglia',
  'socchiuse gli occhi',
  'strizzò gli occhi',
  'alzò gli occhi',
  'abbassò lo sguardo',
  'alzò lo sguardo',
  'distolse lo sguardo',
  'incrociò le braccia',
  'si passò una mano',
  'si passò la mano',
  'si schiarì la voce',
  'trattenne il fiato',
  'trattenne il respiro',
  'prese un respiro',
  'fece un respiro',
  'tirò un sospiro',
  'rabbrivid*',
  'arross*',
  'impallid*',
  'inarcò',
  'si irrigidì',
  'si strinse nelle spalle',
  'fece spallucce',
  'si grattò',
  'roteò gli occhi'
]

/** Verbi che filtrano la scena attraverso un personaggio. */
const FILTERS: string[] = [
  'vide che',
  'sentì che',
  'sentiva che',
  'notò che',
  'notò',
  'si accorse',
  'si accorgeva',
  'si rese conto',
  'si rendeva conto',
  'percepì',
  'pensò che',
  'capì che',
  'sapeva che',
  'sembrava',
  'sembrò',
  'parve',
  'pareva',
  'si chiese',
  'si domandò',
  'osservò',
  'udì',
  'avvertì'
]

// ---------------------------------------------------------------------------
// Il tic e come lo si riconosce nel testo

export interface Tic {
  /** Chiave unica: categoria e forma. */
  id: string
  kind: TicKind
  /** Le parole, in minuscolo; «x*» = comincia per x, «*x» = finisce per x, «a|b» = una delle due. */
  seq: string[]
  /** Vale solo a inizio frase. */
  atStart?: boolean
  /** Segno di punteggiatura (al posto delle parole). */
  punct?: string
  /** Come si mostra. */
  label: string
  /** Quante volte compare nel testo analizzato. */
  count: number
  /** Spiegazione (nel tasto destro e nel rapporto). */
  why: string
}

const unitMatches = (pat: string, w: string): boolean =>
  pat.split('|').some((p) => (p.endsWith('*') ? w.startsWith(p.slice(0, -1)) && w.length > p.length - 1 : p.startsWith('*') ? w.endsWith(p.slice(1)) && w.length > p.length : w === p))

/** Le parole di una riga della lista o di un gesto: «scosse la testa» → [scosse, la, testa]. */
export function patternSeq(line: string): string[] {
  const out: string[] = []
  for (const part of line.toLowerCase().replace(/’/g, "'").trim().split(/\s+/)) {
    if (!part) continue
    const el = /^(\p{L}{1,6}')(\p{L}.*)$/u.exec(part)
    if (el) out.push(el[1], el[2])
    else out.push(part.replace(/[^\p{L}'*|]/gu, ''))
  }
  return out.filter(Boolean)
}

/** La lista personale: un tic per riga; righe vuote e quelle che cominciano con # non contano. */
export function parseTicList(text: string): Tic[] {
  const out: Tic[] = []
  const seen = new Set<string>()
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const punct = /^[.!?…—–-]+$/.test(line) ? (line === '...' ? '…' : line) : undefined
    const seq = punct ? [] : patternSeq(line)
    if (!punct && !seq.length) continue
    const id = 'lista:' + (punct ?? seq.join(' '))
    if (seen.has(id)) continue
    seen.add(id)
    out.push({ id, kind: 'lista', seq, punct, label: line, count: 0, why: `Tic della tua lista: «${line}»` })
  }
  return out
}

export interface TicMatch {
  from: number
  to: number
  tic: Tic
}

/** Riconosce i tic in un paragrafo (posizioni nel testo del paragrafo). */
export class TicMatcher {
  private readonly byFirst = new Map<string, Tic[]>()
  private readonly wild: Tic[] = []
  private readonly puncts: Tic[] = []

  constructor(readonly tics: Tic[]) {
    for (const t of tics) {
      if (t.punct) this.puncts.push(t)
      else if (/[*|]/.test(t.seq[0])) this.wild.push(t)
      else {
        const l = this.byFirst.get(t.seq[0])
        if (l) l.push(t)
        else this.byFirst.set(t.seq[0], [t])
      }
    }
  }

  get size(): number {
    return this.tics.length
  }

  match(text: string, tokens: Token[]): TicMatch[] {
    const out: TicMatch[] = []
    if (!this.tics.length) return out
    const us = units(tokens)
    const starts = this.byFirstStart(text, us)
    let busyTo = -1
    for (let i = 0; i < us.length; i++) {
      if (us[i].from < busyTo) continue
      const cands = [...(this.byFirst.get(us[i].w) ?? []), ...this.wild]
      let best: { tic: Tic; end: number } | null = null
      for (const t of cands) {
        if (t.atStart && !starts.has(i)) continue
        if (i + t.seq.length > us.length) continue
        let ok = true
        for (let k = 0; k < t.seq.length && ok; k++) {
          if (!unitMatches(t.seq[k], us[i + k].w)) ok = false
          // le parole di un'espressione stanno nello stesso pezzo di frase
          else if (k > 0 && /[^\s'’]/.test(text.slice(us[i + k - 1].to, us[i + k].from))) ok = false
        }
        if (ok && (!best || t.seq.length > best.tic.seq.length)) best = { tic: t, end: i + t.seq.length - 1 }
      }
      if (best) {
        out.push({ from: us[i].from, to: us[best.end].to, tic: best.tic })
        busyTo = us[best.end].to
      }
    }
    for (const t of this.puncts) {
      const re = t.punct === '…' ? /…|\.\.\./g : new RegExp(t.punct!.replace(/[.?*+^$()[\]{}|\\]/g, '\\$&').replace(/!/g, '!'), 'g')
      for (const m of text.matchAll(re)) out.push({ from: m.index!, to: m.index! + m[0].length, tic: t })
    }
    return out.sort((a, b) => a.from - b.from)
  }

  /** Indici delle parole che cominciano una frase. */
  private byFirstStart(text: string, us: Unit[]): Set<number> {
    const out = new Set<number>()
    if (!this.tics.some((t) => t.atStart)) return out
    let j = 0
    for (const s of sentences(text)) {
      while (j < us.length && us[j].from < s.from) j++
      if (j < us.length && us[j].to <= s.to) out.add(j)
    }
    return out
  }
}

// ---------------------------------------------------------------------------
// Ricerca automatica su un libro

export interface AnalyzeOptions {
  settings: TicSettings
  /** Lista delle frequenze dell'italiano (null: confronto solo coi propri testi). */
  freq: FreqList | null
  /** Nomi del Mondo: non sono tic (un personaggio si nomina quanto serve). */
  isName?: (w: string) => boolean
}

const LEVELS: Record<
  TicSensitivity,
  { ratio: number; per10k: number; minCount: number; maxWords: number; maxExpr: number; start: number; punct: number; gesture: number; spread: number }
> = {
  bassa: { ratio: 12, per10k: 4, minCount: 12, maxWords: 15, maxExpr: 15, start: 0.06, punct: 60, gesture: 1.2, spread: 0.6 },
  media: { ratio: 6, per10k: 2.5, minCount: 8, maxWords: 30, maxExpr: 30, start: 0.04, punct: 35, gesture: 0.6, spread: 0.5 },
  alta: { ratio: 3, per10k: 1.2, minCount: 5, maxWords: 60, maxExpr: 60, start: 0.025, punct: 20, gesture: 0.3, spread: 0.3 }
}

/** In quante parti si divide il libro per vedere se una parola torna dappertutto. */
const CHUNKS = 10

/** Parole dopo cui viene un nome: articoli, preposizioni articolate, possessivi, dimostrativi. */
const DETERMINERS = new Set(
  (
    "il lo la i gli le un uno una un' l' del dello della dei degli delle dell' al allo alla ai agli alle all' dal dallo dalla dai dagli dalle dall' " +
    "nel nello nella nei negli nelle nell' sul sullo sulla sui sugli sulle sull' col coi " +
    'suo sua suoi sue mio mia miei mie tuo tua tuoi tue nostro nostra nostri nostre vostro vostra vostri vostre ' +
    "questo questa questi queste quel quello quella quei quegli quelle quell' quest'"
  ).split(/\s+/)
)

/** Nomi che sono tic anche se sono nomi: corpo, sguardo, voce, emozioni descritte da fuori. */
const BODY_NOUNS = new Set(
  'sguardo sguardi occhi occhio viso volto faccia voce mano mani labbra labbro bocca cuore respiro fiato silenzio sorriso smorfia espressione ' +
    'sopracciglio sopracciglia spalle spalla brivido brividi lacrime lacrima pugni pugno gola schiena capelli guance guancia fronte mascella denti petto stomaco ' +
    // il tempo: «in quel momento», «per un istante», «all'improvviso»
    'momento istante attimo tratto improvviso secondo secondi colpo'
      .split(' ')
)

/** Parole con cui comincia un'espressione di due parole: «si voltò», «non riuscì», «ne approfittò». */
const PAIR_OPENERS = new Set(['si', 'mi', 'ti', 'ci', 'vi', 'ne', 'non', 'senza', 'come'])

/** Articoli e pronomi personali: aprono moltissime frasi senza essere un tic. */
const NORMAL_OPENERS = new Set(['il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', "l'", "un'", 'lui', 'lei', 'io', 'tu', 'noi', 'voi', 'loro', 'non', 'è', 'era', 'ma', 'e', 'che'])

const fmtN = (n: number): string => (n >= 10 ? Math.round(n).toLocaleString('it-IT') : n.toLocaleString('it-IT', { maximumFractionDigits: 1 }))

/**
 * I tic di un libro (o di una parte): i paragrafi sono il testo semplice, come nell'editor.
 * Con la lista personale restituisce i tic della lista con quante volte compaiono.
 */
export function findTics(paragraphs: string[], tokenizeFn: (t: string) => Token[], o: AnalyzeOptions): Tic[] {
  const s = o.settings
  const paras = paragraphs.map((text) => ({ text, us: units(tokenizeFn(text)) }))
  const total = paras.reduce((n, p) => n + p.us.length, 0)
  if (s.modo === 'lista') return countTics(parseTicList(s.lista), paragraphs, tokenizeFn)
  if (!total) return []
  const L = LEVELS[s.sensibilita]
  const cat = s.categorie
  const minCount = Math.max(L.minCount, (total * L.per10k) / 10000)
  const out: Tic[] = []

  // conteggi delle parole, e quante volte una parola è maiuscola a metà frase (un nome)
  const counts = new Map<string, number>()
  const capsMid = new Map<string, number>()
  const openers = new Map<string, number>()
  /** Volte in cui la parola viene dopo un articolo o simili (è un nome: la locanda, il padre). */
  const afterDet = new Map<string, number>()
  /** In quali parti del libro compare (il libro diviso in CHUNKS parti uguali). */
  const spread = new Map<string, Set<number>>()
  const chunkOf = (seen: number): number => Math.min(CHUNKS - 1, Math.floor((seen * CHUNKS) / total))
  let seen = 0
  let gerundOpen = 0
  let nSent = 0
  for (const p of paras) {
    const starts = new Set<number>()
    let j = 0
    for (const se of sentences(p.text)) {
      while (j < p.us.length && p.us[j].from < se.from) j++
      if (j < p.us.length && p.us[j].to <= se.to) {
        starts.add(j)
        nSent++
        const w = p.us[j].w
        openers.set(w, (openers.get(w) ?? 0) + 1)
        if (/(ando|endo)$/.test(w) && w.length > 5) gerundOpen++
      }
    }
    const ch = chunkOf(seen)
    p.us.forEach((u, i) => {
      counts.set(u.w, (counts.get(u.w) ?? 0) + 1)
      if (u.cap && !starts.has(i)) capsMid.set(u.w, (capsMid.get(u.w) ?? 0) + 1)
      if (i > 0 && DETERMINERS.has(p.us[i - 1].w)) afterDet.set(u.w, (afterDet.get(u.w) ?? 0) + 1)
      let sp = spread.get(u.w)
      if (!sp) spread.set(u.w, (sp = new Set()))
      sp.add(ch)
    })
    seen += p.us.length
  }
  const isNameLike = (w: string): boolean => (capsMid.get(w) ?? 0) > 0.3 * (counts.get(w) ?? 1) || !!o.isName?.(w)
  /** Un nome di cosa (il padre, la locanda): è l'argomento del libro, non un tic; i nomi del corpo e dello sguardo sì. */
  const isTopicNoun = (w: string): boolean => (afterDet.get(w) ?? 0) >= 0.4 * (counts.get(w) ?? 1) && !BODY_NOUNS.has(w)
  /** Sparsa in tutto il libro (un tic torna ovunque; un argomento sta in pochi capitoli). */
  const spreadOk = (ws: string[]): boolean => total < 4000 || Math.min(...ws.map((w) => spread.get(w)?.size ?? 0)) >= L.spread * CHUNKS

  // gesti e verbi filtro: si contano sempre (non dipendono dal confronto)
  const fixed: Tic[] = []
  if (cat.gesti) for (const g of GESTURES) fixed.push({ id: 'gesti:' + g, kind: 'gesti', seq: patternSeq(g), label: g.replace(/\*$/, '…'), count: 0, why: '' })
  if (cat.filtro) for (const f of FILTERS) fixed.push({ id: 'filtro:' + f, kind: 'filtro', seq: patternSeq(f), label: f, count: 0, why: '' })
  // per i gesti con la radice si contano le singole forme (annuì, annuendo…): il tic è la forma ripetuta
  const fixedCounts = new Map<string, { tic: Tic; forms: Map<string, number> }>()
  if (fixed.length) {
    const m = new TicMatcher(fixed)
    for (const p of paras)
      for (const hit of m.match(p.text, tokenizeFn(p.text))) {
        const form = p.text.slice(hit.from, hit.to).toLowerCase().replace(/’/g, "'")
        let e = fixedCounts.get(hit.tic.id)
        if (!e) fixedCounts.set(hit.tic.id, (e = { tic: hit.tic, forms: new Map() }))
        e.forms.set(form, (e.forms.get(form) ?? 0) + 1)
      }
  }
  const gestureMin = Math.max(3, (total * L.gesture) / 10000)
  const covered = new Set<string>()
  for (const { tic, forms } of fixedCounts.values()) {
    const n = [...forms.values()].reduce((a, b) => a + b, 0)
    const min = tic.kind === 'filtro' ? gestureMin * 2 : gestureMin
    if (n < min) continue
    const top = [...forms].sort((a, b) => b[1] - a[1])
    const what = tic.kind === 'gesti' ? 'Gesto ripetuto' : 'Verbo filtro: mostra la scena invece di dire che il personaggio la vede o la sente'
    out.push({
      ...tic,
      label: tic.seq.some((x) => x.includes('*')) ? top.slice(0, 3).map(([f]) => f).join(', ') : tic.label,
      count: n,
      why: `${what} (${n} volte, 1 ogni ${fmtN(total / n)} parole)`
    })
    for (const [f] of forms) covered.add(f)
  }

  // parole usate molto più che nell'italiano comune
  if (cat.parole && s.italiano && o.freq) {
    const F = o.freq
    const cands: { w: string; c: number; ratio: number; g2: number }[] = []
    for (const [w, c] of counts) {
      if (c < minCount || w.length < 4 || STOP.has(w) || w.endsWith("'") || covered.has(w) || isNameLike(w) || isTopicNoun(w) || !spreadOk([w])) continue
      const ref = F.count(w)
      // parola che l'italiano comune non conosce: un nome inventato, non un tic
      if (!ref) continue
      const e1 = (total * (c + ref)) / (total + F.total)
      const e2 = (F.total * (c + ref)) / (total + F.total)
      if (c <= e1) continue
      const g2 = 2 * (c * Math.log(c / e1) + ref * Math.log(ref / e2))
      const ratio = c / ((total * ref) / F.total)
      if (ratio < L.ratio || g2 < 30) continue
      cands.push({ w, c, ratio, g2 })
    }
    cands.sort((a, b) => b.g2 - a.g2)
    for (const k of cands.slice(0, L.maxWords))
      out.push({
        id: 'parole:' + k.w,
        kind: 'parole',
        seq: [k.w],
        label: k.w,
        count: k.c,
        why: `Usata ${k.c} volte (1 ogni ${fmtN(total / k.c)} parole): ${fmtN(k.ratio)} volte più che nell’italiano comune`
      })
  }

  // espressioni che tornano spesso nei propri testi
  if (cat.espressioni && s.testi) {
    const grams = new Map<string, number>()
    for (const p of paras)
      for (const seg of segments(p.text, p.us))
        for (let n = 2; n <= 5; n++)
          for (let i = 0; i + n <= seg.length; i++) {
            const g = seg.slice(i, i + n)
            if (STOP.has(g[0].w) && !OPENERS_OK.has(g[0].w)) continue
            // «la porta», «a terra»: articolo o preposizione + una parola sola non fanno un tic
            if (n === 2 && !PAIR_OPENERS.has(g[0].w)) continue
            if (BAD_END.has(g[n - 1].w)) continue
            if (!g.some((u) => !STOP.has(u.w) && u.w.length >= 3 && !u.w.endsWith("'"))) continue
            if (g.some((u) => isNameLike(u.w))) continue
            const key = g.map((u) => u.w).join(' ')
            grams.set(key, (grams.get(key) ?? 0) + 1)
          }
    const exprMin = Math.max(L.minCount / 2, (total * L.per10k) / 20000)
    const cands = [...grams].filter(([, c]) => c >= exprMin)
    // un pezzo di un'espressione più lunga che compare quasi sempre con lei: resta solo la lunga
    const longFirst = cands.sort((a, b) => b[0].split(' ').length - a[0].split(' ').length)
    const kept: [string, number][] = []
    for (const [k, c] of longFirst) {
      if (kept.some(([lk, lc]) => (' ' + lk + ' ').includes(' ' + k + ' ') && lc >= c * 0.7)) continue
      kept.push([k, c])
    }
    // le espressioni dell'italiano comune (per esempio «di nuovo») contano meno se il confronto con l'italiano è acceso
    const score = ([k, c]: [string, number]): number => {
      const n = k.split(' ').length
      let sc = c * (1 + 0.35 * (n - 2))
      if (s.italiano && o.freq) {
        const rare = k.split(' ').filter((w) => !STOP.has(w) && o.freq!.rank(w) > 3000).length
        sc *= 1 + 0.3 * rare
      }
      return sc
    }
    kept.sort((a, b) => score(b) - score(a))
    let added = 0
    for (const [k, c] of kept) {
      if (added >= L.maxExpr) break
      const seq = k.split(' ')
      const content = seq.filter((w) => !STOP.has(w))
      if (!spreadOk(content) || content.some(isTopicNoun)) continue
      // «si avvicinò» al posto di «avvicinò», se compaiono quasi sempre insieme
      const inner = out.findIndex((t) => t.kind === 'parole' && seq.includes(t.seq[0]) && c >= 0.7 * t.count)
      if (inner >= 0) out.splice(inner, 1)
      // un gesto già contato tra i gesti
      if (cat.gesti && GESTURES.some((g) => fullMatch(patternSeq(g), seq))) continue
      added++
      out.push({
        id: 'espressioni:' + k,
        kind: 'espressioni',
        seq,
        label: k.replace(/' /g, "'"),
        count: c,
        why: `Espressione ripetuta ${c} volte (1 ogni ${fmtN(total / c)} parole)`
      })
    }
  }

  // inizi di frase
  if (cat.inizi && nSent >= 30) {
    for (const [w, c] of openers) {
      if (NORMAL_OPENERS.has(w) || isNameLike(w) || c < 10) continue
      const share = c / nSent
      if (share < L.start) continue
      out.push({
        id: 'inizi:' + w,
        kind: 'inizi',
        seq: [w],
        atStart: true,
        label: w[0].toUpperCase() + w.slice(1) + '…',
        count: c,
        why: `${c} frasi su ${nSent} cominciano con «${w}» (${Math.round(share * 100)}%)`
      })
    }
    const gShare = gerundOpen / nSent
    if (gerundOpen >= 10 && gShare >= L.start)
      out.push({
        id: 'inizi:gerundio',
        kind: 'inizi',
        seq: ['*ando|*endo'],
        atStart: true,
        label: 'Gerundio a inizio frase',
        count: gerundOpen,
        why: `${gerundOpen} frasi su ${nSent} cominciano col gerundio (${Math.round(gShare * 100)}%)`
      })
  }

  // punteggiatura
  if (cat.punteggiatura) {
    const all = paragraphs.join('\n')
    for (const [p, re, name] of [
      ['…', /…|\.\.\./g, 'puntini di sospensione'],
      ['!', /!/g, 'punti esclamativi']
    ] as const) {
      const n = (all.match(re) ?? []).length
      const per10k = (n * 10000) / total
      if (n >= 10 && per10k >= L.punct)
        out.push({ id: 'punteggiatura:' + p, kind: 'punteggiatura', seq: [], punct: p, label: p, count: n, why: `${n} ${name}: ${fmtN(per10k)} ogni 10.000 parole` })
    }
  }

  return out
}

const fullMatch = (pat: string[], seq: string[]): boolean => pat.length === seq.length && pat.every((p, i) => unitMatches(p, seq[i]))

/** Conta quante volte ogni tic compare nei paragrafi. */
export function countTics(tics: Tic[], paragraphs: string[], tokenizeFn: (t: string) => Token[]): Tic[] {
  const m = new TicMatcher(tics)
  const n = new Map<string, number>()
  for (const p of paragraphs) for (const hit of m.match(p, tokenizeFn(p))) n.set(hit.tic.id, (n.get(hit.tic.id) ?? 0) + 1)
  return tics.map((t) => ({ ...t, count: n.get(t.id) ?? 0, why: t.kind === 'lista' ? `${t.why}: ${n.get(t.id) ?? 0} volte` : t.why }))
}

/** Il testo di un file del manoscritto come paragrafi semplici (come li vede l'editor: un collegamento conta un carattere). */
export function markdownParagraphs(md: string): string[] {
  return md
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split(/\n\s*\n|\n(?=#|[-*+] |\d+\. |> )/)
    .map((p) =>
      p
        .replace(/^#{1,6}\s+|^[-*+]\s+|^\d+\.\s+|^>\s?/gm, '')
        .replace(/\[\[[^\]\n]*\]\]/g, '￼')
        .replace(/\\([*_[\]#>`\\-])/g, '$1')
        .replace(/(\*\*|__|\*|_|~~)(?=\S)([^\n]*?\S)\1/g, '$2')
        .replace(/\n/g, ' ')
        .trim()
    )
    .filter(Boolean)
}
