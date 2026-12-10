// Morfologia italiana per il traduttore: forme dei verbi e dei nomi, lemmi, numeri scritti in lettere.
import {
  ARTICOLATE,
  CLITICI,
  DESINENZE,
  FINALI_VERBO,
  NOMI_IRREGOLARI,
  PEZZI_NUMERI,
  PLURALI_INVERSI,
  REMOTI_IRREGOLARI,
  VERBI_IRREGOLARI
} from './italianoDati'

export { ARTICOLATE }

/** Parole e separatori, alternati: «l'amico, vieni» → l', amico, «, », vieni. */
export const RE_PAROLE_IT = /[a-zà-öø-ÿ]+(?:['’](?=[a-zà-öø-ÿ]))?|[^a-zà-öø-ÿ]+/gi
export const RE_LETTERA = /^[a-zà-öø-ÿ]/i
export const normIt = (w: string): string => w.toLowerCase().replace(/’/g, "'")
export const tokensIt = (testo: string): string[] => testo.match(RE_PAROLE_IT) ?? []
/** Chiave di ricerca di una forma o locuzione: «Fino a» → «fino a». */
export const chiaveIt = (frase: string): string =>
  tokensIt(frase.trim())
    .filter((t) => RE_LETTERA.test(t))
    .map(normIt)
    .join(' ')

/** Radice per le forme che il traduttore non conosce (ultima spiaggia: forma «dedotta»). */
export function radice(w: string): string | null {
  for (const d of DESINENZE) if (w.endsWith(d) && w.length - d.length >= 4) return w.slice(0, -d.length)
  return null
}

export const IRREGOLARI = VERBI_IRREGOLARI
export const eVerbo = (k: string): boolean => /(are|ere|ire|arsi|ersi|irsi|rre)$/.test(k) || VERBI_IRREGOLARI[k] !== undefined

export function formeVerbo(inf: string): string[] {
  let v = inf
  const F: string[] = []
  if (/(ar|er|ir)si$/.test(v)) v = v.slice(0, -2) + 'e'
  if (VERBI_IRREGOLARI[v] !== undefined) F.push(...VERBI_IRREGOLARI[v].split(/\s+/).filter(Boolean))
  const m = v.match(/^(.*)(are|ere|ire)$/)
  if (!m) return F
  const r = m[1]
  const c = m[2]
  const add = (...xs: string[]): void => void F.push(...xs)
  if (c === 'are') {
    const rH = /[cg]$/.test(r) ? r + 'h' : r // cerc-are → cerchi
    const rI = /i$/.test(r) ? r.slice(0, -1) : rH // mangi-are → mangi
    const rE = /[cg]i$/.test(r) ? r.slice(0, -1) : rH // mangi-are → mangerò
    add(r + 'o', rI + 'i', r + 'a', rI + 'iamo', r + 'ate', r + 'ano')
    add(r + 'avo', r + 'avi', r + 'ava', r + 'avamo', r + 'avate', r + 'avano')
    add(r + 'ai', r + 'asti', r + 'ò', r + 'ammo', r + 'aste', r + 'arono')
    add(rE + 'erò', rE + 'erai', rE + 'erà', rE + 'eremo', rE + 'erete', rE + 'eranno')
    add(rE + 'erei', rE + 'eresti', rE + 'erebbe', rE + 'eremmo', rE + 'ereste', rE + 'erebbero')
    add(rI + 'ino', r + 'assi', r + 'asse', r + 'assero')
    add(r + 'ando', r + 'ato', r + 'ata', r + 'ati', r + 'ate', r + 'ante', r + 'anti')
    for (const k of CLITICI) add(r + 'ar' + k, r + 'a' + k, r + 'ando' + k)
  } else {
    const t = c === 'ere' ? 'e' : 'i'
    add(r + 'o', r + 'i', r + 'e', r + 'iamo', r + t + 'te', r + 'ono')
    add(r + t + 'vo', r + t + 'vi', r + t + 'va', r + t + 'vamo', r + t + 'vate', r + t + 'vano')
    add(r + t + 'rò', r + t + 'rai', r + t + 'rà', r + t + 'remo', r + t + 'rete', r + t + 'ranno')
    add(r + t + 'rei', r + t + 'resti', r + t + 'rebbe', r + t + 'remmo', r + t + 'reste', r + t + 'rebbero')
    add(r + 'a', r + 'ano', r + t + 'ssi', r + t + 'sse', r + t + 'ssero')
    add(r + 'endo', r + 'ente', r + 'enti')
    if (c === 'ere')
      add(
        r + 'ei',
        r + 'etti',
        r + 'esti',
        r + 'é',
        r + 'ette',
        r + 'emmo',
        r + 'este',
        r + 'erono',
        r + 'ettero',
        r + 'uto',
        r + 'uta',
        r + 'uti',
        r + 'ute'
      )
    else add(r + 'ii', r + 'isti', r + 'ì', r + 'immo', r + 'iste', r + 'irono', r + 'ito', r + 'ita', r + 'iti', r + 'ite')
    if (c === 'ire') add(r + 'isco', r + 'isci', r + 'isce', r + 'iscono', r + 'isca', r + 'iscano')
    for (const k of CLITICI) add(r + t + 'r' + k, r + 'i' + k, r + 'endo' + k)
  }
  return F
}

export function formeNome(w: string): string[] {
  if (NOMI_IRREGOLARI[w]) return [NOMI_IRREGOLARI[w]]
  if (w.length < 3 || /[àèéìòù]$/.test(w)) return []
  const b = w.slice(0, -1)
  const b2 = w.slice(0, -2)
  if (/co$/.test(w)) return [b2 + 'chi', b2 + 'ci', b + 'a', b2 + 'che']
  if (/go$/.test(w)) return [b2 + 'ghi', b + 'a', b2 + 'ghe']
  if (/io$/.test(w)) return [b, b + 'a', b + 'e']
  if (/o$/.test(w)) return [b + 'i', b + 'a', b + 'e']
  if (/ca$/.test(w)) return [b2 + 'che', b2 + 'chi']
  if (/ga$/.test(w)) return [b2 + 'ghe', b2 + 'ghi']
  if (/[cg]ia$/.test(w)) return [b2 + 'e', b + 'e']
  if (/a$/.test(w)) return [b + 'e', b + 'i']
  if (/tore$/.test(w)) return [b + 'i', w.slice(0, -3) + 'rice', w.slice(0, -3) + 'rici']
  if (/e$/.test(w)) return [b + 'i']
  return []
}

/** Legge i numeri scritti in lettere: «quattordici», «centoventidue», «duemilaventisei». */
export function numeroItaliano(w: string): number | null {
  if (w.length < 3) return null
  // prova tutte le scomposizioni (centotto = cent + otto, non cento + tto)
  const scomponi = (i: number): number[][] => {
    if (i === w.length) return [[]]
    const out: number[][] = []
    for (const [p, v] of PEZZI_NUMERI) if (w.startsWith(p, i)) for (const resto of scomponi(i + p.length)) out.push([v, ...resto])
    return out
  }
  for (const valori of scomponi(0)) {
    let totale = 0
    let corrente = 0
    for (const v of valori) {
      if (v === -1000) {
        totale += (corrente || 1) * 1000
        corrente = 0
      } else if (v === -100) corrente = (corrente || 1) * 100
      else corrente += v
    }
    const n = totale + corrente
    // le parole semplici (due, tre…) restano dal dizionario
    if ((valori.length >= 2 || n > 10) && n > 0 && n < 1000000) return n
  }
  return null
}

let inverso: Record<string, string[]> | null = null

/**
 * Le forme base possibili di una parola («devo» → dovere, «stelle» → stella), con un'indicazione
 * se è un verbo ('v'). Si tengono solo quelle per cui `esiste` dice sì (es. presenti nel vocabolario).
 */
export function lemmi(w: string, esiste: (lemma: string) => boolean): [string, 'v' | null][] {
  if (!inverso) {
    inverso = {}
    for (const [inf, fs] of Object.entries(VERBI_IRREGOLARI))
      for (const f of fs.split(/\s+/).filter(Boolean)) (inverso[f] ??= []).push(inf === 'posso' ? 'potere' : inf)
    for (const [s, p] of Object.entries(NOMI_IRREGOLARI)) (inverso[p] ??= []).push(s)
  }
  const C: [string, 'v' | null][] = [[w, null]]
  for (const l of inverso[w] ?? []) C.push([l, 'v'])
  let base = w
  for (const k of CLITICI)
    if (w.endsWith(k) && w.length - k.length >= 4) {
      base = w.slice(0, -k.length)
      C.push([base + (/(ar|er|ir)$/.test(base) ? 'e' : ''), 'v'])
      break
    }
  for (const [a, b] of PLURALI_INVERSI) if (w.endsWith(a) && w.length > a.length + 1) C.push([w.slice(0, -a.length) + b, null])
  for (const [cl, fs] of Object.entries(FINALI_VERBO))
    for (const e of fs.split(' '))
      for (const x of [w, base])
        if (x.endsWith(e) && x.length - e.length >= 2) {
          const st = x.slice(0, -e.length)
          C.push([st + cl, 'v'])
          if (cl === 'are' && /[cg]h$/.test(st)) C.push([st.slice(0, -1) + cl, 'v'])
          if (cl === 'are' && /[cg]$/.test(st)) C.push([st + 'iare', 'v'])
        }
  // passati remoti e participi irregolari: sconfisse → sconfiggere, vinto → vincere
  for (const [fin, inf] of REMOTI_IRREGOLARI)
    if (w.endsWith(fin) && w.length - fin.length >= 2) for (const i of inf) C.push([w.slice(0, -fin.length) + i, 'v'])
  const visti = new Set<string>()
  const out: [string, 'v' | null][] = []
  for (const [l, p] of C)
    if (esiste(l) && !visti.has(l)) {
      visti.add(l)
      out.push([l, p])
    }
  return out
}
