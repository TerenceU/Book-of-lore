// Traduttore parola per parola tra l'italiano e una lingua inventata, col suo dizionario e la sua grammatica.
// Cerca prima le locuzioni più lunghe, poi le parole, poi le forme coniugate e i plurali, poi una radice simile.
import { togliAccenti } from './trascrivi'
import { ARTICOLATE, chiaveIt, eVerbo, formeNome, formeVerbo, normIt, numeroItaliano, radice, tokensIt, RE_LETTERA } from './italiano'
import { ARTICOLI, RIFLESSIVI } from './italianoDati'
import { coniugazioneDi, PERSONE, PRONOMI_SOGGETTO, TEMPI, type Tempo } from './coniugazioni'
import { type CambioLettere, type Grammatica, type ParolaSpeciale, type Voce, latoDi } from './lingua'
import { GIUNTO, ritoccaSpiegato, senzaGiunti } from './ritocchi'
import type { Tappa } from './viaggio'

const nomeTempo = (t: Tempo): string => TEMPI.find((x) => x.id === t)?.nome.toLowerCase() ?? t

/** Le funzioni del sistema automatico che servono a comporre i numeri. */
export interface PezziNumeri {
  inizioCorto: (w: string) => string
  fondi: (a: string, b: string) => string
}

export type TipoPezzo = 'ok' | 'approx' | 'ignoto' | 'nome'

export interface Pezzo {
  /** Il testo (spazi, punteggiatura) prima del pezzo. */
  sep: string
  testo: string
  tipo: TipoPezzo
  titolo: string
  /** Indice della voce del dizionario usata. */
  voce?: number
  /** Il viaggio della parola nella traduzione (dall'italiano al testo), solo verso la lingua inventata. */
  viaggio?: Tappa[]
}

export interface Traduzione {
  pezzi: Pezzo[]
  coda: string
  /** Parole che mancano nel dizionario (in minuscolo). */
  mancanti: string[]
  /** L'ultima parola se si sta ancora scrivendo (non seguita da spazio o punteggiatura). */
  inCorso: string | null
  /** Parole italiane sparite nella traduzione (articoli tolti, riflessivi): `prima` è il pezzo davanti a cui stavano. */
  tolte?: { prima: number; testo: string; perche: string }[]
}

/** Preposizioni articolate di a e di (quelle di da, in, su, con stanno in ARTICOLATE). */
const ARTICOLATE_PREFISSI: Record<string, string[]> = {
  ...ARTICOLATE,
  a: ['al', 'allo', 'alla', 'ai', 'agli', 'alle', "all'"],
  di: ['del', 'dello', 'della', 'dei', 'degli', 'delle', "dell'", "d'"]
}

const maiusc = (s: string): string => (s ? s[0].toUpperCase() + s.slice(1) : s)
const minusc = (s: string): string => (s ? s[0].toLowerCase() + s.slice(1) : s)
const isMaiusc = (s: string): boolean => !!s && s[0] !== s[0].toLowerCase()
const prima = (it: string): string => it.split('|')[0].trim()

export class Traduttore {
  private idxIt = new Map<string, number>()
  private idxForme = new Map<string, number>()
  private idxRad = new Map<string, number>()
  private idxParola = new Map<string, number>()
  private maxIt = 1
  private maxParola = 1
  /** Parola italiana → parola speciale, per tipo. */
  private prefissi = new Map<string, ParolaSpeciale>()
  private suffissi = new Map<string, ParolaSpeciale>()
  private legami = new Map<string, ParolaSpeciale>()
  private articoliSpeciali = new Map<string, ParolaSpeciale>()
  /** Prefisso (anche eliso, es. d') → prefisso intero. */
  private prefissiInversi: [string, string][] = []
  private articoli: Set<string>

  constructor(
    readonly voci: Voce[],
    readonly grammatica: Grammatica,
    private numeri?: PezziNumeri
  ) {
    const mappa = { prefisso: this.prefissi, suffisso: this.suffissi, legame: this.legami, articolo: this.articoliSpeciali }
    for (const p of grammatica.speciali)
      for (const w of p.parole) {
        const k = normIt(w.trim())
        if (!k) continue
        const m = mappa[p.tipo]
        if (!m.has(k)) m.set(k, p)
        if (p.tipo === 'prefisso') for (const a of ARTICOLATE_PREFISSI[k] ?? []) if (!m.has(a)) m.set(a, p)
      }
    for (const p of grammatica.speciali) {
      if (p.tipo !== 'prefisso' || !p.pezzo) continue
      const pr = p.pezzo.toLowerCase()
      this.prefissiInversi.push([pr, pr])
      if (grammatica.elisione) this.prefissiInversi.push([pr[0] + "'", pr])
    }
    this.articoli = new Set(grammatica.togliArticoli ? ARTICOLI.filter((a) => !this.articoliSpeciali.has(a)) : [])
    const nonForme = new Set([
      ...this.prefissi.keys(),
      ...this.suffissi.keys(),
      ...this.legami.keys(),
      ...this.articoliSpeciali.keys(),
      ...this.articoli,
      ...RIFLESSIVI,
      'che',
      'non',
      'ma',
      'se',
      'o',
      'più',
      'era'
    ])
    voci.forEach((v, i) => {
      if (!v.parola || !v.it) return
      for (const alt of v.it.split('|')) {
        const k = chiaveIt(alt)
        if (!k) continue
        if (!this.idxIt.has(k)) this.idxIt.set(k, i)
        for (const pa of ARTICOLATE[k] ?? []) if (!this.idxIt.has(pa)) this.idxIt.set(pa, i)
        const n = k.split(' ').length
        this.maxIt = Math.max(this.maxIt, n)
        if (n === 1) {
          const r = radice(k)
          if (r && !this.idxRad.has(r)) this.idxRad.set(r, i)
          for (const f of eVerbo(k) ? formeVerbo(k) : formeNome(k))
            if (f && !nonForme.has(f) && !this.idxForme.has(f)) this.idxForme.set(f, i)
        }
      }
      const km = this.chiaveParola(v.parola)
      if (!this.idxParola.has(km)) this.idxParola.set(km, i)
      // anche la parola com'era prima delle regole sulla parola finale
      const kr = this.chiaveParola(v.grezza ?? v.parola)
      if (!this.idxParola.has(kr)) this.idxParola.set(kr, i)
      this.maxParola = Math.max(this.maxParola, km.split(' ').length)
    })
  }

  private chiaveParola(w: string): string {
    return togliAccenti(w).toLowerCase().replace(/’/g, "'").trim().split(/\s+/).join(' ')
  }

  /** La voce di una forma italiana (anche coniugata o al plurale), o undefined. */
  voceDi(forma: string): number | undefined {
    const k = chiaveIt(forma)
    return this.idxIt.get(k) ?? this.idxForme.get(k)
  }

  /**
   * La parola speciale per questa parola, se c'è: vince sul dizionario, tranne se «cede al dizionario» e la parola
   * c'è; una locuzione più lunga del dizionario (es. «senza dubbio») vince sempre.
   */
  private speciale(m: Map<string, ParolaSpeciale>, w: string, lung: number, trovato: number | undefined): ParolaSpeciale | undefined {
    const p = m.get(w)
    if (!p || lung > 1) return undefined
    return trovato !== undefined && p.cedeAlDizionario ? undefined : p
  }

  /** Inizio e fine di una forma del verbo (es. «sarò» → futuro, io), dalle coniugazioni della lingua. */
  private coniuga(forma: string, voce: number, prima: string | undefined, plurale?: boolean): ReturnType<typeof coniugazioneDi> {
    const cs = this.grammatica.coniugazioni
    if (!cs?.length) return null
    for (const alt of this.voci[voce].it.split('|')) {
      const inf = chiaveIt(alt)
      if (!eVerbo(inf)) continue
      const c = coniugazioneDi(cs, forma, inf, prima, plurale)
      if (c) return c
    }
    return null
  }

  /** Una parola speciale vale qui? Con «solo con» la parola a cui si attacca dev'essere una di quelle (anche coniugata). */
  private ammessa(p: ParolaSpeciale, vicina: string | undefined): boolean {
    if (!p.soloCon?.length && !p.soloConGruppi?.length) return true
    if (!vicina) return false
    const v = this.voceDi(vicina)
    // una delle parole scelte, oppure una parola di uno dei gruppi scelti
    const lex = v !== undefined ? this.voci[v].lex : undefined
    if (lex && p.soloConGruppi?.includes(lex)) return true
    return (p.soloCon ?? []).some((w) => {
      const j = this.voceDi(w)
      return j !== undefined ? j === v : normIt(w) === normIt(vicina)
    })
  }

  /** Mette i prefissi davanti alla parola: de + amor → d'amor (con l'elisione) o deamor. */
  componi(prefissi: string[], parola: string): string {
    if (!prefissi.length) return parola
    const parti = parola.split(' ')
    let w = parti[0]
    for (const p of [...prefissi].reverse()) w = this.grammatica.elisione && /^[aeiou]/i.test(w) ? p[0] + "'" + GIUNTO + w : p + GIUNTO + w
    parti[0] = w
    return parti.join(' ')
  }

  private parolaDi(it: string): string | null {
    const i = this.idxIt.get(it)
    return i === undefined ? null : this.voci[i].parola.toLowerCase()
  }

  /** Numero composto dai numeri base del dizionario (uno…nove, dieci, cento, mille). */
  numero(n: number): string | null {
    const M = this.numeri
    if (!M || !this.grammatica.numeriComposti) return null
    const U = [null, 'uno', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette', 'otto', 'nove'].map((x) => (x ? this.parolaDi(x) : null))
    const dieci = this.parolaDi('dieci')
    const cento = this.parolaDi('cento')
    const mille = this.parolaDi('mille')
    if (U.slice(1).some((x) => !x) || !dieci || !cento || !mille) return null
    const unisci = (a: string, b: string): string => M.fondi(M.inizioCorto(a), M.inizioCorto(b))
    const fino999 = (m: number): string[] => {
      const pezzi: string[] = []
      const c = Math.floor(m / 100)
      const d = Math.floor((m % 100) / 10)
      const u = m % 10
      if (c) pezzi.push(c === 1 ? cento : unisci(U[c]!, cento))
      if (d === 1) {
        pezzi.push(dieci)
        if (u) pezzi.push(U[u]!)
      } else {
        if (d) pezzi.push(unisci(U[d]!, dieci))
        if (u) pezzi.push(U[u]!)
      }
      return pezzi
    }
    // «e» davanti all'ultimo pezzo, se la lingua ha un prefisso per «e»
    const e = this.prefissi.get('e')?.pezzo
    const conE = (ps: string[]): string[] => ps.map((p, i) => (e && i === ps.length - 1 && i > 0 ? this.componi([e], p) : p))
    const migliaia = Math.floor(n / 1000)
    const resto = n % 1000
    let parti: string[] = []
    if (migliaia === 1) parti.push(mille)
    else if (migliaia > 1 && migliaia < 10) parti.push(unisci(U[migliaia]!, mille))
    else if (migliaia >= 10) parti.push(...conE(fino999(migliaia)), mille)
    const r = fino999(resto)
    if (r.length) parti = parti.length ? [...parti.slice(0, -1), ...conE([parti[parti.length - 1], ...r])] : conE(r)
    return parti.join(' ')
  }

  /** Dall'italiano alla lingua inventata. */
  daItaliano(testo: string): Traduzione {
    const parole: string[] = []
    const seps: string[] = []
    let sep = ''
    for (const t of tokensIt(testo)) {
      if (RE_LETTERA.test(t)) {
        parole.push(t)
        seps.push(sep)
        sep = ''
      } else sep += t
    }
    const coda = sep
    const pezzi: Pezzo[] = []
    const mancanti = new Set<string>()
    const tolte: { prima: number; testo: string; perche: string }[] = []
    /** Prefissi (e articoli attaccati davanti) in attesa della parola dopo; `it`: le parole italiane, per il viaggio. */
    let pref: { p: string[]; it: string[]; tipi: ('prefisso' | 'articolo')[]; sep: string; cap: boolean } | null = null
    let sepRiporto: string | null = null
    let capRiporto = false
    /** Un legame in attesa: la parola dopo si unirà a quella prima. */
    let legame: ParolaSpeciale | null = null
    let legameIt = ''
    /** Un articolo in attesa: cambia le parole dopo (portata) e può attaccarsi dietro al nome. */
    let articolo: { p: ParolaSpeciale; resta: number; dietro: string } | null = null
    const soloSpazi = (x: string): boolean => /^[ \t]*$/.test(x)
    /** Il pronome soggetto più vicino prima della parola i, nella stessa frase («loro dove sono» → loro). */
    const soggetto = (i: number): string | undefined => {
      for (let j = i - 1; j >= 0 && j >= i - 6; j--) {
        if (/[.;:!?…\n]/.test(seps[j + 1])) return undefined
        const p = normIt(parole[j])
        if (PRONOMI_SOGGETTO[p] !== undefined) return p
      }
      return undefined
    }
    /** Il participio dopo dice il numero: «sono andati» → plurale, «sono andato» → singolare. */
    const plurale = (i: number): boolean | undefined => {
      const dopo = i + 1 < parole.length && /^[ \t]*$/.test(seps[i + 1]) ? normIt(parole[i + 1]) : ''
      if (/(at|ut|it|st|tt|ss|rs)[ie]$/.test(dopo)) return true
      if (/(at|ut|it|st|tt|ss|rs)[oa]$/.test(dopo)) return false
      return undefined
    }
    /** Suffissi da mettere alla fine della prossima parola. */
    const suffissiDopo: string[] = []
    const suffissiDopoIt: string[] = []
    const pulito = senzaGiunti
    for (let i = 0; i < parole.length;) {
      const sepQui: string = sepRiporto !== null ? sepRiporto : seps[i]
      sepRiporto = null
      // la punteggiatura chiude l'accordo dell'articolo
      if (articolo && /[.,;:!?…«»"()\n]/.test(seps[i])) articolo = null
      // locuzioni e parole del dizionario (prima le più lunghe)
      let trovato: number | undefined
      let lung = 0
      for (let n = Math.min(this.maxIt, parole.length - i); n >= 1; n--) {
        const k = parole
          .slice(i, i + n)
          .map(normIt)
          .join(' ')
        if (this.idxIt.has(k)) {
          trovato = this.idxIt.get(k)
          lung = n
          break
        }
      }
      /** Come è stata riconosciuta la parola italiana (per il viaggio). */
      let come: { forma: 'parola' | 'locuzione' | 'forma' | 'dedotta' | 'numero'; spiega?: string } = { forma: lung > 1 ? 'locuzione' : 'parola' }
      const w = normIt(parole[i])
      // «tu sei» è il verbo essere, non il numero sei
      if (w === 'sei' && i > 0 && normIt(parole[i - 1]) === 'tu' && this.idxIt.has('essere')) {
        trovato = this.idxIt.get('essere')
        lung = 1
        come = { forma: 'forma', spiega: '«tu sei»: il verbo essere' }
      }
      // prefisso: all'inizio della parola dopo (o, se scelto, di quella prima)
      const pre = this.speciale(this.prefissi, w, lung, trovato)
      if (pre && latoDi(pre) === 'dopo' && i + 1 < parole.length && this.ammessa(pre, parole[i + 1])) {
        if (!pref) pref = { p: [], it: [], tipi: [], sep: sepQui, cap: isMaiusc(parole[i]) }
        pref.p.push(pre.pezzo)
        pref.it.push(parole[i])
        pref.tipi.push('prefisso')
        i++
        continue
      }
      if (pre && latoDi(pre) === 'prima' && pezzi.length && !pref && soloSpazi(sepQui) && this.ammessa(pre, parole[i - 1])) {
        const ult = pezzi[pezzi.length - 1]
        const big = isMaiusc(ult.testo)
        const prima = pulito(ult.testo)
        const elisione = this.grammatica.elisione && /^[aeiou]/i.test(prima)
        ult.testo = this.componi([pre.pezzo], minusc(ult.testo))
        if (big) ult.testo = maiusc(ult.testo)
        ult.viaggio?.push({ tipo: 'attacco', speciale: 'prefisso', italiano: parole[i], pezzo: pre.pezzo, prima, dopo: pulito(ult.testo), ...(elisione ? { elisione } : {}) })
        ult.titolo += `\n+ ${parole[i]} → ${pre.pezzo}- (prefisso)`
        i++
        continue
      }
      // suffisso: alla fine della parola prima (o, se scelto, di quella dopo)
      const suf = this.speciale(this.suffissi, w, lung, trovato)
      if (suf && latoDi(suf) === 'prima' && pezzi.length && !pref && soloSpazi(sepQui) && this.ammessa(suf, parole[i - 1])) {
        const ult = pezzi[pezzi.length - 1]
        const prima = pulito(ult.testo)
        ult.testo += GIUNTO + suf.pezzo
        ult.viaggio?.push({ tipo: 'attacco', speciale: 'suffisso', italiano: parole[i], pezzo: suf.pezzo, prima, dopo: pulito(ult.testo) })
        ult.titolo += `\n+ ${parole[i]} → -${suf.pezzo} (suffisso)`
        i++
        continue
      }
      if (suf && latoDi(suf) === 'dopo' && i + 1 < parole.length && this.ammessa(suf, parole[i + 1])) {
        suffissiDopo.push(suf.pezzo)
        suffissiDopoIt.push(parole[i])
        if (!pref) {
          sepRiporto = sepQui
          capRiporto = isMaiusc(parole[i])
        }
        i++
        continue
      }
      // legame: unisce la parola prima e quella dopo
      const leg = this.speciale(this.legami, w, lung, trovato)
      if (leg && pezzi.length && !pref && i + 1 < parole.length && soloSpazi(sepQui)) {
        legame = leg
        legameIt = parole[i]
        i++
        continue
      }
      // articolo della lingua: a sé, davanti o dietro al nome; poi cambia le lettere delle parole dopo
      const art = this.speciale(this.articoliSpeciali, w, lung, trovato)
      if (art && i + 1 < parole.length) {
        const pos = art.posizione ?? 'separato'
        articolo = { p: art, resta: art.portata ?? 1, dietro: pos === 'dopo' ? art.pezzo : '' }
        if (pos === 'separato' && art.pezzo) {
          pezzi.push({
            sep: sepQui,
            testo: isMaiusc(parole[i]) ? maiusc(art.pezzo) : art.pezzo,
            tipo: 'ok',
            titolo: `${parole[i]} → ${art.pezzo} (articolo)`,
            viaggio: [{ tipo: 'italiano', testo: parole[i], forma: 'speciale', spiega: `articolo della lingua, a sé: «${art.pezzo}»` }]
          })
        } else if (pos === 'prima' && art.pezzo) {
          if (!pref) pref = { p: [], it: [], tipi: [], sep: sepQui, cap: isMaiusc(parole[i]) }
          pref.p.push(art.pezzo)
          pref.it.push(parole[i])
          pref.tipi.push('articolo')
        } else {
          if (!art.pezzo && !art.cambi?.length) tolte.push({ prima: pezzi.length, testo: parole[i], perche: 'articolo della lingua senza parola' })
          if (!pref) {
            sepRiporto = sepQui
            capRiporto = isMaiusc(parole[i])
          }
        }
        i++
        continue
      }
      // «venti» è un numero, non il plurale di vento
      if (trovato === undefined && this.idxForme.has(w) && !numeroItaliano(w)) {
        trovato = this.idxForme.get(w)
        lung = 1
        come = { forma: 'forma', spiega: `una forma di «${prima(this.voci[trovato!].it)}»` }
      }
      if (trovato === undefined && (this.articoli.has(w) || RIFLESSIVI.includes(w)) && i + 1 < parole.length) {
        tolte.push({ prima: pezzi.length, testo: parole[i], perche: this.articoli.has(w) ? 'la lingua non ha articoli' : 'pronome riflessivo: sparisce' })
        if (!pref) {
          sepRiporto = sepQui
          capRiporto = isMaiusc(parole[i])
        }
        i++
        continue
      }
      let tipo: TipoPezzo = 'ok'
      let testoOut: string
      let titolo: string
      const sepUsato = pref ? pref.sep : sepQui
      const cap = pref ? pref.cap : isMaiusc(parole[i]) || capRiporto
      capRiporto = false
      const prefissi = pref ? pref.p : []
      const prefissiIt = pref ? pref.it : []
      const prefissiTipi = pref ? pref.tipi : []
      pref = null
      let viaggio: Tappa[]
      let numeroComposto: { parola: string; origine: string } | null = null
      if (trovato === undefined) {
        const valore = numeroItaliano(w)
        const mg = valore ? this.numero(valore) : null
        if (mg) {
          numeroComposto = { parola: mg, origine: `numero ${valore}, composto con la regola dei numeri` }
          lung = 1
          come = { forma: 'numero', spiega: `${valore}, composto dai numeri base del dizionario` }
        }
      }
      if (trovato === undefined && !numeroComposto) {
        const r = radice(w)
        if (r && this.idxRad.has(r)) {
          trovato = this.idxRad.get(r)
          lung = 1
          tipo = 'approx'
          come = { forma: 'dedotta', spiega: `sembra della famiglia di «${prima(this.voci[trovato!].it)}»: controlla` }
        }
      }
      const v = trovato !== undefined ? this.voci[trovato] : numeroComposto
      if (v) {
        // dalla forma grezza: le regole sulla parola finale si applicano alla fine, sulla parola intera
        const grezza = 'grezza' in v ? v.grezza : undefined
        let base = minusc(grezza || v.parola)
        viaggio = [
          { tipo: 'italiano', testo: parole.slice(i, i + lung).join(' '), ...come },
          trovato !== undefined
            ? { tipo: 'voce', voce: trovato, it: this.voci[trovato].it, parola: v.parola, ...(grezza ? { grezza } : {}) }
            : { tipo: 'voce', it: w, parola: v.parola }
        ]
        if (articolo) {
          const primaArt = base
          base = applicaCambi(base, articolo.p.cambi ?? []) + (articolo.dietro ? GIUNTO + articolo.dietro : '')
          articolo.dietro = ''
          if (pulito(base) !== primaArt) viaggio.push({ tipo: 'articolo', italiano: articolo.p.parole[0] ?? '', prima: primaArt, dopo: pulito(base) })
        }
        // verbi: inizio e fine del tempo e della persona, se la lingua li ha
        const coniug = lung === 1 && trovato !== undefined ? this.coniuga(w, trovato, soggetto(i), plurale(i)) : null
        if (coniug) {
          const primaC = pulito(base)
          base = (coniug.inizio ? coniug.inizio + GIUNTO : '') + base + (coniug.fine ? GIUNTO + coniug.fine : '')
          viaggio.push({
            tipo: 'coniugazione',
            tempo: nomeTempo(coniug.tempo),
            ...(coniug.persona !== undefined ? { persona: PERSONE[coniug.persona] } : {}),
            inizio: coniug.inizio,
            fine: coniug.fine,
            prima: primaC,
            dopo: pulito(base)
          })
        }
        // i prefissi, dal più vicino alla parola
        let conPref = base
        for (let k = prefissi.length - 1; k >= 0; k--) {
          const primaP = pulito(conPref)
          const elisione = this.grammatica.elisione && /^[aeiou]/i.test(primaP)
          conPref = this.componi([prefissi[k]], conPref)
          viaggio.push({ tipo: 'attacco', speciale: prefissiTipi[k], italiano: prefissiIt[k], pezzo: prefissi[k], prima: primaP, dopo: pulito(conPref), ...(elisione ? { elisione } : {}) })
        }
        testoOut = this.componi(prefissi, base)
        if (cap) testoOut = maiusc(testoOut)
        titolo =
          parole.slice(i, i + lung).join(' ') +
          ' → ' +
          v.parola +
          (v.origine ? `  (${v.origine})` : '') +
          (tipo === 'approx' ? '\nForma dedotta: controlla' : '') +
          (coniug ? `\n+ ${nomeTempo(coniug.tempo)}${coniug.persona !== undefined ? ', ' + PERSONE[coniug.persona] : ''}` : '')
        i += lung
      } else if (isMaiusc(parole[i])) {
        tipo = 'nome'
        testoOut = (prefissi.length ? prefissi.join('') + '-' : '') + parole[i]
        titolo = 'Nome proprio'
        viaggio = [{ tipo: 'italiano', testo: parole[i], forma: 'nome', spiega: 'nome proprio: resta com’è' }]
        i++
      } else {
        tipo = 'ignoto'
        mancanti.add(w)
        testoOut = (prefissi.length ? prefissi.join('') + '-' : '') + '[' + parole[i] + ']'
        titolo = 'Manca nel dizionario'
        viaggio = [{ tipo: 'italiano', testo: parole[i], forma: 'mancante', spiega: 'manca nel dizionario' }]
        i++
      }
      if (articolo && --articolo.resta <= 0) articolo = null
      if (suffissiDopo.length) {
        suffissiDopo.forEach((sp, k) => {
          const primaS = pulito(testoOut)
          testoOut += GIUNTO + sp
          viaggio.push({ tipo: 'attacco', speciale: 'suffisso', italiano: suffissiDopoIt[k], pezzo: sp, prima: primaS, dopo: pulito(testoOut) })
        })
        suffissiDopo.length = 0
        suffissiDopoIt.length = 0
      }
      const nuovo: Pezzo = { sep: sepUsato, testo: testoOut, tipo, titolo, ...(trovato !== undefined ? { voce: trovato } : {}), viaggio }
      if (legame && pezzi.length) {
        // prima + legame + dopo in un pezzo solo (attaccati o col carattere scelto in mezzo)
        const ult = pezzi[pezzi.length - 1]
        const j = legame.inMezzo ?? ''
        const primaL = pulito(ult.testo)
        ult.testo = ult.testo + GIUNTO + j + legame.pezzo + j + GIUNTO + (j ? nuovo.testo : minusc(nuovo.testo))
        ult.viaggio?.push({ tipo: 'attacco', speciale: 'legame', italiano: legameIt, pezzo: j + legame.pezzo + j, prima: primaL, dopo: pulito(ult.testo), altra: viaggio })
        ult.titolo += `\n+ ${legame.parole[0] ?? ''} → ${legame.pezzo} (legame)\n+ ${nuovo.titolo}`
        if (nuovo.tipo !== 'ok') ult.tipo = nuovo.tipo
        legame = null
      } else pezzi.push(nuovo)
    }
    if (pref)
      pezzi.push({
        sep: pref.sep,
        testo: pref.p.join(GIUNTO),
        tipo: 'ok',
        titolo: 'prefisso',
        viaggio: [{ tipo: 'italiano', testo: pref.it.join(' '), forma: 'speciale', spiega: 'parola speciale rimasta senza la parola a cui attaccarsi' }]
      })
    // le regole sulla parola finale (non sui nomi propri e sulle parole che mancano), poi via i segni di unione
    for (const p of pezzi) {
      if (p.tipo === 'nome' || p.tipo === 'ignoto') {
        p.testo = senzaGiunti(p.testo)
        continue
      }
      const r = ritoccaSpiegato(p.testo, this.grammatica.ritocchi)
      if (r.fatte.length) p.viaggio?.push({ tipo: 'parolaFinale', prima: senzaGiunti(p.testo), dopo: r.testo, regole: r.fatte })
      p.testo = r.testo
    }
    const inCorso = coda === '' && parole.length ? normIt(parole[parole.length - 1]) : null
    return { pezzi, coda, mancanti: [...mancanti], inCorso, ...(tolte.length ? { tolte } : {}) }
  }

  /** Dalla lingua inventata all'italiano. */
  versoItaliano(testo: string): Traduzione {
    const toks = testo.match(/\p{L}+(?:['’]\p{L}+)*|[^\p{L}]+/gu) ?? []
    const parole: string[] = []
    const seps: string[] = []
    let sep = ''
    for (const t of toks) {
      if (/^\p{L}/u.test(t)) {
        parole.push(t)
        seps.push(sep)
        sep = ''
      } else sep += t
    }
    const pezzi: Pezzo[] = []
    const mancanti = new Set<string>()
    const norm = (w: string): string => togliAccenti(w).toLowerCase().replace(/’/g, "'")
    const italianoDi = new Map<string, string>()
    for (const p of this.grammatica.speciali) {
      if (p.tipo !== 'prefisso' || !p.pezzo) continue
      const pr = p.pezzo.toLowerCase()
      if (p.parole[0] && !italianoDi.has(pr)) italianoDi.set(pr, p.parole[0])
    }
    const togli = (w: string, acc: string[]): { pref: string[]; v: number | undefined } | null => {
      const v = this.idxParola.get(w)
      if (v !== undefined) return { pref: acc, v }
      if (acc.length >= 2) return null
      for (const [p, nome] of this.prefissiInversi)
        if (w.startsWith(p) && w.length - p.length >= 2) {
          const r = togli(w.slice(p.length), [...acc, nome])
          if (r) return r
        }
      return null
    }
    for (let i = 0; i < parole.length;) {
      const sepQui: string = seps[i]
      let trovato: number | undefined
      let lung = 0
      for (let n = Math.min(this.maxParola, parole.length - i); n >= 1; n--) {
        const k = parole
          .slice(i, i + n)
          .map(norm)
          .join(' ')
        if (this.idxParola.has(k)) {
          trovato = this.idxParola.get(k)
          lung = n
          break
        }
      }
      const cap = isMaiusc(parole[i])
      let testoIt: string
      let tipo: TipoPezzo = 'ok'
      let titolo = ''
      let voce = trovato
      if (trovato !== undefined) {
        const v = this.voci[trovato]
        testoIt = prima(v.it)
        titolo = v.parola + ' → ' + v.it.split('|').join(', ')
        i += lung
      } else {
        const w = norm(parole[i])
        const ris = italianoDi.has(w) ? { pref: [w], v: undefined } : togli(w, [])
        if (ris?.v !== undefined) voce = ris.v
        if (ris && (ris.v !== undefined || ris.pref.length)) {
          testoIt = ris.pref.map((p) => italianoDi.get(p) ?? p).join(' ') + (ris.v !== undefined ? ' ' + prima(this.voci[ris.v].it) : '')
          titolo = parole[i] + ' = ' + ris.pref.join('-') + '- ' + (ris.v !== undefined ? this.voci[ris.v].parola : '')
        } else if ((cap && !(i === 0 || /[.!?:;\n]/.test(seps[i]))) || /-$/.test(seps[i])) {
          testoIt = parole[i]
          tipo = 'nome'
          titolo = 'Nome proprio'
        } else {
          testoIt = '[' + parole[i] + ']'
          tipo = 'ignoto'
          mancanti.add(parole[i])
          titolo = 'Manca nel dizionario'
        }
        i++
      }
      if (cap) testoIt = maiusc(testoIt)
      pezzi.push({ sep: sepQui, testo: testoIt, tipo, titolo, ...(voce !== undefined ? { voce } : {}) })
    }
    return { pezzi, coda: sep, mancanti: [...mancanti], inCorso: null }
  }
}

/** Cambia l'inizio o la fine di una parola: «c → g» all'inizio, «o → um» alla fine (da vuoto = aggiunge). */
export function applicaCambi(parola: string, cambi: CambioLettere[]): string {
  let w = parola
  for (const c of cambi) {
    const da = c.da.toLowerCase()
    const low = w.toLowerCase()
    if (c.dove === 'inizio') {
      if (!da) w = c.a + w
      else if (low.startsWith(da)) w = c.a + w.slice(da.length)
    } else if (!da) w = w + c.a
    else if (low.endsWith(da)) w = w.slice(0, w.length - da.length) + c.a
  }
  return w
}

/** Il testo della traduzione, senza colori. */
export function testoDi(t: Traduzione, versoItaliano = false): string {
  return t.pezzi.map((p) => (versoItaliano ? p.sep.replace(/-$/, ' ') : p.sep) + p.testo).join('') + t.coda
}
