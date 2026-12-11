// Generatore automatico: da una parola italiana trova il significato nel vocabolario delle lingue vere
// (WordNet multilingue) e la fonde col motore della lingua.
import { lemmi, normIt, numeroItaliano } from './italiano'
import type { Fonte, Fonti, Motore } from './fusione'
import type { Voce } from './lingua'

/** [traslitterazione, codice, glossa] per ebraico ed egiziano. */
type Radice = [string, string, string]
/** [campo, inglese, ebraico, egiziano, finlandese, islandese, francese] */
/** [campo, inglese, ebraico, egiziano, finlandese, islandese, francese, russo?, ucraino?, polacco?] */
export type Significato = [
  string,
  string,
  Radice | null,
  Radice | null,
  string | null,
  string | null,
  string | null,
  (string | null)?,
  (string | null)?,
  (string | null)?
]

export interface Vocabolario {
  licenze: string
  syn: Record<string, Significato>
  /** Lemma italiano → significati (dal più comune). */
  it: Record<string, string[]>
  /** Parole grammaticali scritte a mano nelle lingue vere. */
  grammaticali: (Record<'it' | 'he' | 'fi' | 'is' | 'fr' | 'eg' | 'en', string> & Partial<Record<'ru' | 'uk' | 'pl', string>>)[]
  /** Vocabolario di base: [forme italiane, significato, radici riviste a mano]. */
  base: [string, string, { he?: Radice; eg?: Radice }?][]
}

/** Il nome italiano dei campi di WordNet. */
export const CAMPI_WN: Record<string, string> = {
  'noun.body': 'corpo',
  'noun.animal': 'animali',
  'noun.plant': 'piante',
  'noun.food': 'cibo',
  'noun.artifact': 'oggetti',
  'noun.object': 'natura',
  'noun.substance': 'materiali',
  'noun.location': 'luoghi',
  'noun.phenomenon': 'natura',
  'noun.shape': 'forme',
  'noun.event': 'eventi',
  'noun.process': 'processi',
  'noun.person': 'persone',
  'noun.feeling': 'emozioni',
  'noun.cognition': 'mente',
  'noun.communication': 'parola',
  'noun.attribute': 'qualità',
  'noun.state': 'stati',
  'noun.time': 'tempo',
  'noun.quantity': 'quantità',
  'noun.relation': 'relazioni',
  'noun.group': 'gruppi',
  'noun.motive': 'scopi',
  'noun.possession': 'possesso',
  'noun.act': 'azioni',
  'noun.Tops': 'concetti',
  'verb.body': 'azioni del corpo',
  'verb.contact': 'azioni fisiche',
  'verb.motion': 'movimento',
  'verb.consumption': 'mangiare e bere',
  'verb.creation': 'creare',
  'verb.weather': 'natura',
  'verb.change': 'cambiamento',
  'verb.competition': 'lotta',
  'verb.perception': 'percezione',
  'verb.emotion': 'emozioni',
  'verb.cognition': 'mente',
  'verb.communication': 'parola',
  'verb.social': 'società',
  'verb.possession': 'possesso',
  'verb.stative': 'stati',
  'adj.all': 'qualità',
  'adj.pert': 'qualità',
  'adj.ppl': 'qualità',
  'adv.all': 'parole grammaticali',
  grammatica: 'parole grammaticali'
}

/** Nomi da mostrare nei menu: dove CAMPI_WN ha nomi uguali si distinguono, e si dice il tipo di parola. */
const NOMI_DISTINTI: Record<string, string> = {
  'noun.object': 'natura: cose',
  'noun.phenomenon': 'natura: fenomeni',
  'verb.weather': 'natura: tempo atmosferico',
  'adj.all': 'qualità',
  'adj.pert': 'qualità legate a qualcosa (solare, marino)',
  'adj.ppl': 'qualità da verbi (rotto, amato)',
  'adv.all': 'modi (avverbi)'
}
const TIPI_WN: Record<string, string> = { noun: 'cose', verb: 'azioni', adj: 'aggettivi', adv: 'avverbi' }

/** Esempi di parole per ogni gruppo di significato (per il suggerimento nei menu). */
export const ESEMPI_CAMPI: Record<string, string> = {
  'noun.body': 'mano, cuore, occhio, sangue',
  'noun.animal': 'lupo, cavallo, aquila, serpente',
  'noun.plant': 'albero, quercia, rosa, erba',
  'noun.food': 'pane, vino, carne, miele',
  'noun.artifact': 'spada, casa, nave, anello',
  'noun.object': 'pietra, monte, fiume, stella',
  'noun.substance': 'ferro, oro, acqua, legno',
  'noun.location': 'città, regno, valle, confine',
  'noun.phenomenon': 'fuoco, luce, vento, tempesta',
  'noun.shape': 'cerchio, punta, linea, croce',
  'noun.event': 'battaglia, festa, incontro, caduta',
  'noun.process': 'crescita, nascita, sonno, respiro',
  'noun.person': 're, madre, guerriero, amico',
  'noun.feeling': 'paura, gioia, rabbia, amore',
  'noun.cognition': 'idea, memoria, sapere, sogno',
  'noun.communication': 'parola, nome, canto, lettera',
  'noun.attribute': 'forza, bellezza, altezza, colore',
  'noun.state': 'pace, guerra, salute, sonno',
  'noun.time': 'giorno, notte, anno, inverno',
  'noun.quantity': 'metà, misura, peso, migliaio',
  'noun.relation': 'parte, legame, opposto, ordine',
  'noun.group': 'popolo, esercito, famiglia, clan',
  'noun.motive': 'motivo, scopo, ragione, dovere',
  'noun.possession': 'tesoro, moneta, dono, eredità',
  'noun.act': 'viaggio, lavoro, caccia, giuramento',
  'noun.Tops': 'cosa, essere, oggetto, vita',
  'verb.body': 'dormire, respirare, piangere, sanguinare',
  'verb.contact': 'colpire, prendere, tagliare, toccare',
  'verb.motion': 'correre, camminare, volare, cadere',
  'verb.consumption': 'mangiare, bere, nutrire, divorare',
  'verb.creation': 'costruire, forgiare, scrivere, dipingere',
  'verb.weather': 'piovere, nevicare, tuonare, soffiare',
  'verb.change': 'diventare, crescere, rompere, finire',
  'verb.competition': 'combattere, vincere, difendere, sfidare',
  'verb.perception': 'vedere, sentire, ascoltare, annusare',
  'verb.emotion': 'amare, temere, odiare, sperare',
  'verb.cognition': 'pensare, sapere, ricordare, capire',
  'verb.communication': 'dire, chiamare, cantare, giurare',
  'verb.social': 'regnare, servire, sposare, governare',
  'verb.possession': 'avere, dare, comprare, perdere',
  'verb.stative': 'essere, restare, esistere, bastare',
  'adj.all': 'grande, forte, rosso, antico',
  'adj.pert': 'solare, marino, reale, nordico',
  'adj.ppl': 'rotto, amato, perduto, nascosto',
  'adv.all': 'presto, sempre, qui, insieme',
  grammatica: 'e, di, non, che, il'
}

/** Il suggerimento di un gruppo: «Comprende correre, camminare, volare, cadere…». */
export const suggerimentoCampo = (id: string): string | undefined => (ESEMPI_CAMPI[id] ? `Comprende ${ESEMPI_CAMPI[id]}…` : undefined)

/** Il nome di un gruppo di significato, per i menu: «persone (cose)», «movimento (azioni)». */
export function etichettaCampo(id: string): string {
  const nome = NOMI_DISTINTI[id] ?? CAMPI_WN[id] ?? id
  const tipo = TIPI_WN[id.split('.')[0]]
  return tipo && !nome.includes('(') ? `${nome} (${tipo})` : nome
}

const radice = (r: Radice | null | undefined): Fonte | null => (r ? { parola: r[0], glossa: r[2] || undefined } : null)
const testo = (f: Fonte | null | undefined): string => (!f ? '' : typeof f === 'string' ? f : f.parola)

export interface Senso {
  lex: string
  en: string
  fonti: Fonti
}

export function sensoDa(voc: Vocabolario, sid: string, lemmaIt: string): Senso | null {
  const x = voc.syn[sid]
  if (!x) return null
  return {
    lex: x[0],
    en: x[1],
    fonti: { he: radice(x[2]), eg: radice(x[3]), fi: x[4], is: x[5], fr: x[6], ru: x[7], uk: x[8], pl: x[9], it: lemmaIt, en: x[1] }
  }
}

/** Le parole di partenza da salvare nella voce (solo il testo). */
export function fontiTesto(f: Fonti): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(f)) if (testo(v)) out[k] = testo(v)
  return out
}

/** Le parole già prese (minuscole): non si possono riusare. */
export function paroleUsate(voci: Voce[], extra: string[] = []): Set<string> {
  return new Set([...voci.map((v) => v.parola.toLowerCase()).filter(Boolean), ...extra.map((x) => x.toLowerCase())])
}

const NUMERI = /^(uno|due|tre|quattro|cinque|sei|sette|otto|nove|dieci|cento|mille)$/

function senzoGrammaticale(g: Vocabolario['grammaticali'][number]): { senso: Senso; corto: boolean } {
  const primo = g.it.split('|')[0]
  const lex = g.it === 'ciao|salve' || g.it === 'grazie' ? 'noun.communication' : NUMERI.test(g.it) ? 'noun.quantity' : 'grammatica'
  return {
    senso: {
      lex,
      en: primo,
      fonti: { he: { parola: g.he }, fi: g.fi, is: g.is, fr: g.fr, eg: { parola: g.eg }, ru: g.ru, uk: g.uk, pl: g.pl, it: primo, en: g.en }
    },
    corto: lex !== 'noun.communication'
  }
}

/** Una parola grammaticale (io, con, non…) o un numero base, se `parola` è una delle sue forme. */
export function grammaticale(voc: Vocabolario, parola: string): { forme: string; senso: Senso; corto: boolean } | null {
  const w = normIt(parola)
  const g = voc.grammaticali.find((x) => x.it.split('|').includes(w))
  return g ? { forme: g.it, ...senzoGrammaticale(g) } : null
}

/**
 * Genera la voce per una parola italiana (anche coniugata o al plurale). null se non si trova il significato.
 * `usate`: parole già prese. Le alternative vengono anche dagli altri significati della parola.
 */
export function generaVoce(voc: Vocabolario, motore: Motore, parola: string, usate: Set<string>): { lemma: string; voce: Voce } | null {
  const w = normIt(parola).replace(/['’]$/, '')
  const gr = grammaticale(voc, w)
  if (gr) {
    const r = motore.genera(gr.senso.fonti, gr.senso.lex, usate, gr.senso.en, gr.corto)
    if (!r) return null
    return {
      lemma: gr.forme.split('|')[0],
      voce: {
        it: gr.forme,
        parola: r.parola,
        origine: r.origine,
        campo: 'generata · ' + (CAMPI_WN[gr.senso.lex] ?? 'varie'),
        alt: r.alt,
        fonti: fontiTesto(gr.senso.fonti),
        lex: gr.senso.lex
      }
    }
  }
  const trovati = lemmi(w, (l) => !!voc.it[l])
  if (!trovati.length) return null
  const [lemma, pos] = trovati[0]
  const sensi = voc.it[lemma].slice()
  if (pos) sensi.sort((a, b) => (b.endsWith('-' + pos) ? 1 : 0) - (a.endsWith('-' + pos) ? 1 : 0))
  let r: ReturnType<Motore['genera']> = null
  let s0: Senso | null = null
  const corto = numeroItaliano(w) !== null
  for (const sid of sensi) {
    s0 = sensoDa(voc, sid, lemma)
    if (!s0) continue
    r = motore.genera(s0.fonti, s0.lex, usate, s0.en, corto)
    if (r) break
  }
  if (!r || !s0) return null
  // altre fusioni anche dagli altri significati della parola
  for (const sid of sensi) {
    const s = sensoDa(voc, sid, lemma)
    if (!s || s.en === s0.en || r.alt.length >= 6) continue
    const prese = new Set([...usate, r.parola, ...r.alt.map((a) => a.parola)])
    const r2 = motore.genera(s.fonti, s.lex, prese, s.en)
    if (r2) r.alt.push({ parola: r2.parola, origine: `${r2.origine} (altro significato: «${s.en}»)` })
  }
  return {
    lemma,
    voce: {
      it: lemma,
      parola: r.parola,
      origine: r.origine,
      campo: 'generata · ' + (CAMPI_WN[s0.lex] ?? 'varie'),
      alt: r.alt,
      fonti: fontiTesto(s0.fonti),
      lex: s0.lex
    }
  }
}

/**
 * Aggiunge al dizionario le parole che mancano (forme scritte nel testo).
 * Se il lemma c'è già, aggiunge solo la forma. Restituisce le voci nuove e cosa è successo.
 */
export function generaMancanti(
  voc: Vocabolario,
  motore: Motore,
  voci: Voce[],
  parole: string[],
  riconosciuta: (forma: string) => boolean,
  extraUsate: string[] = []
): { voci: Voce[]; fatte: string[]; fallite: string[] } {
  const out = voci.map((v) => ({ ...v }))
  const usate = paroleUsate(out, extraUsate)
  const fatte: string[] = []
  const fallite: string[] = []
  for (const p of parole) {
    const r = generaVoce(voc, motore, p, usate)
    if (!r) {
      fallite.push(p)
      continue
    }
    const forma = normIt(p)
    const esistente = out.find((v) => v.it.split('|').map(normIt).includes(r.lemma))
    if (esistente) {
      // il lemma c'è già: aggiungo solo questa forma, se il traduttore non la riconosce da solo
      if (!riconosciuta(forma) && !esistente.it.split('|').map(normIt).includes(forma)) esistente.it += '|' + forma
      fatte.push(`${p} → ${esistente.parola}`)
      continue
    }
    // es. sconfisse: forma irregolare che il traduttore non deriva da solo
    if (forma !== r.lemma && !r.voce.it.split('|').includes(forma)) r.voce.it += '|' + forma
    out.push(r.voce)
    usate.add(r.voce.parola)
    fatte.push(`${p} → ${r.voce.parola}`)
  }
  return { voci: out, fatte, fallite }
}

/**
 * Il vocabolario di base (parole grammaticali, numeri e circa mille parole comuni), senza toccare le voci che ci sono già.
 */
export function vocabolarioDiBase(voc: Vocabolario, motore: Motore, voci: Voce[], extraUsate: string[] = []): Voce[] {
  const usate = paroleUsate(voci, extraUsate)
  const giaFatte = new Set(voci.flatMap((v) => v.it.split('|').map(normIt)))
  const nuove: Voce[] = []
  const aggiungi = (it: string, senso: Senso, corto: boolean): void => {
    const forme = it.split('|').map((s) => s.trim())
    if (forme.some((f) => giaFatte.has(normIt(f)))) return
    const r = motore.genera(senso.fonti, senso.lex, usate, senso.en, corto)
    if (!r) return
    usate.add(r.parola)
    forme.forEach((f) => giaFatte.add(normIt(f)))
    nuove.push({
      it: forme.join('|'),
      parola: r.parola,
      origine: r.origine,
      campo: CAMPI_WN[senso.lex] ?? 'varie',
      alt: r.alt,
      fonti: fontiTesto(senso.fonti),
      lex: senso.lex
    })
  }
  // prima le parole grammaticali, così prendono le forme più corte
  for (const g of voc.grammaticali) {
    const { senso, corto } = senzoGrammaticale(g)
    aggiungi(g.it, senso, corto)
  }
  for (const [it, sid, rivista] of voc.base) {
    const s = sensoDa(voc, sid, it.split('|')[0])
    if (!s) continue
    if (rivista?.he) s.fonti.he = radice(rivista.he)
    if (rivista?.eg) s.fonti.eg = radice(rivista.eg)
    aggiungi(it, s, false)
  }
  return nuove
}

/** Le parole di partenza per la Forgia: dal dizionario o dal vocabolario. */
export function fontiPerForgia(
  voc: Vocabolario | null,
  parola: string
): { lemma: string; lex: string; fonti: Record<string, string> } | null {
  if (!voc) return null
  const gr = grammaticale(voc, parola)
  if (gr) return { lemma: gr.forme, lex: gr.senso.lex, fonti: fontiTesto(gr.senso.fonti) }
  const w = normIt(parola)
  const t = lemmi(w, (l) => !!voc.it[l])
  if (!t.length) return null
  const s = sensoDa(voc, voc.it[t[0][0]][0], t[0][0])
  return s ? { lemma: t[0][0], lex: s.lex, fonti: fontiTesto(s.fonti) } : null
}
