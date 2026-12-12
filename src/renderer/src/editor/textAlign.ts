// Allineamento di paragrafi e titoli (sinistra, centro, destra, giustificato).
// Nel Markdown: <p align="center">…</p> (vedi @shared/align). Senza allineamento il paragrafo segue quello generale.
import { Extension } from '@tiptap/core'
import Paragraph from '@tiptap/extension-paragraph'
import Heading from '@tiptap/extension-heading'
import { type Align, isAlign, readAligned, writeAligned } from '@shared/align'

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    textAlign: {
      /** Allinea i paragrafi selezionati; se lo sono già tutti così, torna all'allineamento generale. */
      toggleTextAlign: (align: Align) => ReturnType
      setTextAlign: (align: Align | null) => ReturnType
    }
  }
}

const TYPES = ['paragraph', 'heading']

export const TextAlign = Extension.create({
  name: 'aligned',
  markdownTokenName: 'aligned',

  addGlobalAttributes() {
    return [
      {
        types: TYPES,
        attributes: {
          textAlign: {
            default: null,
            parseHTML: (el) => {
              const v = (el as HTMLElement).getAttribute('align') ?? (el as HTMLElement).style.textAlign
              return isAlign(v) ? v : null
            },
            renderHTML: (attrs) =>
              isAlign(attrs.textAlign) ? { 'data-align': attrs.textAlign, style: `text-align: ${attrs.textAlign}` } : {}
          }
        }
      }
    ]
  },

  addCommands() {
    return {
      setTextAlign:
        (align) =>
        ({ tr, state, dispatch }) => {
          const { from, to } = state.selection
          let changed = false
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (!TYPES.includes(node.type.name)) return true
            if (node.attrs.textAlign !== align) {
              tr.setNodeAttribute(pos, 'textAlign', align)
              changed = true
            }
            return false
          })
          if (changed && dispatch) dispatch(tr)
          return changed
        },
      toggleTextAlign:
        (align) =>
        ({ state, commands }) => {
          const { from, to } = state.selection
          let all = true
          state.doc.nodesBetween(from, to, (node) => {
            if (!TYPES.includes(node.type.name)) return true
            if (node.attrs.textAlign !== align) all = false
            return false
          })
          return commands.setTextAlign(all ? null : align)
        }
    }
  },

  markdownTokenizer: {
    name: 'aligned',
    level: 'block',
    start: (src: string) => {
      const m = /(^|\n)( {0,3}<(?:p|h[1-6]) align=")/.exec(src)
      return m ? m.index + m[1].length : -1
    },
    tokenize: (src, _tokens, lexer) => {
      const a = readAligned(src)
      if (!a) return undefined
      return { type: 'aligned', raw: a.raw, align: a.align, level: a.level, tokens: lexer.inlineTokens(a.inner) }
    }
  },

  parseMarkdown(token, helpers) {
    const content = helpers.parseInline(token.tokens ?? [])
    const textAlign = isAlign(token.align) ? token.align : null
    return token.level
      ? helpers.createNode('heading', { level: token.level, textAlign }, content)
      : helpers.createNode('paragraph', { textAlign }, content)
  }
})

/** Il paragrafo di sempre, che nel Markdown scrive anche l'allineamento. */
export const AlignedParagraph = Paragraph.extend({
  renderMarkdown: (node, h, ctx) => {
    const base = Paragraph.config.renderMarkdown!.call({} as never, node, h, ctx) as string
    return writeAligned(base, node.attrs?.textAlign, 0)
  }
})

/** Il titolo di sempre, che nel Markdown scrive anche l'allineamento. */
export const AlignedHeading = Heading.extend({
  renderMarkdown: (node, h) => {
    const level = node.attrs?.level ? parseInt(node.attrs.level, 10) : 1
    if (!node.content) return ''
    return writeAligned(h.renderChildren(node.content), node.attrs?.textAlign, level)
  }
})
