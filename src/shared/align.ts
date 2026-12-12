// Allineamento dei paragrafi e dei titoli. Il Markdown non lo prevede: nel file un paragrafo allineato
// diventa un tag HTML con dentro il Markdown di sempre (anche Obsidian lo mostra allineato):
//   <p align="center">La pelle con le *crepe*.</p>
//   <h2 align="right">Capitolo primo</h2>
// Senza tag il paragrafo segue l'impostazione generale (giustificato o a sinistra nell'esportazione).

import { Marked, type Token, type TokenizerExtension } from 'marked'

export type Align = 'left' | 'center' | 'right' | 'justify'
export const ALIGNS: readonly Align[] = ['left', 'center', 'right', 'justify']

/** Un blocco allineato all'inizio del testo: [tutto, tag, allineamento, contenuto]. Non attraversa righe vuote. */
export const ALIGN_BLOCK = /^ {0,3}<(p|h[1-6]) align="(left|center|right|justify)">((?:(?!\n[ \t]*\n)[\s\S])*?)<\/\1>[ \t]*(?:\n|$)/
const ALIGN_ALL = / {0,3}<(p|h[1-6]) align="(?:left|center|right|justify)">((?:(?!\n[ \t]*\n)[\s\S])*?)<\/\1>/g

export function isAlign(v: unknown): v is Align {
  return typeof v === 'string' && (ALIGNS as readonly string[]).includes(v)
}

/** Il Markdown di un paragrafo (level 0) o di un titolo (level 1–6) col suo allineamento. */
export function writeAligned(inner: string, align: Align | null | undefined, level = 0): string {
  if (!align || !inner.trim()) return level ? `${'#'.repeat(level)} ${inner}` : inner
  const tag = level ? `h${level}` : 'p'
  return `<${tag} align="${align}">${inner}</${tag}>`
}

/** Toglie i tag di allineamento lasciando il Markdown (i titoli tornano «## …»), per contare, cercare o esportare. */
export function stripAlign(md: string): string {
  return md.replace(ALIGN_ALL, (_, tag: string, inner: string) => (tag === 'p' ? inner : `${'#'.repeat(Number(tag[1]))} ${inner}`))
}

/** Il blocco allineato letto da `src`, o null. */
export function readAligned(src: string): { raw: string; align: Align; level: number; inner: string } | null {
  const m = ALIGN_BLOCK.exec(src)
  if (!m) return null
  return { raw: m[0], align: m[2] as Align, level: m[1] === 'p' ? 0 : Number(m[1][1]), inner: m[3] }
}

/** Per marked: il blocco allineato diventa un normale token paragraph/heading con in più `align`. */
const alignTokenizer: TokenizerExtension = {
  name: 'aligned',
  level: 'block',
  start: (src) => {
    // solo a inizio riga: un «<p align=» in mezzo al testo resta testo
    const m = /(^|\n)( {0,3}<(?:p|h[1-6]) align=")/.exec(src)
    return m ? m.index + m[1].length : undefined
  },
  tokenizer(src) {
    const a = readAligned(src)
    if (!a) return undefined
    const tokens = this.lexer.inlineTokens(a.inner)
    return (
      a.level
        ? { type: 'heading', raw: a.raw, depth: a.level, text: a.inner, tokens, align: a.align }
        : { type: 'paragraph', raw: a.raw, text: a.inner, tokens, align: a.align }
    ) as Token
  }
}

const markedAligned = new Marked({ gfm: true })
markedAligned.use({ extensions: [alignTokenizer] })

/** Come marked.lexer, ma i paragrafi e titoli allineati arrivano con `align`. */
export function lexAligned(md: string): Token[] {
  return markedAligned.lexer(md)
}

/** L'allineamento di un token di marked (se ce l'ha). */
export function tokenAlign(t: Token): Align | null {
  const a = (t as { align?: unknown }).align
  return isAlign(a) ? a : null
}
