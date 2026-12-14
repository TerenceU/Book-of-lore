// Parti comuni alle esportazioni del manoscritto (Word e PDF).

import type { Level } from './manuscript'
import { stripAlign } from './align'

export interface ExportNode {
  kind: 'group' | 'scene'
  level?: Level
  name: string
  /** Markdown della scena. */
  body?: string
  children: ExportNode[]
}

export interface ExportOptions {
  /** Frontespizio con il titolo del libro (e l'autore). */
  titlePage: boolean
  author?: string
  /** Titoli delle scene al posto del separatore «* * *». */
  sceneTitles: boolean
}

export const SCENE_BREAK = '* * *'

/** [[Nome|Alias]] → Alias, [[Nome]] → Nome (nel libro non ci sono collegamenti). */
export function stripWikiLinks(md: string): string {
  return md.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, t: string, alias?: string) => alias ?? t.split('/').pop()!)
}

/** Le entità HTML che marked lascia nel testo. */
export const decode = (s: string): string =>
  s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[e]!)

/** Nome di file per l'esportazione. */
export function exportFileName(name: string, ext: 'docx' | 'pdf' = 'docx'): string {
  return (name.replace(/[\\/:*?"<>|]/g, '').trim() || 'Manoscritto') + '.' + ext
}

// ---------------------------------------------------------------------------
// Impaginazione: le stesse scelte valgono per Word e per PDF.

export type PageSize = 'A4' | 'A5'
export type FontChoice = 'garamond' | 'times'
/** Come comincia un capitolo: pagina nuova, titolo a un terzo della pagina, o titolo da solo su una pagina. */
export type ChapterStart = 'newPage' | 'third' | 'ownPage'
/** Numeri di pagina: niente, in basso al centro, o in alto a destra con «Cognome / Titolo / n». */
export type PageNumbers = 'none' | 'footer' | 'header'

export interface ExportLayout {
  font: FontChoice
  /** Corpo del testo in punti. */
  fontSize: number
  /** Interlinea come in Word: 1 = singola, 1.5, 2 = doppia. */
  lineSpacing: number
  /** Rientro della prima riga in cm (non dopo titoli e separatori). */
  indentCm: number
  /** Spazio dopo ogni paragrafo, in punti. */
  paragraphSpacing: number
  align: 'justify' | 'left'
  chapterStart: ChapterStart
  pageSize: PageSize
  /** Margini in millimetri, uguali sui quattro lati. */
  marginMm: number
  pageNumbers: PageNumbers
  /** La riga dentro la scena («---»): '' = una linea sottile, altrimenti il testo o simbolo da mettere al centro. */
  separator: string
}

/** Le scelte pronte per la riga dentro la scena (nella finestra Esporta c'è anche «Altro…»). */
export const SEPARATOR_CHOICES: { value: string; label: string }[] = [
  { value: '', label: 'Linea' },
  { value: '⁂', label: '⁂  asterismo' },
  { value: '❦', label: '❦  fiore (fleuron)' },
  { value: '❧', label: '❧  fiore girato' },
  { value: '☙', label: '☙  fiore a sinistra' },
  { value: '✻', label: '✻  stella' },
  { value: '❖', label: '❖  rombo' },
  { value: '* * *', label: '* * *  asterischi' },
  { value: '~', label: '~  tilde' },
  { value: '§', label: '§  paragrafo' },
  { value: '#', label: '#  (formato editor)' }
]

export interface ExportOptions {
  /** Frontespizio con il titolo del libro (e l'autore). */
  titlePage: boolean
  author?: string
  /** Recapiti per il frontespizio (indirizzo, e-mail, telefono), una riga ciascuno. */
  contacts?: string
  /** Sul frontespizio: «circa N parole · N cartelle». */
  wordCount?: boolean
  /** Titoli delle scene al posto del separatore «* * *». */
  sceneTitles: boolean
  /** Impaginazione; se manca, quella da libro. */
  layout?: ExportLayout
}

export type PresetId = 'libro' | 'editor'

export const PRESETS: Record<PresetId, { label: string; layout: ExportLayout; author: boolean; contacts: boolean; wordCount: boolean }> = {
  /** Da leggere: Garamond giustificato, come un libro stampato. */
  libro: {
    label: 'Libro',
    author: true,
    contacts: false,
    wordCount: false,
    layout: {
      font: 'garamond',
      fontSize: 12,
      lineSpacing: 1.15,
      indentCm: 0.6,
      paragraphSpacing: 0,
      align: 'justify',
      chapterStart: 'newPage',
      pageSize: 'A4',
      marginMm: 25,
      pageNumbers: 'footer',
      separator: '⁂'
    }
  },
  /**
   * Per mandare il testo a un editore o a un agente (formato standard del manoscritto):
   * Times New Roman 12, interlinea doppia, margini di 2,5 cm, rientro di 1,25 cm, allineato a sinistra,
   * capitoli a un terzo di pagina nuova, «Cognome / Titolo / pagina» in alto, frontespizio con recapiti e numero di parole.
   */
  editor: {
    label: 'Per editor',
    author: true,
    contacts: true,
    wordCount: true,
    layout: {
      font: 'times',
      fontSize: 12,
      lineSpacing: 2,
      indentCm: 1.25,
      paragraphSpacing: 0,
      align: 'left',
      chapterStart: 'third',
      pageSize: 'A4',
      marginMm: 25,
      pageNumbers: 'header',
      separator: '#'
    }
  }
}

export const DEFAULT_LAYOUT = PRESETS.libro.layout

/** Margini consigliati per ogni formato, in mm. */
export const DEFAULT_MARGIN: Record<PageSize, number> = { A4: 25, A5: 18 }

/** Larghezza e altezza della pagina in mm. */
export const PAGE_MM: Record<PageSize, { width: number; height: number }> = {
  A4: { width: 210, height: 297 },
  A5: { width: 148, height: 210 }
}

/** Il nome del carattere come lo conosce Word. */
export const WORD_FONT: Record<FontChoice, string> = { garamond: 'Garamond', times: 'Times New Roman' }

/** L'impaginazione con valori sensati anche se arriva da un salvataggio vecchio o incompleto. */
export function normalizeLayout(l: Partial<ExportLayout> | undefined): ExportLayout {
  const v = { ...DEFAULT_LAYOUT, ...l }
  const clamp = (n: number, lo: number, hi: number, d: number): number => (Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d)
  return {
    ...v,
    fontSize: clamp(v.fontSize, 6, 30, DEFAULT_LAYOUT.fontSize),
    lineSpacing: clamp(v.lineSpacing, 0.8, 3, DEFAULT_LAYOUT.lineSpacing),
    indentCm: clamp(v.indentCm, 0, 5, DEFAULT_LAYOUT.indentCm),
    paragraphSpacing: clamp(v.paragraphSpacing, 0, 48, 0),
    marginMm: clamp(v.marginMm, 5, 60, DEFAULT_MARGIN[v.pageSize] ?? 25),
    separator: typeof v.separator === 'string' ? v.separator.trim().slice(0, 20) : DEFAULT_LAYOUT.separator
  }
}

/** Il testo semplice di un pezzo di Markdown (per contare parole e battute). */
function plainText(md: string): string {
  return stripAlign(stripWikiLinks(md))
    .replace(/^\s*(#{1,6}|>|[-*+]|\d+\.)\s+/gm, '')
    .replace(/[*_~`]/g, '')
    .replace(/^\s*-{3,}\s*$/gm, '')
}

/** Parole e cartelle editoriali (1800 battute, spazi compresi) di tutto il testo. */
export function measure(root: ExportNode): { words: number; pages: number } {
  let words = 0
  let chars = 0
  const walk = (n: ExportNode): void => {
    if (n.kind === 'scene' && n.body) {
      const t = plainText(n.body)
      words += t.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
      chars += t.replace(/\s+/g, ' ').trim().length
    }
    n.children.forEach(walk)
  }
  walk(root)
  return { words, pages: Math.ceil(chars / 1800) }
}

/** «circa 112.500 parole · 380 cartelle»: arrotondato come si usa (alle centinaia). */
export function wordCountLine(root: ExportNode): string {
  const { words, pages } = measure(root)
  const round = words < 1000 ? words : Math.round(words / 100) * 100
  return `circa ${round.toLocaleString('it-IT')} parole · ${pages.toLocaleString('it-IT')} cartell${pages === 1 ? 'a' : 'e'}`
}

/** Il cognome per l'intestazione (ultima parola del nome). */
export const surname = (author: string | undefined): string => (author ?? '').trim().split(/\s+/).pop() ?? ''
