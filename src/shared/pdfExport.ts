// Esportazione del manoscritto in PDF, impaginato come il documento Word: libro → atti → capitoli → scene.
// Qui si prepara solo la descrizione del documento per pdfmake; il PDF lo fanno pdfRender (app) o i test (Node).

import type { Token, Tokens } from 'marked'
import { togliSegni } from './lingue/segno'
import { lexAligned, tokenAlign } from './align'
import { ORNAMENTS } from './ornaments'
import type { Content, ContentText, Style, TDocumentDefinitions } from 'pdfmake/interfaces'
import {
  type ExportLayout,
  type ExportNode,
  type ExportOptions,
  type FontChoice,
  PAGE_MM,
  SCENE_BREAK,
  decode,
  normalizeLayout,
  stripWikiLinks,
  surname,
  wordCountLine
} from './exportCommon'

/** Nomi delle famiglie di caratteri che pdfmake deve conoscere: EB Garamond (incluso) e Times (dei caratteri standard del PDF). */
export const PDF_FONTS: Record<FontChoice, string> = { garamond: 'Garamond', times: 'Times' }

/**
 * Quanto è alta una riga «singola» di Word rispetto alla riga che misura pdfmake.
 * EB Garamond: uguale (1,3 em). Times standard del PDF: pdfmake conta 0,9 em, Word 1,15 em.
 */
const LINE_FACTOR: Record<FontChoice, number> = { garamond: 1, times: 1.15 / 0.9 }

const PT_PER_MM = 72 / 25.4
const PT_PER_CM = 72 / 2.54

type Inline = ContentText['text']
type RunStyle = Pick<Style, 'bold' | 'italics' | 'decoration'>

/** Testo con grassetto, corsivo e barrato da un elenco di token in linea di marked. */
function runs(tokens: Token[] | undefined, style: RunStyle = {}): ContentText[] {
  const out: ContentText[] = []
  const push = (text: string): void => {
    out.push({ text, ...style })
  }
  for (const t of tokens ?? []) {
    switch (t.type) {
      case 'strong':
        out.push(...runs((t as Tokens.Strong).tokens, { ...style, bold: true }))
        break
      case 'em':
        out.push(...runs((t as Tokens.Em).tokens, { ...style, italics: true }))
        break
      case 'del':
        out.push(...runs((t as Tokens.Del).tokens, { ...style, decoration: 'lineThrough' }))
        break
      case 'link':
        out.push(...runs((t as Tokens.Link).tokens, style))
        break
      case 'codespan':
        push((t as Tokens.Codespan).text)
        break
      case 'br':
        push('\n')
        break
      case 'text':
        if ((t as Tokens.Text).tokens?.length) out.push(...runs((t as Tokens.Text).tokens, style))
        else push(decode((t as Tokens.Text).text))
        break
      case 'escape':
      case 'html':
        push(decode((t as Tokens.Escape).text ?? t.raw))
        break
      case 'image':
        break
      default:
        if ('text' in t && typeof t.text === 'string') push(decode(t.text))
    }
  }
  return out
}

interface Geometry {
  layout: ExportLayout
  /** Larghezza e altezza dello spazio di testo, in punti. */
  width: number
  height: number
  /** Margine in punti. */
  margin: number
}

function geometry(layout: ExportLayout): Geometry {
  const page = PAGE_MM[layout.pageSize]
  const margin = layout.marginMm * PT_PER_MM
  return { layout, margin, width: page.width * PT_PER_MM - 2 * margin, height: page.height * PT_PER_MM - 2 * margin }
}

/**
 * Gli ornamenti di un separatore come figura SVG (i caratteri del PDF non li hanno), alta circa quanto il testo;
 * null se il separatore contiene anche altro (allora si scrive come testo).
 */
export function ornamentSvg(text: string, fontSize: number): { svg: string; width: number } | null {
  const chars = [...text]
  if (!chars.some((c) => c in ORNAMENTS) || chars.some((c) => !(c in ORNAMENTS) && c.trim())) return null
  const SPACE = 350
  const GAP = 80
  const glyphs = chars.filter((c) => c in ORNAMENTS).map((c) => ORNAMENTS[c])
  const top = Math.max(...glyphs.map((o) => o.top))
  const bottom = Math.min(...glyphs.map((o) => o.bottom))
  let x = 0
  const paths: string[] = []
  for (const c of chars) {
    const o = ORNAMENTS[c]
    if (!o) {
      x += SPACE
      continue
    }
    if (paths.length) x += GAP
    paths.push(`<path transform="translate(${x} ${top})" d="${o.d}"/>`)
    x += o.width
  }
  const h = top - bottom
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x} ${h}" width="${x}" height="${h}">${paths.join('')}</svg>`
  return { svg, width: (x * fontSize * 1.1) / 1000 }
}

/** La riga dentro la scena («---»): una linea sottile larga quanto il testo, o il simbolo scelto al centro. */
function separatorPdf(g: Geometry): Content {
  const l = g.layout
  if (!l.separator)
    return {
      canvas: [{ type: 'line', x1: 0, y1: 0, x2: g.width, y2: 0, lineWidth: 0.5 }],
      margin: [0, l.fontSize * 0.5, 0, l.fontSize * 1.1]
    }
  const margin: [number, number, number, number] = [0, l.fontSize, 0, l.fontSize]
  const art = ornamentSvg(l.separator, l.fontSize)
  if (art) return { svg: art.svg, width: art.width, alignment: 'center', margin, unbreakable: true }
  return { text: l.separator, alignment: 'center', margin, leadingIndent: 0 }
}

/** Blocchi PDF dal Markdown di una scena. `headingBase` è il livello di titolo da usare per i # dentro la scena. */
export function markdownToPdf(md: string, g: Geometry, headingBase = 2): Content[] {
  const l = g.layout
  const out: Content[] = []
  const indentPt = l.indentCm * PT_PER_CM
  const after = l.paragraphSpacing
  /** Il primo paragrafo dopo un titolo o un separatore non ha il rientro. */
  let indent = false
  const blocks = (tokens: Token[], quote = false): void => {
    for (const t of tokens) {
      switch (t.type) {
        case 'paragraph': {
          const a = tokenAlign(t)
          // centrato o a destra: niente rientro della prima riga
          const centred = a === 'center' || a === 'right'
          out.push({
            text: runs((t as Tokens.Paragraph).tokens, quote ? { italics: true } : {}) as Inline,
            leadingIndent: indent && !quote && !centred ? indentPt : 0,
            margin: quote ? [PT_PER_CM, 0, PT_PER_CM, after] : after ? [0, 0, 0, after] : undefined,
            ...(a ? { alignment: a } : {})
          })
          indent = true
          break
        }
        case 'heading': {
          const h = t as Tokens.Heading
          const hd = heading(runs(h.tokens) as Inline, headingBase + h.depth - 1)
          const a = tokenAlign(t)
          out.push(a ? { ...hd, alignment: a } : hd)
          indent = false
          break
        }
        case 'hr':
          out.push(separatorPdf(g))
          indent = false
          break
        case 'blockquote':
          blocks((t as Tokens.Blockquote).tokens, true)
          break
        case 'list': {
          const list = t as Tokens.List
          const items = list.items.map(
            (it) =>
              ({
                text: it.tokens.flatMap((x) =>
                  x.type === 'text' || x.type === 'paragraph' ? runs((x as Tokens.Text).tokens ?? [x]) : []
                ) as Inline,
                alignment: 'left'
              }) as ContentText
          )
          const margin: [number, number, number, number] = [l.fontSize, 0, 0, after]
          out.push(list.ordered ? { ol: items, margin } : { ul: items, margin })
          indent = false
          break
        }
        case 'code':
          out.push({ text: (t as Tokens.Code).text, alignment: 'left', preserveLeadingSpaces: true, fontSize: l.fontSize * 0.85 })
          indent = false
          break
        case 'space':
          break
        default:
          if ('text' in t && typeof t.text === 'string' && t.text.trim()) {
            out.push({ text: decode(t.text), leadingIndent: indent ? indentPt : 0 })
            indent = true
          }
      }
    }
  }
  // il testo nelle lingue inventate esce in corsivo
  blocks(lexAligned(togliSegni(stripWikiLinks(md), true)))
  return out
}

/** Un titolo: stile h0…h3, tenuto attaccato al testo che segue. */
function heading(text: Inline, depth: number): ContentText {
  const d = Math.max(0, Math.min(3, depth))
  return { text, style: `h${d}`, headlineLevel: d + 1 }
}

/** Il frontespizio. */
function titlePage(root: ExportNode, opts: ExportOptions, g: Geometry): Content[] {
  const out: Content[] = []
  const contacts = (opts.contacts ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const top = contacts.length > 0 || !!opts.wordCount
  let used = 0
  if (top) {
    // in alto: nome e recapiti a sinistra, lunghezza a destra (formato standard del manoscritto)
    const left = [opts.author, ...contacts].filter((s): s is string => !!s)
    out.push({
      columns: [
        { stack: left.map((text) => ({ text })), alignment: 'left' },
        { text: opts.wordCount ? wordCountLine(root) : '', alignment: 'right' }
      ],
      lineHeight: 1.15 * LINE_FACTOR[g.layout.font]
    })
    used = Math.max(left.length, 1) * g.layout.fontSize * 1.35
  }
  out.push({ text: root.name, style: 'title', margin: [0, Math.max(0, g.height * 0.33 - used), 0, 0] })
  if (opts.author) out.push({ text: top ? `di ${opts.author}` : opts.author, style: 'subtitle' })
  return out
}

/** Tutto il contenuto, in ordine: frontespizio, titoli delle parti e testo delle scene. */
function contentOf(root: ExportNode, opts: ExportOptions, g: Geometry): Content[] {
  const l = g.layout
  const out: Content[] = []
  /** Il prossimo blocco comincia su una pagina nuova (dopo un titolo che occupa la sua pagina). */
  let breakNext = false
  const emit = (nodes: Content[]): void => {
    if (breakNext && nodes.length) {
      const first = nodes[0]
      if (typeof first === 'object' && first !== null && !Array.isArray(first)) (first as ContentText).pageBreak = 'before'
      breakNext = false
    }
    out.push(...nodes)
  }
  const chapter = (name: string, depth: number): void => {
    const h = heading(name, depth)
    if (out.length > 0) h.pageBreak = 'before'
    if (l.chapterStart !== 'newPage') h.margin = [0, g.height / 3, 0, (h.margin as number[] | undefined)?.[3] ?? l.fontSize * 1.5]
    out.push(h)
    if (l.chapterStart === 'ownPage') breakNext = true
  }

  const walk = (n: ExportNode, depth: number): void => {
    let scenesSoFar = 0
    for (const c of n.children) {
      if (c.kind === 'group') {
        // atti e capitoli (i primi due livelli) cominciano su una pagina nuova
        if (depth <= 1) chapter(c.name, depth)
        else emit([heading(c.name, depth)])
        walk(c, depth + 1)
        continue
      }
      if (opts.sceneTitles) emit([heading(c.name, depth)])
      else if (scenesSoFar > 0) emit([{ text: SCENE_BREAK, alignment: 'center', margin: [0, l.fontSize, 0, l.fontSize] }])
      emit(markdownToPdf(c.body ?? '', g, depth + 1))
      scenesSoFar++
    }
  }

  if (root.kind === 'scene') return markdownToPdf(root.body ?? '', g, 1)
  if (root.level === 'libro') {
    if (opts.titlePage) out.push(...titlePage(root, opts, g))
    walk(root, 0)
    return out
  }
  // un atto o un capitolo da solo: il suo nome in cima
  chapter(root.name, 0)
  walk(root, 1)
  return out
}

/** La descrizione del documento per pdfmake. */
export function buildPdfDefinition(root: ExportNode, opts: ExportOptions): TDocumentDefinitions {
  const l = normalizeLayout(opts.layout)
  const g = geometry(l)
  const size = l.fontSize
  const k = size / 12
  const lf = LINE_FACTOR[l.font]
  const hasTitlePage = root.kind === 'group' && root.level === 'libro' && opts.titlePage
  const titleStyle = (fontSize: number, before: number, after: number): Style => ({
    fontSize: fontSize * k,
    alignment: 'center',
    margin: [0, before * k, 0, after * k],
    lineHeight: lf
  })
  const headerPrefix = [surname(opts.author), root.name].filter(Boolean).join(' / ') + ' / '
  return {
    info: { title: root.name, author: opts.author || undefined, creator: 'Book Of Lore', producer: 'Book Of Lore' },
    pageSize: l.pageSize,
    pageMargins: [g.margin, g.margin, g.margin, g.margin],
    defaultStyle: { font: PDF_FONTS[l.font], fontSize: size, lineHeight: l.lineSpacing * lf, alignment: l.align },
    styles: {
      title: titleStyle(32, 0, 0),
      subtitle: titleStyle(14, 24, 0),
      h0: titleStyle(20, 72, 18),
      h1: titleStyle(16, 48, 18),
      h2: titleStyle(13, 24, 18),
      h3: titleStyle(12, 24, 18)
    },
    header:
      l.pageNumbers === 'header'
        ? (current: number): Content =>
            hasTitlePage && current === 1
              ? ''
              : {
                  text: headerPrefix + current,
                  alignment: 'right',
                  fontSize: size,
                  lineHeight: lf,
                  margin: [g.margin, g.margin * 0.5, g.margin, 0]
                }
        : undefined,
    footer:
      l.pageNumbers === 'footer'
        ? (current: number): Content =>
            hasTitlePage && current === 1
              ? ''
              : { text: String(current), alignment: 'center', fontSize: size * 0.85, lineHeight: lf, margin: [0, g.margin * 0.4, 0, 0] }
        : undefined,
    // un titolo non resta da solo in fondo alla pagina
    pageBreakBefore: (node, q) => !!node.headlineLevel && q.getFollowingNodesOnPage().length === 0,
    content: contentOf(root, opts, g)
  }
}
