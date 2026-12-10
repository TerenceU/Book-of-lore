// Sistema automatico: ogni parola nuova fonde due parole vere con lo stesso significato.
// Dalla «radice» si prende l'inizio, dalla «mescola» la fine; le lingue da usare dipendono dal gruppo di significato.
import { trascrivi } from './trascrivi'
import type { Sorgente } from './sorgenti'

/** Un gruppo di significati (es. «persone, emozioni») e le lingue da usare, in ordine di preferenza. */
export interface GruppoCampi {
  nome: string
  /** Campi WordNet che finiscono in questo gruppo (noun.person, verb.motion…; «grammatica» per le parole grammaticali). */
  campi: string[]
  radice: string[]
  mescola: string[]
}

export interface Fusione {
  /** Vocali della lingua inventata. */
  vocali: string
  /** Lettere scritte con più segni, da non spezzare (kh, sh, ou…). */
  gruppi: string[]
  /** Segno che separa due vocali diverse quando si incontrano (colpo di glottide); vuoto = nessuno. */
  separatore: string
  /** Vocale messa tra troppe consonanti. */
  appoggio: string
  /** Finale morbido alla francese: -tr → -tre, -bl → -ble. */
  finaleMorbido: boolean
  lunghezza: { ideale: number; max: number }
  /** Parole corte: grammaticali e numeri. */
  corta: { ideale: number; max: number }
  vietate: string[]
  /** Aggiunte in fondo quando tutte le fusioni sono già prese. */
  suffissi: string[]
  gruppiCampi: GruppoCampi[]
  /** Gruppo per i campi che non stanno in nessun gruppo. */
  gruppoPredefinito: string
}

/** Parola di partenza: solo la parola, o con la glossa (il significato preciso). */
export type Fonte = string | { parola: string; glossa?: string }
export type Fonti = Record<string, Fonte | null | undefined>

export interface Candidato {
  w: string
  r: string
  m: string | null
  pr: string
  pm: string | null
}

export interface Generata {
  parola: string
  origine: string
  alt: { parola: string; origine: string }[]
  radice: string
  mescola: string | null
}

const escRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const parolaDi = (f: Fonte | null | undefined): string => (!f ? '' : typeof f === 'string' ? f : f.parola)
const glossaDi = (f: Fonte | null | undefined): string => (f && typeof f !== 'string' ? f.glossa || '' : '')

/** Il motore per una lingua: tutte le funzioni dipendono dalle sue impostazioni. */
export function creaMotore(fusione: Fusione, sorgenti: Sorgente[]) {
  const V = new Set([...fusione.vocali])
  const isV = (c: string): boolean => V.has(c[0])
  const sep = fusione.separatore
  const vocale = (l: string): boolean => isV(l) && l !== sep
  const gruppi = [...fusione.gruppi].sort((a, b) => b.length - a.length)
  const vc = `[${escRe(fusione.vocali)}]`
  const nonV = `[^${escRe(fusione.vocali)}${escRe(sep)}]`

  function lettere(w: string): string[] {
    const out: string[] = []
    for (let i = 0; i < w.length;) {
      const g = gruppi.find((x) => x && w.startsWith(x, i)) ?? w[i]
      out.push(g)
      i += g.length
    }
    return out
  }

  const perCodice = new Map(sorgenti.map((x) => [x.codice, x]))
  /** La parola di una lingua aggiunta a mano (es. latino), cercata nel suo elenco col significato italiano. */
  function parolaPropria(codice: string, italiano: string): string {
    const el = perCodice.get(codice)?.parole
    if (!el || !italiano) return ''
    for (const f of italiano.toLowerCase().split('|')) if (el[f.trim()]) return el[f.trim()]
    return ''
  }
  const fonteDi = (fonti: Fonti, c: string): string => parolaDi(fonti[c]) || parolaPropria(c, parolaDi(fonti.it))
  const trascriviIn = (codice: string, parola: string): string => {
    const so = perCodice.get(codice)
    return so ? trascrivi(parola, so.passi) : parola
  }

  /** Inizio della radice: consonanti iniziali + prima vocale + una o due consonanti. */
  function inizio(w: string, extra = 0): string {
    const L = lettere(w)
    if (L.length <= 3) return w
    let i = 0
    while (i < L.length && !vocale(L[i])) i++
    while (i < L.length && vocale(L[i])) i++
    let c = 0
    while (i < L.length && !vocale(L[i]) && c < 2) {
      i++
      c++
    }
    if (c === 2 && i < L.length && vocale(L[i])) i-- // la seconda consonante apre la sillaba dopo
    if (c === 0 && i < L.length) i++
    i = Math.min(L.length, i + extra)
    return L.slice(0, i).join('')
  }

  /** Fine della mescola: ultima sillaba con la sua consonante d'attacco. */
  function fine(w: string, extra = 0): string {
    const L = lettere(w)
    if (L.length <= 2) return w
    let i = L.length - 1
    while (i > 0 && !vocale(L[i])) i--
    while (i > 0 && vocale(L[i - 1])) i--
    if (i > 0) i--
    i = Math.max(0, i - extra)
    return L.slice(i).join('')
  }

  /** Forma corta (parole grammaticali e numeri): una sillaba sola. */
  function inizioCorto(w: string): string {
    const L = lettere(w)
    let i = 0
    while (i < L.length && !vocale(L[i])) i++
    while (i < L.length && vocale(L[i])) i++
    if (i < L.length && !vocale(L[i])) i++
    return L.slice(0, Math.max(i, 2)).join('')
  }

  function fineCorta(w: string): string {
    const L = lettere(w)
    let i = L.length - 1
    while (i > 0 && !vocale(L[i])) i--
    while (i > 0 && vocale(L[i - 1])) i--
    return L.slice(i).join('')
  }

  const reSep = sep ? new RegExp(`${escRe(sep)}+`, 'g') : null
  const reSepInizio = sep ? new RegExp(`^${escRe(sep)}`) : null
  const reSepFine = sep ? new RegExp(`${escRe(sep)}$`) : null
  const reTreVocali = new RegExp(`(${vc})\\1\\1+`, 'g')
  const reTreConsonanti = new RegExp(`(${nonV})\\1\\1+`, 'g')
  const reMorbido = new RegExp(`(${nonV})([rl])$`)

  /** Unisce due pezzi evitando gruppi impronunciabili. */
  function fondi(a: string, b: string): string {
    const x = lettere(a)
    const y = lettere(b)
    if (!x.length) return b
    if (!y.length) return a
    const ultima = x[x.length - 1]
    const prima = y[0]
    if (ultima === prima) y.shift()
    else if (!vocale(ultima) && !vocale(prima)) {
      let fineCons = 0
      for (let i = x.length - 1; i >= 0 && !vocale(x[i]); i--) fineCons++
      let inizioCons = 0
      for (let i = 0; i < y.length && !vocale(y[i]); i++) inizioCons++
      if (fineCons + inizioCons > 2) x.push(fusione.appoggio)
    } else if (vocale(ultima) && vocale(prima)) {
      if (ultima.slice(-1) === prima[0]) y[0] = y[0].slice(1) || ''
      else if (sep) x.push(sep)
    }
    let w = x.join('') + y.join('')
    if (reSep && reSepInizio && reSepFine) w = w.replace(reSep, sep).replace(reSepInizio, '').replace(reSepFine, '')
    w = w.replace(reTreVocali, '$1$1').replace(reTreConsonanti, '$1$1')
    if (fusione.finaleMorbido) w = w.replace(reMorbido, `$1$2${fusione.appoggio}`)
    return w
  }

  function gruppoDi(campo: string): GruppoCampi | undefined {
    return (
      fusione.gruppiCampi.find((g) => g.campi.includes(campo)) ??
      fusione.gruppiCampi.find((g) => g.nome === campo) ??
      fusione.gruppiCampi.find((g) => g.nome === fusione.gruppoPredefinito) ??
      fusione.gruppiCampi[0]
    )
  }

  function candidati(fonti: Fonti, campo: string, corto = false): Candidato[] {
    const g = gruppoDi(campo)
    const ordR = g?.radice ?? []
    const ordM = g?.mescola ?? []
    const out: Candidato[] = []
    const lim = corto ? fusione.corta : fusione.lunghezza
    for (const r of ordR) {
      const pr = fonteDi(fonti, r)
      if (!pr) continue
      const tr = trascriviIn(r, pr)
      if (!tr || tr.length < 2) continue
      for (const m of ordM) {
        const pm = fonteDi(fonti, m)
        if (!pm) continue
        const tm = trascriviIn(m, pm)
        if (!tm) continue
        const varianti: [string, string][] = corto
          ? [
              [inizioCorto(tr), fineCorta(tm)],
              [inizioCorto(tr), fine(tm)],
              [inizio(tr), fineCorta(tm)]
            ]
          : [
              [inizio(tr), fine(tm)],
              [inizioCorto(tr), fine(tm)],
              [inizio(tr), fineCorta(tm)],
              [inizio(tr, 1), fine(tm)],
              [inizio(tr), fine(tm, 1)],
              [inizioCorto(tr), fineCorta(tm)]
            ]
        const questa: Candidato[] = []
        for (const [a, b] of varianti) {
          const w = fondi(a, b)
          if (w.length < 2 || w.length > lim.max) continue
          if (w === tr || w === tm) continue // deve essere una parola nuova, non quella di partenza
          if (!questa.some((q) => q.w === w)) questa.push({ w, r, m, pr, pm })
        }
        // a parità di lingue, prima le parole di lunghezza «giusta»
        questa.sort((p, q) => Math.abs(p.w.length - lim.ideale) - Math.abs(q.w.length - lim.ideale))
        out.push(...questa)
      }
    }
    if (!out.length) {
      // una sola lingua disponibile: la parola trascritta, accorciata
      for (const l of [...ordR, ...ordM]) {
        const p = fonteDi(fonti, l)
        if (!p) continue
        const t = trascriviIn(l, p)
        if (t && t.length >= 2) out.push({ w: lettere(t).slice(0, 7).join(''), r: l, m: null, pr: p, pm: null })
      }
    }
    return out
  }

  const abbr = (c: string): string => perCodice.get(c)?.abbr ?? c
  function descrivi(c: Candidato, fonti: Fonti, significato: string): string {
    let s = `radice ${abbr(c.r)} ${c.pr} «${glossaDi(fonti[c.r]) || significato}»`
    if (c.m) s += ` + ${abbr(c.m)} ${c.pm} «${glossaDi(fonti[c.m]) || significato}»`
    return s
  }

  /**
   * La parola migliore che non sia già presa, con fino a 4 alternative.
   * `usate`: parole già nel dizionario (minuscole). `significato`: in mancanza di glossa, per descrivere l'origine.
   */
  function genera(fonti: Fonti, campo: string, usate: Set<string>, significato = '', corto = false): Generata | null {
    const cs = candidati(fonti, campo, corto)
    const vietate = new Set(fusione.vietate)
    let scelta: Candidato | null = null
    const alt: Generata['alt'] = []
    for (const c of cs) {
      if (usate.has(c.w) || vietate.has(c.w)) continue
      if (!scelta) scelta = c
      else if (alt.length < 4 && !alt.some((a) => a.parola === c.w) && c.w !== scelta.w && !(c.r === scelta.r && c.m === scelta.m))
        alt.push({ parola: c.w, origine: descrivi(c, fonti, significato) })
    }
    if (!scelta) {
      // tutte prese: allungo la migliore
      const c = cs[0]
      if (!c) return null
      for (const s of fusione.suffissi)
        if (!usate.has(c.w + s)) {
          scelta = { ...c, w: c.w + s }
          break
        }
      if (!scelta) return null
    }
    return { parola: scelta.w, origine: descrivi(scelta, fonti, significato), alt, radice: scelta.r, mescola: scelta.m }
  }

  return {
    sorgenti,
    parolaPropria,
    lettere,
    trascrivi: trascriviIn,
    inizio,
    fine,
    inizioCorto,
    fineCorta,
    fondi,
    candidati,
    genera,
    gruppoDi
  }
}

export type Motore = ReturnType<typeof creaMotore>

/** Impostazioni di partenza per una lingua nuova col sistema automatico (sono quelle del metowir). */
export function fusionePredefinita(): Fusione {
  return {
    vocali: 'aeiou',
    gruppi: ['kh', 'gh', 'sh', 'dj', 'tj', 'th', 'dh', 'ou', 'eu', 'ai', 'au', 'ie'],
    separatore: "'",
    appoggio: 'e',
    finaleMorbido: true,
    lunghezza: { ideale: 6, max: 9 },
    corta: { ideale: 3.5, max: 7 },
    vietate: ['la', 'le', 've', 'de', 'di', 'da'],
    suffissi: ['a', 'e', 'i', 'ou', 'en', 'el'],
    gruppoPredefinito: 'Oggetti, luoghi, azioni',
    gruppiCampi: [
      {
        nome: 'Persone, emozioni, mente, parola',
        campi: (
          'noun.person noun.feeling noun.cognition noun.communication noun.motive noun.relation noun.group noun.state noun.attribute ' +
          'verb.emotion verb.cognition verb.communication verb.social verb.stative verb.possession adv.all'
        ).split(' '),
        radice: ['he', 'fi', 'is'],
        mescola: ['fr', 'eg']
      },
      { nome: 'Parole grammaticali', campi: ['grammatica'], radice: ['fi', 'is', 'he'], mescola: ['eg', 'fr'] },
      {
        nome: 'Corpo, animali',
        campi: 'noun.body noun.animal verb.body verb.consumption'.split(' '),
        radice: ['fi', 'he', 'is'],
        mescola: ['eg', 'fr']
      },
      {
        nome: 'Natura, cibo, tempo, qualità',
        campi: (
          'noun.plant noun.food noun.object noun.phenomenon noun.substance noun.time noun.shape noun.quantity ' +
          'verb.weather verb.perception verb.change adj.all adj.pert adj.ppl'
        ).split(' '),
        radice: ['fi', 'is', 'he'],
        mescola: ['fr', 'eg']
      },
      {
        nome: 'Oggetti, luoghi, azioni',
        campi: (
          'noun.artifact noun.location noun.event noun.act noun.possession noun.process noun.Tops ' +
          'verb.contact verb.motion verb.creation verb.competition'
        ).split(' '),
        radice: ['is', 'fi', 'he'],
        mescola: ['eg', 'fr']
      }
    ]
  }
}
