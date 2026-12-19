// Il passo 1 di Come funziona come dati: quali lingue di partenza ci sono, che ruolo hanno (inizio, metà, fine) per
// tutte le parole o per un gruppo di parole, con che percentuale, e i gruppi di parole con lingue diverse.
import type { Lingua } from '@shared/lingue/lingua'
import type { Fusione, GruppoCampi, Ruolo } from '@shared/lingue/fusione'
import type { Sorgente } from '@shared/lingue/sorgenti'
import { CAMPI_WN, etichettaCampo, fontiPerForgia, suggerimentoCampo, type Vocabolario } from '@shared/lingue/generatore'

export const RUOLI: { k: Ruolo; nome: string }[] = [
  { k: 'radice', nome: 'Inizio' },
  { k: 'mezzo', nome: 'Metà' },
  { k: 'mescola', nome: 'Fine' }
]

/** Il gruppo che vale per tutte le parole (quello «per tutto il resto»). */
export const indiceBase = (f: Fusione): number => {
  const i = f.gruppiCampi.findIndex((g) => g.nome === f.gruppoPredefinito)
  return i >= 0 ? i : 0
}

export const lingueNelRuolo = (g: GruppoCampi, r: Ruolo): string[] => (r === 'radice' ? g.radice : r === 'mescola' ? g.mescola : (g.mezzo ?? []))

/** Percentuali uguali che fanno 100 (il resto va alle prime). */
export function parti(n: number): number[] {
  const b = Math.floor(100 / n)
  return Array.from({ length: n }, (_, i) => b + (i < 100 - b * n ? 1 : 0))
}

/** Mette o toglie una lingua in un ruolo; con due o più lingue nel ruolo le percentuali si rifanno uguali. */
export function cambiaRuolo(g: GruppoCampi, codice: string, r: Ruolo, si: boolean): GruppoCampi {
  const prima = lingueNelRuolo(g, r)
  if (prima.includes(codice) === si) return g
  const dopo = si ? [...prima, codice] : prima.filter((c) => c !== codice)
  const pesi = { ...(g.pesi ?? {}) }
  if (dopo.length > 1) {
    const p = parti(dopo.length)
    pesi[r] = Object.fromEntries(dopo.map((c, i) => [c, p[i]]))
  } else delete pesi[r]
  const n: GruppoCampi = { ...g, pesi: Object.keys(pesi).length ? pesi : undefined }
  if (r === 'radice') n.radice = dopo
  else if (r === 'mescola') n.mescola = dopo
  else n.mezzo = dopo.length ? dopo : undefined
  if (!n.pesi) delete n.pesi
  if (!n.mezzo) delete n.mezzo
  return n
}

/**
 * La percentuale di una lingua in un ruolo, solo se nel ruolo ci sono almeno due lingue (null altrimenti);
 * '' se il ruolo non ha percentuali (vale l'ordine: la prima lingua che ha la parola).
 */
export function pesoDi(g: GruppoCampi, r: Ruolo, codice: string): number | '' | null {
  const l = lingueNelRuolo(g, r)
  if (l.length < 2 || !l.includes(codice)) return null
  const p = g.pesi?.[r]
  return p ? (p[codice] ?? 0) : ''
}

/** Cambia una percentuale; se il ruolo non ne aveva, le altre lingue si dividono il resto in parti uguali. */
export function cambiaPeso(g: GruppoCampi, r: Ruolo, codice: string, v: number): GruppoCampi {
  const l = lingueNelRuolo(g, r)
  const altre = l.filter((c) => c !== codice)
  const resto = parti(altre.length).map((x) => Math.round((x * (100 - v)) / 100))
  const attuali = g.pesi?.[r] ?? Object.fromEntries(altre.map((c, i) => [c, resto[i]]))
  return { ...g, pesi: { ...(g.pesi ?? {}), [r]: { ...attuali, [codice]: v } } }
}

/** Aggiunge una lingua di partenza. */
export const aggiungiLingua = (l: Lingua, so: Sorgente): Lingua => ({ ...l, sorgenti: [...(l.sorgenti ?? []), so] })

/** Toglie una lingua di partenza: anche dai ruoli di tutti i gruppi e dalle lettere scelte. */
export function togliLingua(l: Lingua, codice: string): Lingua {
  const sorgenti = (l.sorgenti ?? []).filter((s) => s.codice !== codice)
  if (!l.fusione) return { ...l, sorgenti }
  const f = l.fusione
  const gruppiCampi = f.gruppiCampi.map((g) => RUOLI.reduce((x, r) => cambiaRuolo(x, codice, r.k, false), g))
  const pezzi = f.pezzi ? Object.fromEntries(Object.entries(f.pezzi).filter(([c]) => c !== codice)) : undefined
  const fusione: Fusione = { ...f, gruppiCampi, pezzi: pezzi && Object.keys(pezzi).length ? pezzi : undefined }
  if (!fusione.pezzi) delete fusione.pezzi
  return { ...l, sorgenti, fusione }
}

/** Un codice nuovo per una lingua aggiunta a mano (due lettere dal nome, se libere). */
export function codiceNuovo(nome: string, sorgenti: Sorgente[]): string {
  let codice = nome
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^a-z]/g, '')
    .slice(0, 2)
  let n = 1
  while (!codice || sorgenti.some((s) => s.codice === codice)) codice = (codice || 'x').slice(0, 1) + ++n
  return codice
}

/** Il gruppo (fuori da quello di tutte le parole) in cui sta già un tipo di parole. */
export function gruppoDelCampo(f: Fusione, campo: string): string | null {
  const base = indiceBase(f)
  const g = f.gruppiCampi.find((x, i) => i !== base && x.campi.includes(campo))
  return g ? g.nome : null
}

/** Un gruppo nuovo con questi tipi di parole: parte con le lingue di tutte le parole; i tipi lasciano gli altri gruppi. */
export function creaGruppo(f: Fusione, campi: string[]): Fusione {
  const base = f.gruppiCampi[indiceBase(f)]
  const nomi = campi.map((c) => etichettaCampo(c).replace(/ \(.*\)$/, ''))
  let nome = nomi.slice(0, 3).join(', ') + (nomi.length > 3 ? '…' : '')
  nome = nome.charAt(0).toUpperCase() + nome.slice(1)
  while (f.gruppiCampi.some((g) => g.nome === nome)) nome += ' (2)'
  const nuovo: GruppoCampi = { ...structuredClone(base), nome, campi: [...campi] }
  const gruppiCampi = f.gruppiCampi.map((g) => (g.campi.some((c) => campi.includes(c)) ? { ...g, campi: g.campi.filter((c) => !campi.includes(c)) } : g))
  return { ...f, gruppiCampi: [...gruppiCampi, nuovo] }
}

/** Toglie un gruppo di parole: le sue parole tornano a seguire le lingue di tutte le parole. */
export function togliGruppo(f: Fusione, i: number): Fusione {
  if (i === indiceBase(f)) return f
  return { ...f, gruppiCampi: f.gruppiCampi.filter((_, j) => j !== i) }
}

/** Cerca i tipi di parole: per nome o esempi, e se è una parola italiana anche il tipo a cui appartiene (per primo). */
export function cercaGruppi(q: string, voc: Vocabolario | null): { campo: string; nome: string; perche?: string }[] {
  const t = q.trim().toLowerCase()
  if (!t) return []
  const out: { campo: string; nome: string; perche?: string }[] = []
  const p = fontiPerForgia(voc, t)
  if (p && CAMPI_WN[p.lex] !== undefined) out.push({ campo: p.lex, nome: etichettaCampo(p.lex), perche: `«${t}» è qui` })
  else if (p?.lex === 'grammatica') out.push({ campo: 'grammatica', nome: 'parole grammaticali', perche: `«${t}» è qui` })
  const tutti = [...Object.keys(CAMPI_WN), 'grammatica']
  for (const c of tutti) {
    if (out.some((x) => x.campo === c)) continue
    const nome = c === 'grammatica' ? 'parole grammaticali' : etichettaCampo(c)
    if (nome.toLowerCase().includes(t) || (suggerimentoCampo(c) ?? '').toLowerCase().includes(t)) out.push({ campo: c, nome })
  }
  return out.slice(0, 12)
}

/** Il nome di un tipo di parole, e qualche esempio. */
export const nomeCampo = (c: string): string => (c === 'grammatica' ? 'parole grammaticali' : etichettaCampo(c))
