import { InputRule, Node, nodePasteRule } from '@tiptap/core'
import { formatWikiLink } from '@shared/links'

export interface WikiLinkOptions {
  /** Apre la scheda collegata. */
  onOpen: (target: string, newTab: boolean) => void
  /** La destinazione esiste? (per colorare i collegamenti rotti) */
  exists: (target: string) => boolean
}

const LINK_AT_START = /^\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]/
const LINK_AT_END = /\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]$/

/** Collegamento [[Nome|testo]] come nodo atomico: si legge e si scrive identico in Markdown. */
export const WikiLink = Node.create<WikiLinkOptions>({
  name: 'wikiLink',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,

  addOptions() {
    return { onOpen: () => {}, exists: () => true }
  },

  addAttributes() {
    return {
      target: { default: '' },
      heading: { default: null },
      alias: { default: null }
    }
  },

  parseHTML() {
    return [
      {
        tag: 'span[data-wikilink]',
        getAttrs: (el) => ({
          target: (el as HTMLElement).dataset.target ?? '',
          heading: (el as HTMLElement).dataset.heading || null,
          alias: (el as HTMLElement).dataset.alias || null
        })
      }
    ]
  },

  renderHTML({ node }) {
    const a = node.attrs as { target: string; heading: string | null; alias: string | null }
    return [
      'span',
      {
        'data-wikilink': '',
        'data-target': a.target,
        'data-heading': a.heading ?? '',
        'data-alias': a.alias ?? '',
        class: 'wikilink'
      },
      a.alias || a.target
    ]
  },

  renderText({ node }) {
    return node.attrs.alias || node.attrs.target
  },

  addNodeView() {
    return ({ node }) => {
      const a = node.attrs as { target: string; heading: string | null; alias: string | null }
      const dom = document.createElement('span')
      dom.className = 'wikilink' + (this.options.exists(a.target) ? '' : ' missing')
      dom.textContent = a.alias || a.target
      dom.title = this.options.exists(a.target) ? a.target : `${a.target} (scheda inesistente)`
      dom.dataset.wikilink = ''
      dom.addEventListener('mousedown', (e) => {
        if (e.button === 1) e.preventDefault()
      })
      dom.addEventListener('click', (e) => {
        e.preventDefault()
        this.options.onOpen(a.target, e.ctrlKey || e.metaKey)
      })
      dom.addEventListener('auxclick', (e) => {
        if (e.button === 1) this.options.onOpen(a.target, true)
      })
      return { dom }
    }
  },

  markdownTokenizer: {
    name: 'wikiLink',
    level: 'inline',
    start: (src: string) => src.indexOf('[['),
    tokenize: (src: string) => {
      const m = LINK_AT_START.exec(src)
      if (!m) return undefined
      return {
        type: 'wikiLink',
        raw: m[0],
        target: m[1].trim(),
        heading: m[2]?.slice(1).trim() || null,
        alias: m[3]?.slice(1).trim() || null
      }
    }
  },

  parseMarkdown(token, helpers) {
    const t = token as unknown as { target: string; heading: string | null; alias: string | null }
    return helpers.createNode('wikiLink', { target: t.target, heading: t.heading, alias: t.alias })
  },

  renderMarkdown(node) {
    const a = node.attrs as { target: string; heading: string | null; alias: string | null }
    return formatWikiLink({ target: a.target, heading: a.heading ?? undefined, alias: a.alias ?? undefined })
  },

  addKeyboardShortcuts() {
    return {
      // come in Obsidian: cancellando la fine di un collegamento lo si riapre come testo da modificare
      Backspace: ({ editor }) => {
        const { selection } = editor.state
        if (!selection.empty) return false
        const before = selection.$from.nodeBefore
        if (!before || before.type !== this.type) return false
        const a = before.attrs as { target: string; heading: string | null; alias: string | null }
        const text = `[[${a.target}${a.heading ? '#' + a.heading : ''}${a.alias ? '|' + a.alias : ''}`
        const to = selection.from
        return editor
          .chain()
          .insertContentAt({ from: to - before.nodeSize, to }, { type: 'text', text })
          .run()
      }
    }
  },

  addPasteRules() {
    return [
      nodePasteRule({
        find: /\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]/g,
        type: this.type,
        getAttributes: (match) => ({
          target: match[1].trim(),
          heading: match[2]?.slice(1).trim() || null,
          alias: match[3]?.slice(1).trim() || null
        })
      })
    ]
  },

  addInputRules() {
    return [
      new InputRule({
        find: LINK_AT_END,
        handler: ({ state, range, match }) => {
          const node = this.type.create({
            target: match[1].trim(),
            heading: match[2]?.slice(1).trim() || null,
            alias: match[3]?.slice(1).trim() || null
          })
          state.tr.replaceWith(range.from, range.to, node)
        }
      })
    ]
  }
})
