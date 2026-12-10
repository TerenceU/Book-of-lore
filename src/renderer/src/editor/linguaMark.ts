// Testo in una lingua inventata: un segno sul testo (come il corsivo) con il nome della lingua e l'italiano.
// Nel Markdown diventa <span data-lingua="…" title="…">…</span> (vedi @shared/lingue/segno).
import { Mark, mergeAttributes } from '@tiptap/core'
import { APERTURA_SEGNO, CHIUSURA_SEGNO, SEGNO_INIZIO, aperturaSegno, leggiSegno } from '@shared/lingue/segno'

export interface LinguaAttrs {
  lingua: string
  it: string | null
}

/** Una tinta fissa per ogni nome di lingua. */
export function tinta(nome: string): number {
  let h = 0
  for (const c of nome.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) % 360
  return h
}

export const LinguaMark = Mark.create({
  name: 'lingua',
  // scrivendo subito dopo, il testo nuovo non è più nella lingua
  inclusive: false,
  // due lingue diverse non si sovrappongono
  excludes: 'lingua',

  addAttributes() {
    return {
      lingua: { default: '' },
      it: { default: null }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-lingua]',
        getAttrs: (el) => ({
          lingua: (el as HTMLElement).dataset.lingua ?? '',
          it: (el as HTMLElement).dataset.it || null
        })
      }
    ]
  },

  renderHTML({ mark, HTMLAttributes }) {
    const a = mark.attrs as LinguaAttrs
    return [
      'span',
      mergeAttributes(HTMLAttributes, {
        'data-lingua': a.lingua,
        'data-it': a.it ?? '',
        class: 'lingua-testo',
        title: a.it ? `${a.lingua}: ${a.it}` : a.lingua,
        // ogni lingua ha il suo colore
        style: `--lingua-hue: ${tinta(a.lingua)}`
      }),
      0
    ]
  },

  markdownTokenizer: {
    name: 'lingua',
    level: 'inline',
    start: (src: string) => src.indexOf(APERTURA_SEGNO),
    tokenize: (src, _tokens, lexer) => {
      const m = SEGNO_INIZIO.exec(src)
      if (!m) return undefined
      const s = leggiSegno(m)
      return { type: 'lingua', raw: m[0], lingua: s.lingua, it: s.it ?? null, tokens: lexer.inlineTokens(s.testo) }
    }
  },

  parseMarkdown(token, helpers) {
    return helpers.applyMark('lingua', helpers.parseInline(token.tokens ?? []), { lingua: token.lingua, it: token.it ?? null })
  },

  renderMarkdown(node, helpers) {
    const a = (node.attrs ?? {}) as LinguaAttrs
    return aperturaSegno({ lingua: a.lingua, it: a.it ?? undefined }) + helpers.renderChildren(node) + CHIUSURA_SEGNO
  }
})
