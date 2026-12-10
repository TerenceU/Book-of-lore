// Testo scritto in una lingua inventata dentro una scena o una scheda. Nel Markdown è un <span>,
// che anche Obsidian mostra (passando sopra col mouse si legge l'italiano):
//   <span data-lingua="Elfico" title="vieni con me">tuleth ar nin</span>

export interface Segno {
  lingua: string
  /** Il testo italiano da cui è stata fatta la traduzione (per ritradurre o leggerla). */
  it?: string
}

const escAttr = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, ' ')
const unescAttr = (s: string): string =>
  s.replace(/&(amp|quot|lt|gt|#39);/g, (_, e: string) => ({ amp: '&', quot: '"', lt: '<', gt: '>', '#39': "'" })[e]!)

export const APERTURA_SEGNO = '<span data-lingua='
/** Un segno all'inizio del testo: [tutto, lingua, italiano, contenuto]. */
export const SEGNO_INIZIO = /^<span data-lingua="([^"]*)"(?: title="([^"]*)")?>([\s\S]*?)<\/span>/
const SEGNI = /<span data-lingua="([^"]*)"(?: title="([^"]*)")?>([\s\S]*?)<\/span>/g

export function aperturaSegno(s: Segno): string {
  return `<span data-lingua="${escAttr(s.lingua)}"${s.it ? ` title="${escAttr(s.it)}"` : ''}>`
}
export const CHIUSURA_SEGNO = '</span>'

export function scriviSegno(s: Segno, testo: string): string {
  return aperturaSegno(s) + testo + CHIUSURA_SEGNO
}

export function leggiSegno(m: RegExpExecArray | RegExpMatchArray): Segno & { testo: string } {
  const out: Segno & { testo: string } = { lingua: unescAttr(m[1]), testo: m[3] }
  if (m[2]) out.it = unescAttr(m[2])
  return out
}

/** Toglie i segni lasciando il testo (in corsivo se `corsivo`), per esportare, contare o cercare. */
export function togliSegni(md: string, corsivo = false): string {
  return md.replace(SEGNI, (_, _l: string, _it: string, testo: string) => (corsivo && testo.trim() ? `*${testo}*` : testo))
}

/** Tutti i segni di un testo. */
export function trovaSegni(md: string): (Segno & { testo: string })[] {
  return [...md.matchAll(SEGNI)].map(leggiSegno)
}
