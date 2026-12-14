// Proposta per una lingua nuova col sistema automatico, senza IA: scelte a caso ma ripetibili (lo stesso seme dà la
// stessa proposta), fatte per essere diverse dalle lingue già nel Mondo. Una lingua figlia parte invece dalla madre:
// prende le sue parole (con i cambi di suono) e una copia della sua grammatica, un po' cambiata.
// Tutto quello che si sceglie qui resta modificabile a mano in «Come funziona».
import { fusionePredefinita, MODI_DERIVATA, type Derivata, type Fusione, type GruppoCampi, type Nascita } from './fusione'
import type { Grammatica, Lingua, ParolaSpeciale } from './lingua'
import { SORGENTI, SORGENTI_INIZIALI, type Sorgente } from './sorgenti'
import { trascrivi, type Passo } from './trascrivi'
import type { Coniugazione } from './coniugazioni'

export interface RigaProposta {
  voce: string
  testo: string
}

export interface Proposta {
  lingua: Lingua
  /** Cosa è stato scelto e perché, da mostrare all'utente. */
  spiegazione: RigaProposta[]
  /** Le lingue vere usate per le parole (codici). */
  partenza: string[]
}

/** Un'altra lingua del Mondo, per non rifarla uguale. */
export interface AltraLingua {
  id?: string
  nome: string
  lingua: Lingua
}

export interface Madre {
  id: string
  nome: string
  lingua: Lingua
}

export interface OpzioniProposta {
  seme: number
  altre: AltraLingua[]
  /** Lingue di partenza scelte a mano (codici delle lingue vere); vuoto = le sceglie la proposta. */
  partenza?: string[]
  /** Lingua figlia: la madre. */
  madre?: Madre
  modoFiglia?: Derivata['modo']
  /** Lingua figlia: altre parole della madre (oltre al dizionario) su cui provare i cambi di suono. */
  paroleMadre?: string[]
}

// ---------- numeri a caso ripetibili ----------

type Rnd = () => number

function casuale(s: number): Rnd {
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const scegli = <T>(rnd: Rnd, xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)]
function mescola<T>(rnd: Rnd, xs: readonly T[]): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const s = (da: string, a = ''): Passo => ({ tipo: 'sostituisci', da, a })
const nomeDi = (c: string): string => (SORGENTI.find((x) => x.codice === c)?.nome ?? c).toLowerCase()
const elenco = (xs: string[]): string => (xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' e ' + xs[xs.length - 1])

// ---------- suoni ----------

/** Un modo di suonare: vocali, lunghezza delle parole e qualche regola in più sulla trascrizione delle lingue vere. */
export interface Profilo {
  id: string
  nome: string
  spiega: string
  vocali: string
  /** Consonanti preferite, per articoli, prefissi e fini dei verbi. */
  consonanti: string
  gruppi: string[]
  separatore: string
  appoggio: string
  finaleMorbido: boolean
  lunghezza: { ideale: number; max: number }
  corta: { ideale: number; max: number }
  passi: Passo[]
}

const GRUPPI_BASE = fusionePredefinita().gruppi

export const PROFILI: Profilo[] = [
  {
    id: 'morbida',
    nome: 'Morbida e cantata',
    spiega: 'parole lunghe che finiscono in vocale; t, k e p tra vocali si ammorbidiscono (d, g, v)',
    vocali: 'aeiou',
    consonanti: 'lmnrvsd',
    gruppi: GRUPPI_BASE,
    separatore: '',
    appoggio: 'a',
    finaleMorbido: true,
    lunghezza: { ideale: 7, max: 10 },
    corta: { ideale: 3.5, max: 7 },
    passi: [
      s('(?<=[aeiou])t(?=[aeiou])', 'd'),
      s('(?<=[aeiou])k(?=[aeiou])', 'g'),
      s('(?<=[aeiou])p(?=[aeiou])', 'v'),
      s('(?<=[^aeiou])$', 'a')
    ]
  },
  {
    id: 'aspra',
    nome: 'Aspra e di gola',
    spiega: "parole brevi e dure, con kh e il colpo di gola ('); f diventa kh, v diventa b, la vocale finale cade",
    vocali: 'aeiou',
    consonanti: 'kgtdrqz',
    gruppi: [...GRUPPI_BASE, 'q'],
    separatore: "'",
    appoggio: 'e',
    finaleMorbido: false,
    lunghezza: { ideale: 5, max: 8 },
    corta: { ideale: 3, max: 6 },
    passi: [s('f', 'kh'), s('v', 'b'), s('(?<=^.{3,})[aeiou]$')]
  },
  {
    id: 'secca',
    nome: 'Breve e secca',
    spiega: 'parole cortissime, senza dittonghi (due vocali vicine diventano una)',
    vocali: 'aeiou',
    consonanti: 'tkpnsm',
    gruppi: GRUPPI_BASE.filter((g) => !/^[aeiou]+$/.test(g)),
    separatore: '',
    appoggio: 'i',
    finaleMorbido: false,
    lunghezza: { ideale: 4, max: 6 },
    corta: { ideale: 2.5, max: 4 },
    passi: [s('([aeiou])[aeiou]+', '$1')]
  },
  {
    id: 'antica',
    nome: 'Ampia e antica',
    spiega: 'suoni cupi: o diventa u, i davanti a vocale diventa y, il colpo di gola separa le vocali',
    vocali: 'aeiouy',
    consonanti: 'mnrlbdh',
    gruppi: GRUPPI_BASE,
    separatore: "'",
    appoggio: 'u',
    finaleMorbido: true,
    lunghezza: { ideale: 6, max: 9 },
    corta: { ideale: 3.5, max: 7 },
    passi: [s('o', 'u'), s('i(?=[aeou])', 'y')]
  },
  {
    id: 'sibilante',
    nome: 'Sibilante',
    spiega: 'molte s e z: t davanti a e/i diventa ts, k davanti a e/i diventa sh, d davanti a e/i diventa z',
    vocali: 'aeiou',
    consonanti: 'szvnlt',
    gruppi: [...GRUPPI_BASE, 'ts', 'zh'],
    separatore: '',
    appoggio: 'i',
    finaleMorbido: false,
    lunghezza: { ideale: 6, max: 9 },
    corta: { ideale: 3.5, max: 6 },
    passi: [s('t(?=[ei])', 'ts'), s('k(?=[ei])', 'sh'), s('d(?=[ei])', 'z')]
  },
  {
    id: 'liquida',
    nome: 'Liquida e scorrevole',
    spiega: 'molte l e v: d tra vocali diventa l, b diventa v, p diventa f',
    vocali: 'aeiou',
    consonanti: 'lvrnmf',
    gruppi: GRUPPI_BASE,
    separatore: '',
    appoggio: 'e',
    finaleMorbido: true,
    lunghezza: { ideale: 6, max: 9 },
    corta: { ideale: 3.5, max: 7 },
    passi: [s('(?<=[aeiou])d(?=[aeiou])', 'l'), s('b', 'v'), s('p', 'f')]
  }
]

/** Quanto le impostazioni dei suoni di una lingua somigliano a un profilo (più alto = più simile). */
function somiglianzaSuoni(p: Profilo, f: Fusione): number {
  let n = 0
  if (f.vocali === p.vocali) n += 1
  if (f.separatore === p.separatore) n += 1
  if (f.appoggio === p.appoggio) n += 1
  if (f.finaleMorbido === p.finaleMorbido) n += 0.5
  if (Math.abs(f.lunghezza.ideale - p.lunghezza.ideale) < 1) n += 1.5
  return n
}

// ---------- lingue di partenza ----------

/** Le lingue vere che la proposta sceglie da sola (italiano e inglese si riconoscerebbero subito: solo a mano). */
export const PARTENZA_AUTO = SORGENTI.map((x) => x.codice).filter((c) => c !== 'it' && c !== 'en')

/** Quante volte ogni lingua vera è usata nelle altre lingue del Mondo. */
function usoLingue(altre: AltraLingua[]): Map<string, number> {
  const uso = new Map<string, number>()
  for (const a of altre) {
    const codici = new Set((a.lingua.fusione?.gruppiCampi ?? []).flatMap((g) => [...g.radice, ...g.mescola, ...(g.mezzo ?? [])]))
    for (const c of codici) uso.set(c, (uso.get(c) ?? 0) + 1)
  }
  return uso
}

/** Divide le lingue in inizio (radice) e fine (mescola), più una di mezzo facoltativa. */
function ruoli(rnd: Rnd, scelte: string[], resto: string[]): { radice: string[]; mescola: string[]; mezzo: string[] } {
  const xs = mescola(rnd, scelte)
  if (xs.length === 1) return { radice: xs, mescola: xs, mezzo: [] }
  const nR = xs.length === 2 ? 1 : Math.ceil(xs.length / 2)
  const mezzo = resto.length && rnd() < 0.3 ? [resto[0]] : []
  return { radice: xs.slice(0, nR), mescola: xs.slice(nR), mezzo }
}

function pesi(rnd: Rnd, codici: string[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const c of codici) out[c] = 20 + Math.round(rnd() * 8) * 10
  return out
}

// ---------- grammatica ----------

const sillaba = (rnd: Rnd, p: Profilo): string => scegli(rnd, [...p.consonanti]) + scegli(rnd, [...p.vocali.replace('y', '')])

function grammaticaProposta(rnd: Rnd, p: Profilo): { g: Grammatica; righe: string[] } {
  const g: Grammatica = { togliArticoli: false, speciali: [], elisione: false, numeriComposti: true }
  const righe: string[] = []
  const r = rnd()
  if (r < 0.35) {
    g.togliArticoli = true
    righe.push('niente articoli (il, la, un… spariscono)')
  } else {
    const pezzo = sillaba(rnd, p)
    const posizione = scegli(rnd, ['separato', 'prima', 'dopo'] as const)
    const art: ParolaSpeciale = {
      tipo: 'articolo',
      pezzo,
      parole: ['il', 'lo', 'la', 'i', 'gli', 'le', "l'"],
      posizione,
      cambi: [],
      portata: 1
    }
    g.speciali.push(art)
    righe.push(
      `l'articolo è «${pezzo}»` +
        (posizione === 'separato'
          ? ', una parola a sé'
          : posizione === 'prima'
            ? ', attaccato davanti al nome'
            : ', attaccato in fondo al nome')
    )
  }
  if (rnd() < 0.5) {
    const pezzo = sillaba(rnd, p)
    g.speciali.push({ tipo: 'prefisso', pezzo, parole: ['di', 'del', 'della', 'dei', 'degli', 'delle'] })
    g.elisione = rnd() < 0.5
    righe.push(`«di» si attacca alla parola dopo come prefisso «${pezzo}-»` + (g.elisione ? ' (davanti a vocale si accorcia)' : ''))
  }
  if (rnd() < 0.7) {
    const v = mescola(rnd, [...p.vocali.replace('y', '')])
    const c = mescola(rnd, [...p.consonanti])
    const fini = [v[0], v[1] + c[0], v[2], v[0] + c[1], v[1] + c[2], v[2] + c[3]]
    const conj: Coniugazione[] = [{ tempo: 'presente', persone: fini.map((fine) => ({ fine })) }]
    let passato = ''
    if (rnd() < 0.6) {
      passato = sillaba(rnd, p)
      conj.push({ tempo: 'remoto', persone: fini.map((fine) => ({ inizio: passato, fine })) })
      conj.push({ tempo: 'imperfetto', persone: fini.map((fine) => ({ inizio: passato, fine })) })
    }
    g.coniugazioni = conj
    righe.push(
      `i verbi al presente finiscono in ${fini.map((f) => '-' + f).join(', ')} (io… loro)` +
        (passato ? `; al passato prendono davanti «${passato}»` : '')
    )
  }
  return { g, righe }
}

// ---------- lingua nuova ----------

function nascitaProposta(rnd: Rnd): { n: Nascita; taglio: 'centro' | 'fine'; righe: string[] } {
  const n: Nascita = {
    sillabeRadice: scegli(rnd, [0, 0, 1, 2]),
    sillabeMezzo: 1,
    sillabeMescola: scegli(rnd, [0, 0, 1, 2]),
    inversione: scegli(rnd, ['mai', 'seSimile', 'anche'] as const),
    somiglianza: 75
  }
  const taglio = scegli(rnd, ['centro', 'fine'] as const)
  const sil = (x: number): string => (x ? `${x} sillab${x === 1 ? 'a' : 'e'}` : 'quanto basta')
  const righe = [
    `dall'inizio della parola ${sil(n.sillabeRadice)}, dalla fine ${sil(n.sillabeMescola)}`,
    n.inversione === 'mai'
      ? 'inizio e fine mai scambiati'
      : n.inversione === 'seSimile'
        ? 'inizio e fine si scambiano se la parola somiglia troppo a quella vera'
        : 'inizio e fine scambiati fra le alternative',
    taglio === 'centro' ? 'le parole troppo lunghe si accorciano al centro' : 'le parole troppo lunghe si accorciano in fondo'
  ]
  return { n, taglio, righe }
}

export function proponiLingua(o: OpzioniProposta): Proposta {
  if (o.madre) return proponiFiglia(o, o.madre)
  const rnd = casuale(o.seme)
  const uso = usoLingue(o.altre)
  const spiegazione: RigaProposta[] = []

  // lingue di partenza: quelle scelte a mano, o fra le meno usate nel Mondo
  const aMano = (o.partenza ?? []).filter((c) => SORGENTI.some((x) => x.codice === c))
  const ordinate = mescola(rnd, PARTENZA_AUTO).sort((a, b) => (uso.get(a) ?? 0) - (uso.get(b) ?? 0))
  // un po' di varietà: fra le meno usate si pesca, non si prende sempre la stessa
  const libere = ordinate.filter((c) => (uso.get(c) ?? 0) === (uso.get(ordinate[0]) ?? 0))
  const pool = [...mescola(rnd, libere), ...ordinate.filter((c) => !libere.includes(c))]
  const scelte = aMano.length ? aMano : pool.slice(0, rnd() < 0.5 ? 3 : 4)
  const resto = pool.filter((c) => !scelte.includes(c))
  const { radice, mescola: fine, mezzo } = ruoli(rnd, scelte, aMano.length ? [] : resto)
  const usate = [...radice, ...fine, ...mezzo]

  // suoni: il profilo meno simile alle altre lingue (a parità, a caso)
  const punti = PROFILI.map((p) => ({
    p,
    n: o.altre.reduce((t, a) => t + (a.lingua.fusione ? somiglianzaSuoni(p, a.lingua.fusione) : 0), 0) + rnd()
  }))
  const profilo = punti.sort((a, b) => a.n - b.n)[0].p

  const base = fusionePredefinita()
  const { n: nascita, taglio, righe: righeNascita } = nascitaProposta(rnd)
  const gruppiCampi: GruppoCampi[] = base.gruppiCampi.map((g) => {
    const r = mescola(rnd, radice)
    const m = mescola(rnd, fine)
    return {
      nome: g.nome,
      campi: g.campi,
      radice: r,
      mescola: m,
      ...(mezzo.length ? { mezzo } : {}),
      ...(r.length > 1 || m.length > 1
        ? { pesi: { ...(r.length > 1 ? { radice: pesi(rnd, r) } : {}), ...(m.length > 1 ? { mescola: pesi(rnd, m) } : {}) } }
        : {})
    }
  })
  const vocaliSemplici = [...profilo.vocali.replace('y', '')]
  const fusione: Fusione = {
    ...base,
    vocali: profilo.vocali,
    gruppi: profilo.gruppi,
    separatore: profilo.separatore,
    appoggio: profilo.appoggio,
    finaleMorbido: profilo.finaleMorbido,
    lunghezza: profilo.lunghezza,
    corta: profilo.corta,
    suffissi: [...vocaliSemplici.slice(0, 3), profilo.appoggio + profilo.consonanti[0], profilo.appoggio + profilo.consonanti[1]],
    gruppiCampi,
    nascita,
    taglio
  }
  const sorgenti: Sorgente[] = [
    ...SORGENTI_INIZIALI,
    ...SORGENTI.filter((x) => usate.includes(x.codice) && !SORGENTI_INIZIALI.includes(x))
  ].map((x) => {
    const c = structuredClone(x)
    if (usate.includes(c.codice)) c.passi = [...c.passi, ...structuredClone(profilo.passi)]
    return c
  })

  const { g: grammatica, righe: righeGram } = grammaticaProposta(rnd, profilo)

  spiegazione.push({
    voce: 'Lingue di partenza',
    testo:
      `inizio delle parole da ${elenco(radice.map(nomeDi))}, fine da ${elenco(fine.map(nomeDi))}` +
      (mezzo.length ? `, una sillaba in mezzo dal ${nomeDi(mezzo[0])}` : '') +
      (aMano.length ? ' (scelte da te)' : o.altre.length ? ' (scelte fra quelle meno usate nel Mondo)' : '') +
      '. Il peso di ogni lingua cambia da un gruppo di significato all’altro.'
  })
  spiegazione.push({
    voce: 'Suoni',
    testo: `${profilo.nome}: ${profilo.spiega}. Vocali ${[...profilo.vocali].join(' ')}, parole di circa ${profilo.lunghezza.ideale} lettere (al massimo ${profilo.lunghezza.max}).`
  })
  spiegazione.push({ voce: 'Come nascono le parole', testo: righeNascita.join('; ') + '.' })
  spiegazione.push({ voce: 'Grammatica', testo: righeGram.length ? righeGram.join('; ') + '.' : 'come l’italiano.' })
  spiegazione.push(...confronto(o.altre, usate, profilo))

  return { lingua: { versione: 1, modo: 'automatica', grammatica, fusione, sorgenti, voci: [] }, spiegazione, partenza: usate }
}

/** Una riga che dice in cosa la proposta è diversa dalle altre lingue del Mondo. */
function confronto(altre: AltraLingua[], usate: string[], profilo: Profilo): RigaProposta[] {
  if (!altre.length) return []
  const parti = altre.map((a) => {
    const loro = new Set((a.lingua.fusione?.gruppiCampi ?? []).flatMap((g) => [...g.radice, ...g.mescola, ...(g.mezzo ?? [])]))
    const comuni = usate.filter((c) => loro.has(c)).map(nomeDi)
    const suoni = a.lingua.fusione && somiglianzaSuoni(profilo, a.lingua.fusione) >= 3.5 ? ', suoni simili' : ''
    return `${a.nome}: ${comuni.length ? 'in comune ' + elenco(comuni) : 'nessuna lingua di partenza in comune'}${suoni}`
  })
  return [{ voce: 'Rispetto alle altre', testo: parti.join(' · ') + '.' }]
}

// ---------- lingua figlia ----------

/** Un cambio di suono fra madre e figlia. */
export interface CambioSuono {
  id: string
  nome: string
  passi: Passo[]
}

export const CAMBI_SUONO: CambioSuono[] = [
  { id: 'k-ch', nome: 'k davanti a e/i diventa ch', passi: [s('k(?=[ei])', 'ch')] },
  { id: 'g-j', nome: 'g davanti a e/i diventa j', passi: [s('g(?=[ei])', 'j')] },
  { id: 'p-v', nome: 'p tra vocali diventa v', passi: [s('(?<=[aeiou])p(?=[aeiou])', 'v')] },
  { id: 't-d', nome: 't tra vocali diventa d', passi: [s('(?<=[aeiou])t(?=[aeiou])', 'd')] },
  { id: 'k-g', nome: 'k tra vocali diventa g', passi: [s('(?<=[aeiou])k(?=[aeiou])', 'g')] },
  { id: 'fine-cade', nome: 'la vocale finale cade (nelle parole lunghe)', passi: [s('(?<=^.{4,})[aeiou]$')] },
  { id: 'o-u', nome: '-o finale diventa -u', passi: [s('o$', 'u')] },
  { id: 'a-e', nome: '-a finale diventa -e', passi: [s('a$', 'e')] },
  { id: 'dittonghi', nome: 'au diventa o, ai diventa e', passi: [s('au', 'o'), s('ai', 'e')] },
  { id: 'sh-s', nome: 'sh diventa s', passi: [s('sh', 's')] },
  { id: 'kh-h', nome: 'kh diventa h', passi: [s('kh', 'h')] },
  { id: 'th-s', nome: 'th diventa s', passi: [s('th', 's')] },
  { id: 'es', nome: 's + consonante a inizio parola prende una e davanti (st- → est-)', passi: [s('^s(?=[^aeiou])', 'es')] },
  { id: 'l-u', nome: 'l davanti a consonante diventa u', passi: [s("l(?=[^aeiou'])", 'u')] },
  { id: 'u-o', nome: 'u diventa o', passi: [s('u', 'o')] },
  { id: 'e-i', nome: 'e diventa i', passi: [s('e', 'i')] },
  { id: 'h-cade', nome: 'h a inizio parola cade', passi: [s('^h')] },
  { id: 'f-h', nome: 'f a inizio parola diventa h', passi: [s('^f', 'h')] },
  { id: 'r-cade', nome: 'r finale cade', passi: [s('(?<=^.{3,})r$')] },
  { id: 'glottide', nome: "il colpo di gola (') sparisce", passi: [s("'")] },
  { id: 'a-o', nome: 'a diventa o', passi: [s('a', 'o')] },
  { id: 'i-e', nome: 'i diventa e', passi: [s('i', 'e')] },
  { id: 'o-a', nome: 'o diventa a', passi: [s('o', 'a')] },
  { id: 'e-ie', nome: 'la prima e diventa ie', passi: [s('^([^aeiou]*)e', '$1ie')] },
  { id: 'o-uo', nome: 'la prima o diventa uo', passi: [s('^([^aeiou]*)o', '$1uo')] },
  { id: 'fine-a', nome: 'dopo una consonante finale si aggiunge -a', passi: [s("(?<=[^aeiou'])$", 'a')] },
  {
    id: 'fine-en',
    nome: 'alla fine delle parole si aggiunge -en (dopo vocale -n)',
    passi: [s("(?<=[^aeiou'])$", 'en'), s('(?<=[aeiou])$', 'n')]
  },
  { id: 'n-nh', nome: 'n davanti a vocale diventa ny', passi: [s('n(?=[aeiou])', 'ny')] },
  { id: 'r-l', nome: 'r diventa l', passi: [s('r', 'l')] },
  { id: 's-h', nome: 's a inizio parola diventa h', passi: [s('^s(?=[aeiou])', 'h')] },
  { id: 'w-v', nome: 'w diventa v', passi: [s('w', 'v')] }
]

/** Quante parole (da 0 a 1) cambiano con questi cambi di suono. */
export function quotaCambiate(parole: string[], cambi: CambioSuono[]): number {
  if (!parole.length) return 0
  const passi = cambi.flatMap((c) => c.passi)
  return parole.filter((w) => trascrivi(w, passi) !== w).length / parole.length
}

/**
 * Da 3 a 7 cambi di suono, estratti a caso: quelli che toccano più parole escono più spesso, quelli già usati dalle
 * sorelle di rado. Si scartano quelli che non toccano quasi niente e quelli che cambiano quasi tutte le parole allo
 * stesso modo (sembrerebbe solo un'aggiunta fissa). Si continua finché almeno 3 parole su 4 sono diverse dalla madre.
 * Senza parole della madre: 3 a caso.
 */
function scegliCambi(rnd: Rnd, parole: string[], diSorella: (c: CambioSuono) => boolean): CambioSuono[] {
  const tutti = mescola(rnd, CAMBI_SUONO)
  if (!parole.length) return tutti.filter((c) => !diSorella(c)).slice(0, 3)
  const effetto = new Map(tutti.map((c) => [c, quotaCambiate(parole, [c])]))
  let pool = tutti.filter((c) => effetto.get(c)! >= 0.02 && effetto.get(c)! <= 0.65)
  const peso = (c: CambioSuono): number => Math.sqrt(effetto.get(c)!) * (diSorella(c) ? 0.1 : 1)
  const quanti = rnd() < 0.5 ? 3 : 4
  const scelti: CambioSuono[] = []
  while (pool.length && scelti.length < 6 && (scelti.length < quanti || quotaCambiate(parole, scelti) < 0.75)) {
    const tot = pool.reduce((t, c) => t + peso(c), 0)
    let r = rnd() * tot
    const c = pool.find((x) => (r -= peso(x)) < 0) ?? pool[pool.length - 1]
    scelti.push(c)
    // un cambio che non aggiunge niente a quelli scelti non serve
    pool = pool.filter((x) => x !== c && quotaCambiate(parole, [...scelti, x]) > quotaCambiate(parole, scelti) - 1e-9 && x.id !== c.id)
  }
  // ancora troppe parole uguali alla madre: si aggiunge la regola che porta più parole cambiate
  while (scelti.length < 7 && quotaCambiate(parole, scelti) < 0.7) {
    const ora = quotaCambiate(parole, scelti)
    const meglio = tutti
      .filter((c) => !scelti.includes(c))
      .map((c) => ({ c, q: quotaCambiate(parole, [...scelti, c]) }))
      // fra quelle che bastano, la meno larga (una regola che cambia tutte le parole uguale è l'ultima scelta)
      .sort((x, y) => Number(y.q >= 0.7) - Number(x.q >= 0.7) || (x.q >= 0.7 ? effetto.get(x.c)! - effetto.get(y.c)! : y.q - x.q))[0]
    if (!meglio || meglio.q <= ora) break
    scelti.push(meglio.c)
  }
  return scelti
}

const chiavePasso = (p: Passo): string => (p.tipo === 'sostituisci' ? `${p.da}→${p.a}` : p.tipo)

/** Un codice breve libero per la madre fra le lingue di partenza. */
function codiceLibero(nome: string, presi: string[]): string {
  const base =
    nome
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z]/g, '')
      .slice(0, 2) || 'ma'
  let c = base
  for (let i = 2; presi.includes(c) || SORGENTI.some((x) => x.codice === c); i++) c = base + i
  return c
}

function proponiFiglia(o: OpzioniProposta, madre: Madre): Proposta {
  const rnd = casuale(o.seme)
  const modo = o.modoFiglia ?? 'suono'
  const spiegazione: RigaProposta[] = []
  // base: la madre; se è manuale (senza fusione) le regole per le parole che la madre non ha sono una proposta nuova
  const nuova = madre.lingua.fusione ? null : proponiLingua({ ...o, madre: undefined })
  const fusioneMadre = structuredClone(madre.lingua.fusione ?? nuova!.lingua.fusione!)
  const sorgentiMadre = structuredClone(madre.lingua.sorgenti ?? nuova!.lingua.sorgenti!).filter((x) => x.lingua !== madre.id)

  // cambi di suono: scelti uno alla volta finché cambiano la maggior parte delle parole della madre
  // (quelli già usati dalle sorelle solo se non resta altro)
  const sorelle = new Set(
    o.altre.flatMap((a) => (a.lingua.sorgenti ?? []).filter((x) => x.lingua === madre.id).flatMap((x) => x.passi.map(chiavePasso)))
  )
  const parole = [
    ...new Set([...madre.lingua.voci.map((v) => v.parola), ...(o.paroleMadre ?? [])].map((w) => w.toLowerCase()).filter(Boolean))
  ]
  const cambi = scegliCambi(rnd, parole, (c) => c.passi.every((p) => sorelle.has(chiavePasso(p))))
  const passiCambi = cambi.flatMap((c) => structuredClone(c.passi))

  const codice = codiceLibero(
    madre.nome,
    sorgentiMadre.map((x) => x.codice)
  )
  const soMadre: Sorgente = {
    codice,
    nome: madre.nome,
    abbr: madre.nome.slice(0, 3).toLowerCase() + '.',
    passi: [{ tipo: 'minuscole' }, ...passiCambi],
    lingua: madre.id
  }
  const fusione: Fusione = { ...fusioneMadre, derivata: { codice, modo } }
  // l'inizio viene sempre dalla madre: niente inizio e fine scambiati
  if (modo !== 'suono' && fusione.nascita) fusione.nascita = { ...fusione.nascita, inversione: 'mai' }
  if (modo !== 'suono')
    fusione.gruppiCampi = fusione.gruppiCampi.map((g) => {
      // la madre dà l'inizio; le lingue di prima restano di riserva, la fine resta alle lingue vere
      // (peso zero = si usano solo se la madre non ha la parola)
      const radice = [codice, ...g.radice.filter((c) => c !== codice)]
      return { ...g, radice, pesi: { ...g.pesi, radice: Object.fromEntries(radice.map((c) => [c, c === codice ? 100 : 0])) } }
    })

  // grammatica: copia della madre, con gli stessi cambi di suono su articoli, prefissi e fini dei verbi, e una differenza
  const grammatica = structuredClone(madre.lingua.grammatica)
  const cambia = (x: string | undefined): string | undefined => (x ? trascrivi(x, passiCambi) || x : x)
  for (const sp of grammatica.speciali) sp.pezzo = cambia(sp.pezzo) ?? ''
  for (const c of grammatica.coniugazioni ?? [])
    c.persone = c.persone.map((p) => ({ ...(p.inizio ? { inizio: cambia(p.inizio) } : {}), ...(p.fine ? { fine: cambia(p.fine) } : {}) }))
  const differenza = differenzaGrammatica(rnd, grammatica)

  const nomeModo = MODI_DERIVATA.find((m) => m.id === modo)!
  spiegazione.push({ voce: 'Deriva da', testo: `${madre.nome}: ${nomeModo.nome.toLowerCase()} (${nomeModo.spiega}).` })
  spiegazione.push({
    voce: 'Cambi di suono',
    testo: cambi.length ? elenco(cambi.map((c) => c.nome)) + '.' : `nessuno trovato: le parole di ${madre.nome} restano uguali.`
  })
  spiegazione.push({
    voce: 'Grammatica',
    testo:
      `copiata da ${madre.nome}` +
      (grammatica.speciali.length || grammatica.coniugazioni?.length
        ? ', con gli stessi cambi di suono su articoli, prefissi e fini dei verbi'
        : '') +
      (differenza ? `; in più ${differenza}` : '') +
      '.'
  })
  spiegazione.push({
    voce: 'Parole che mancano',
    testo: madre.lingua.fusione
      ? `se ${madre.nome} non ha ancora una parola, prima si crea in ${madre.nome} (e si salva nel suo dizionario), poi passa alla figlia.`
      : `${madre.nome} è manuale: le parole che non ha nascono dalle lingue vere, come in una lingua nuova.`
  })

  return {
    lingua: { versione: 1, modo: 'automatica', grammatica, fusione, sorgenti: [...sorgentiMadre, soMadre], voci: [] },
    spiegazione,
    partenza: [codice]
  }
}

/** Una piccola differenza di grammatica rispetto alla madre (descritta a parole), o '' se non c'è niente da cambiare. */
function differenzaGrammatica(rnd: Rnd, g: Grammatica): string {
  const art = g.speciali.find((x) => x.tipo === 'articolo')
  const scelte: (() => string)[] = []
  if (art) {
    scelte.push(() => {
      const prima = art.posizione ?? 'separato'
      art.posizione = scegli(
        rnd,
        (['separato', 'prima', 'dopo'] as const).filter((p) => p !== prima)
      )
      return art.posizione === 'separato'
        ? "l'articolo diventa una parola a sé"
        : art.posizione === 'prima'
          ? "l'articolo si attacca davanti al nome"
          : "l'articolo si attacca in fondo al nome"
    })
  } else
    scelte.push(() => {
      g.togliArticoli = !g.togliArticoli
      return g.togliArticoli ? 'gli articoli spariscono' : 'gli articoli restano'
    })
  if (g.speciali.some((x) => x.tipo === 'prefisso'))
    scelte.push(() => {
      g.elisione = !g.elisione
      return g.elisione ? 'i prefissi si accorciano davanti a vocale' : 'i prefissi non si accorciano più davanti a vocale'
    })
  return scegli(rnd, scelte)()
}
