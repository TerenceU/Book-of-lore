// Esportazione del manoscritto in Word (.docx): libro → atti → capitoli → scene.
// Il risultato si reimporta uguale: capitoli come titoli, scene separate da «* * *».

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  IParagraphOptions,
  IRunOptions,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  TextRun
} from 'docx'
import { marked, type Token, type Tokens } from 'marked'
import type { Level } from './manuscript'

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

const FONT = 'Garamond'
const SCENE_BREAK = '* * *'
const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4]

/** [[Nome|Alias]] → Alias, [[Nome]] → Nome (nel libro non ci sono collegamenti). */
export function stripWikiLinks(md: string): string {
  return md.replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g, (_, t: string, alias?: string) => alias ?? t.split('/').pop()!)
}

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

const decode = (s: string): string =>
  s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' })[e]!)

const sceneBreak = (): Paragraph =>
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 240, after: 240 }, children: [new TextRun(SCENE_BREAK)] })

/** La riga dentro la scena («---», nell'editor ⁂): come la fa Word, un paragrafo vuoto col bordo sotto. */
const separatorLine = (): Paragraph =>
  new Paragraph({
    spacing: { before: 120, after: 240 },
    border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'auto', space: 1 } },
    children: []
  })

/** Paragrafi Word dal Markdown di una scena. `headingBase` è il livello di titolo da usare per i # dentro la scena. */
export function markdownToParagraphs(md: string, headingBase = 2): Paragraph[] {
  const out: Paragraph[] = []
  /** Il primo paragrafo dopo un titolo o un separatore non ha il rientro. */
  let indent = false
  const para = (children: TextRun[], extra: IParagraphOptions = {}): void => {
    out.push(new Paragraph({ children, indent: indent ? { firstLine: 340 } : undefined, ...extra }))
    indent = true
  }
  const blocks = (tokens: Token[], quote = false): void => {
    for (const t of tokens) {
      switch (t.type) {
        case 'paragraph':
          para(runs((t as Tokens.Paragraph).tokens, quote ? { italics: true } : {}), quote ? { indent: { left: 567, right: 567 } } : {})
          break
        case 'heading': {
          const h = t as Tokens.Heading
          out.push(new Paragraph({ heading: HEADINGS[Math.min(3, headingBase + h.depth - 1)], children: runs(h.tokens) }))
          indent = false
          break
        }
        case 'hr':
          out.push(separatorLine())
          indent = false
          break
        case 'blockquote':
          blocks((t as Tokens.Blockquote).tokens, true)
          break
        case 'list': {
          const l = t as Tokens.List
          const instance = out.length
          l.items.forEach((it) => {
            const inner = it.tokens.flatMap((x) => (x.type === 'text' || x.type === 'paragraph' ? runs((x as Tokens.Text).tokens ?? [x]) : []))
            out.push(
              new Paragraph({
                children: inner,
                ...(l.ordered
                  ? { numbering: { reference: 'numeri', level: 0, instance } }
                  : { bullet: { level: 0 } })
              })
            )
          })
          indent = false
          break
        }
        case 'code':
          for (const line of (t as Tokens.Code).text.split('\n'))
            out.push(new Paragraph({ children: [new TextRun({ text: line, font: 'Consolas', size: 20 })] }))
          indent = false
          break
        case 'space':
          break
        default:
          if ('text' in t && typeof t.text === 'string' && t.text.trim()) para([new TextRun(decode(t.text))])
      }
    }
  }
  blocks(marked.lexer(stripWikiLinks(md), { gfm: true }))
  return out
}

/** Tutto il contenuto, in ordine: titoli delle parti e testo delle scene. */
function contentOf(root: ExportNode, opts: ExportOptions): Paragraph[] {
  const out: Paragraph[] = []
  let pageBreakPending = false
  const heading = (text: string, depth: number, newPage: boolean): void => {
    out.push(
      new Paragraph({
        heading: HEADINGS[Math.min(3, depth)],
        pageBreakBefore: newPage && (out.length > 0 || pageBreakPending),
        children: [new TextRun(text)]
      })
    )
    pageBreakPending = false
  }

  const walk = (n: ExportNode, depth: number): void => {
    let scenesSoFar = 0
    for (const c of n.children) {
      if (c.kind === 'group') {
        heading(c.name, depth, depth <= 1)
        walk(c, depth + 1)
        continue
      }
      if (opts.sceneTitles) heading(c.name, depth, false)
      else if (scenesSoFar > 0) out.push(sceneBreak())
      out.push(...markdownToParagraphs(c.body ?? '', depth + 1))
      scenesSoFar++
    }
  }

  if (root.kind === 'scene') {
    out.push(...markdownToParagraphs(root.body ?? '', 1))
    return out
  }
  // un libro: frontespizio, poi atti (H1) e capitoli (H2), o solo capitoli (H1)
  if (root.level === 'libro') {
    if (opts.titlePage) {
      out.push(
        new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { before: 3600 }, children: [new TextRun(root.name)] })
      )
      if (opts.author)
        out.push(new Paragraph({ style: 'Subtitle', children: [new TextRun(opts.author)] }))
      pageBreakPending = true
    }
    walk(root, 0)
    return out
  }
  // un atto o un capitolo da solo: il suo nome in cima
  heading(root.name, 0, false)
  walk(root, 1)
  return out
}

/** Il documento Word, pronto da salvare. */
export async function buildDocx(root: ExportNode, opts: ExportOptions): Promise<ArrayBuffer> {
  const heading = (id: string, name: string, size: number, extra: IParagraphOptions['spacing'] = {}) => ({
    id,
    name,
    basedOn: 'Normal',
    next: 'Normal',
    quickFormat: true,
    run: { font: FONT, size, color: '000000', bold: false },
    paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 480, after: 360, ...extra }, keepNext: true }
  })
  const doc = new Document({
    creator: opts.author || 'Book Of Lore',
    title: root.name,
    styles: {
      default: {
        document: {
          run: { font: FONT, size: 24 },
          paragraph: { alignment: AlignmentType.JUSTIFIED, spacing: { line: 360, after: 0 } }
        }
      },
      paragraphStyles: [
        heading('Title', 'Title', 64),
        heading('Subtitle', 'Subtitle', 28, { before: 480 }),
        heading('Heading1', 'Heading 1', 40, { before: 1440 }),
        heading('Heading2', 'Heading 2', 32, { before: 960 }),
        heading('Heading3', 'Heading 3', 26),
        heading('Heading4', 'Heading 4', 24)
      ]
    },
    numbering: {
      config: [
        {
          reference: 'numeri',
          levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.START, style: { paragraph: { indent: { left: 720, hanging: 360 } } } }]
        }
      ]
    },
    sections: [
      {
        footers: {
          default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] })
        },
        children: contentOf(root, opts)
      }
    ]
  })
  return Packer.toArrayBuffer(doc)
}

/** Nome di file per l'esportazione. */
export function exportFileName(name: string): string {
  return (name.replace(/[\\/:*?"<>|]/g, '').trim() || 'Manoscritto') + '.docx'
}
