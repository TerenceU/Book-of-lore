// Esportazione del manoscritto in Word (.docx): libro → atti → capitoli → scene.
// Il risultato si reimporta uguale: capitoli come titoli, scene separate da «* * *»
// (il frontespizio usa gli stili Titolo e Sottotitolo, che l'importazione salta).

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  IParagraphOptions,
  IRunOptions,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  TextRun
} from 'docx'
import type { Token, Tokens } from 'marked'
import { togliSegni } from './lingue/segno'
import { ORNAMENTS } from './ornaments'
import { SEPARATOR_STYLE } from './manuscript'
import { type Align, lexAligned, tokenAlign } from './align'
import {
  type ExportLayout,
  type ExportNode,
  type ExportOptions,
  PAGE_MM,
  SCENE_BREAK,
  WORD_FONT,
  decode,
  normalizeLayout,
  stripWikiLinks,
  surname,
  wordCountLine
} from './exportCommon'

export { exportFileName, stripWikiLinks } from './exportCommon'
export type { ExportNode, ExportOptions } from './exportCommon'

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4]
/** Twip (ventesimi di punto) per millimetro, per centimetro e per punto. */
const MM = 56.7
const CM = 567
const PT = 20

type Style = Pick<IRunOptions, 'bold' | 'italics' | 'strike' | 'font'>

/** Testo con grassetto, corsivo e barrato da un elenco di token in linea di marked. */
function runs(tokens: Token[] | undefined, style: Style = {}): TextRun[] {
  const out: TextRun[] = []
  for (const t of tokens ?? []) {
    switch (t.type) {
      case 'strong':
        out.push(...runs((t as Tokens.Strong).tokens, { ...style, bold: true }))
        break
      case 'em':
        out.push(...runs((t as Tokens.Em).tokens, { ...style, italics: true }))
        break
      case 'del':
        out.push(...runs((t as Tokens.Del).tokens, { ...style, strike: true }))
        break
      case 'link':
        out.push(...runs((t as Tokens.Link).tokens, style))
        break
      case 'codespan':
        out.push(new TextRun({ ...style, text: (t as Tokens.Codespan).text, font: 'Consolas' }))
        break
      case 'br':
        out.push(new TextRun({ ...style, break: 1 }))
        break
      case 'text':
        if ((t as Tokens.Text).tokens?.length) out.push(...runs((t as Tokens.Text).tokens, style))
        else out.push(new TextRun({ ...style, text: decode((t as Tokens.Text).text) }))
        break
      case 'escape':
      case 'html':
        out.push(new TextRun({ ...style, text: decode((t as Tokens.Escape).text ?? t.raw) }))
        break
      case 'image':
        break
      default:
        if ('text' in t && typeof t.text === 'string') out.push(new TextRun({ ...style, text: decode(t.text) }))
    }
  }
  return out
}

/** Stato condiviso mentre si scrivono i paragrafi. */
interface Ctx {
  layout: ExportLayout
  /** Il prossimo paragrafo comincia su una pagina nuova (dopo un titolo di capitolo che occupa la sua pagina). */
  breakNext: boolean
}

/** Consuma la richiesta di pagina nuova, se c'è. */
const takeBreak = (ctx: Ctx | undefined): IParagraphOptions => {
  if (!ctx?.breakNext) return {}
  ctx.breakNext = false
  return { pageBreakBefore: true }
}

const sceneBreak = (ctx?: Ctx): Paragraph =>
  new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 240, after: 240 },
    indent: { firstLine: 0 },
    children: [new TextRun(SCENE_BREAK)],
    ...takeBreak(ctx)
  })

/** Carattere per gli ornamenti che Garamond e Times non hanno (Word lo sostituisce da sé se manca). */
const SYMBOL_FONT = 'Segoe UI Symbol'

/**
 * La riga dentro la scena («---», nell'editor ⁂). Linea: come la fa Word, un paragrafo vuoto col bordo sotto.
 * Simbolo: centrato, con lo stile del separatore.
 */
const separatorLine = (l: ExportLayout): Paragraph => {
  if (!l.separator)
    return new Paragraph({
      spacing: { before: 120, after: 240, line: 240 },
      border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 } },
      children: []
    })
  // gli ornamenti in Segoe UI Symbol, il resto nel carattere del testo
  const pieces: { sym: boolean; text: string }[] = []
  for (const ch of l.separator) {
    const sym = ch in ORNAMENTS
    const last = pieces.at(-1)
    if (last && (last.sym === sym || ch === ' ')) last.text += ch
    else pieces.push({ sym, text: ch })
  }
  return new Paragraph({
    style: SEPARATOR_STYLE,
    children: pieces.map((p) => new TextRun({ text: p.text, ...(p.sym ? { font: SYMBOL_FONT } : {}) }))
  })
}

const DOCX_ALIGN: Record<Align, (typeof AlignmentType)[keyof typeof AlignmentType]> = {
  left: AlignmentType.LEFT,
  center: AlignmentType.CENTER,
  right: AlignmentType.RIGHT,
  justify: AlignmentType.JUSTIFIED
}

/** Paragrafi Word dal Markdown di una scena. `headingBase` è il livello di titolo da usare per i # dentro la scena. */
export function markdownToParagraphs(md: string, headingBase = 2, ctx?: Ctx): Paragraph[] {
  const out: Paragraph[] = []
  const firstLine = Math.round((ctx?.layout ?? normalizeLayout(undefined)).indentCm * CM)
  /** Il primo paragrafo dopo un titolo o un separatore non ha il rientro. */
  let indent = false
  const para = (children: TextRun[], extra: IParagraphOptions = {}): void => {
    out.push(new Paragraph({ children, indent: indent && firstLine ? { firstLine } : undefined, ...takeBreak(ctx), ...extra }))
    indent = true
  }
  const blocks = (tokens: Token[], quote = false): void => {
    for (const t of tokens) {
      switch (t.type) {
        case 'paragraph': {
          const a = tokenAlign(t)
          const al = a ? { alignment: DOCX_ALIGN[a] } : {}
          // centrato o a destra: niente rientro della prima riga
          const noIndent = a === 'center' || a === 'right' ? { indent: { firstLine: 0 } } : {}
          para(runs((t as Tokens.Paragraph).tokens, quote ? { italics: true } : {}), {
            ...(quote ? { indent: { left: CM, right: CM } } : noIndent),
            ...al
          })
          break
        }
        case 'heading': {
          const h = t as Tokens.Heading
          out.push(
            new Paragraph({
              heading: HEADINGS[Math.min(3, headingBase + h.depth - 1)],
              children: runs(h.tokens),
              ...(tokenAlign(t) ? { alignment: DOCX_ALIGN[tokenAlign(t)!] } : {}),
              ...takeBreak(ctx)
            })
          )
          indent = false
          break
        }
        case 'hr':
          out.push(separatorLine(ctx?.layout ?? normalizeLayout(undefined)))
          indent = false
          break
        case 'blockquote':
          blocks((t as Tokens.Blockquote).tokens, true)
          break
        case 'list': {
          const l = t as Tokens.List
          const instance = out.length
          l.items.forEach((it) => {
            const inner = it.tokens.flatMap((x) =>
              x.type === 'text' || x.type === 'paragraph' ? runs((x as Tokens.Text).tokens ?? [x]) : []
            )
            out.push(
              new Paragraph({
                children: inner,
                alignment: AlignmentType.LEFT,
                ...takeBreak(ctx),
                ...(l.ordered ? { numbering: { reference: 'numeri', level: 0, instance } } : { bullet: { level: 0 } })
              })
            )
          })
          indent = false
          break
        }
        case 'code':
          for (const line of (t as Tokens.Code).text.split('\n'))
            out.push(
              new Paragraph({
                alignment: AlignmentType.LEFT,
                children: [new TextRun({ text: line, font: 'Consolas', size: 20 })],
                ...takeBreak(ctx)
              })
            )
          indent = false
          break
        case 'space':
          break
        default:
          if ('text' in t && typeof t.text === 'string' && t.text.trim()) para([new TextRun(decode(t.text))])
      }
    }
  }
  // il testo nelle lingue inventate esce in corsivo
  blocks(lexAligned(togliSegni(stripWikiLinks(md), true)))
  return out
}

/** Altezza dello spazio di testo in twip (pagina meno margini). */
const textHeight = (l: ExportLayout): number => (PAGE_MM[l.pageSize].height - 2 * l.marginMm) * MM

/** Il frontespizio. */
function titlePage(root: ExportNode, opts: ExportOptions, l: ExportLayout): Paragraph[] {
  const out: Paragraph[] = []
  const contacts = (opts.contacts ?? '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
  const top = contacts.length > 0 || opts.wordCount
  if (top) {
    // in alto: nome e recapiti a sinistra, lunghezza a destra (formato standard del manoscritto)
    const small = (text: string, alignment: (typeof AlignmentType)[keyof typeof AlignmentType]): Paragraph =>
      new Paragraph({
        style: 'Subtitle',
        alignment,
        spacing: { before: 0, after: 0 },
        children: [new TextRun({ text, size: l.fontSize * 2 })]
      })
    if (opts.author) out.push(small(opts.author, AlignmentType.LEFT))
    for (const c of contacts) out.push(small(c, AlignmentType.LEFT))
    if (opts.wordCount) out.push(small(wordCountLine(root), AlignmentType.RIGHT))
  }
  const used = top ? out.length * l.fontSize * 1.2 * PT : 0
  out.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { before: Math.max(0, Math.round(textHeight(l) * 0.33 - used)) },
      children: [new TextRun(root.name)]
    })
  )
  if (opts.author) out.push(new Paragraph({ style: 'Subtitle', children: [new TextRun(top ? `di ${opts.author}` : opts.author)] }))
  return out
}

/** Tutto il contenuto, in ordine: frontespizio, titoli delle parti e testo delle scene. */
function contentOf(root: ExportNode, opts: ExportOptions, l: ExportLayout): Paragraph[] {
  const out: Paragraph[] = []
  const ctx: Ctx = { layout: l, breakNext: false }
  let pageBreakPending = false
  /** Spazio sopra il titolo di un capitolo che comincia a un terzo della pagina. */
  const third = Math.round(textHeight(l) / 3)
  const heading = (text: string, depth: number, chapter: boolean): void => {
    const newPage = chapter && (out.length > 0 || pageBreakPending)
    const low = chapter && l.chapterStart !== 'newPage'
    out.push(
      new Paragraph({
        heading: HEADINGS[Math.min(3, depth)],
        pageBreakBefore: newPage,
        ...(low ? { spacing: { before: third } } : {}),
        ...(newPage ? {} : takeBreak(ctx)),
        children: [new TextRun(text)]
      })
    )
    pageBreakPending = false
    if (chapter && l.chapterStart === 'ownPage') ctx.breakNext = true
  }

  const walk = (n: ExportNode, depth: number): void => {
    let scenesSoFar = 0
    for (const c of n.children) {
      if (c.kind === 'group') {
        // atti e capitoli (i primi due livelli) cominciano su una pagina nuova
        heading(c.name, depth, depth <= 1)
        walk(c, depth + 1)
        continue
      }
      if (opts.sceneTitles) heading(c.name, depth, false)
      else if (scenesSoFar > 0) out.push(sceneBreak(ctx))
      out.push(...markdownToParagraphs(c.body ?? '', depth + 1, ctx))
      scenesSoFar++
    }
  }

  if (root.kind === 'scene') {
    out.push(...markdownToParagraphs(root.body ?? '', 1, ctx))
    return out
  }
  // un libro: frontespizio, poi atti (H1) e capitoli (H2), o solo capitoli (H1)
  if (root.level === 'libro') {
    if (opts.titlePage) {
      out.push(...titlePage(root, opts, l))
      pageBreakPending = true
    }
    walk(root, 0)
    return out
  }
  // un atto o un capitolo da solo: il suo nome in cima
  heading(root.name, 0, true)
  walk(root, 1)
  return out
}

/** Il documento Word, pronto da salvare. */
export async function buildDocx(root: ExportNode, opts: ExportOptions): Promise<ArrayBuffer> {
  const l = normalizeLayout(opts.layout)
  const font = WORD_FONT[l.font]
  const k = l.fontSize / 12
  const half = (pt: number): number => Math.round(pt * k * 2)
  const heading = (id: string, name: string, size: number, extra: IParagraphOptions['spacing'] = {}) => ({
    id,
    name,
    basedOn: 'Normal',
    next: 'Normal',
    quickFormat: true,
    run: { font, size: half(size), color: '000000', bold: false },
    paragraph: {
      alignment: AlignmentType.CENTER,
      spacing: { before: Math.round(480 * k), after: Math.round(360 * k), line: 240, ...extra },
      indent: { firstLine: 0 },
      keepNext: true
    }
  })
  const hasTitlePage = root.kind === 'group' && root.level === 'libro' && opts.titlePage
  const pageText = (alignment: (typeof AlignmentType)[keyof typeof AlignmentType], prefix: string): Paragraph =>
    new Paragraph({
      alignment,
      indent: { firstLine: 0 },
      spacing: { line: 240, after: 0 },
      children: [new TextRun({ children: [prefix, PageNumber.CURRENT] })]
    })
  const headerPrefix = [surname(opts.author), root.name].filter(Boolean).join(' / ') + ' / '
  const empty = (): Paragraph => new Paragraph({ children: [] })
  const margin = Math.round(l.marginMm * MM)
  const page = PAGE_MM[l.pageSize]

  const doc = new Document({
    creator: opts.author || 'Book Of Lore',
    title: root.name,
    styles: {
      default: {
        document: {
          run: { font, size: Math.round(l.fontSize * 2) },
          paragraph: {
            alignment: l.align === 'justify' ? AlignmentType.JUSTIFIED : AlignmentType.LEFT,
            spacing: { line: Math.round(240 * l.lineSpacing), after: Math.round(l.paragraphSpacing * PT) }
          }
        }
      },
      paragraphStyles: [
        heading('Title', 'Title', 32),
        heading('Subtitle', 'Subtitle', 14, { before: 480 }),
        heading('Heading1', 'Heading 1', 20, { before: 1440 }),
        heading('Heading2', 'Heading 2', 16, { before: 960 }),
        heading('Heading3', 'Heading 3', 13),
        heading('Heading4', 'Heading 4', 12),
        {
          id: SEPARATOR_STYLE,
          name: 'Separatore di scena',
          basedOn: 'Normal',
          next: 'Normal',
          quickFormat: true,
          paragraph: {
            alignment: AlignmentType.CENTER,
            spacing: { before: Math.round(240 * k), after: Math.round(240 * k), line: 240 },
            indent: { firstLine: 0 },
            keepNext: true
          }
        }
      ]
    },
    numbering: {
      config: [
        {
          reference: 'numeri',
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: '%1.',
              alignment: AlignmentType.START,
              style: { paragraph: { indent: { left: 720, hanging: 360 } } }
            }
          ]
        }
      ]
    },
    sections: [
      {
        properties: {
          titlePage: hasTitlePage,
          page: {
            size: { width: Math.round(page.width * MM), height: Math.round(page.height * MM) },
            margin: {
              top: margin,
              bottom: margin,
              left: margin,
              right: margin,
              header: Math.round(margin / 2),
              footer: Math.round(margin / 2)
            }
          }
        },
        headers:
          l.pageNumbers === 'header'
            ? {
                default: new Header({ children: [pageText(AlignmentType.RIGHT, headerPrefix)] }),
                first: new Header({ children: [empty()] })
              }
            : undefined,
        footers:
          l.pageNumbers === 'footer'
            ? { default: new Footer({ children: [pageText(AlignmentType.CENTER, '')] }), first: new Footer({ children: [empty()] }) }
            : undefined,
        children: contentOf(root, opts, l)
      }
    ]
  })
  return Packer.toArrayBuffer(doc)
}
