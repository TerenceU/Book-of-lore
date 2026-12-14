import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Content, ContentText, TDocumentDefinitions } from 'pdfmake/interfaces'
import { type ExportLayout, type ExportNode, type ExportOptions, PRESETS, measure, wordCountLine } from './exportCommon'
import { PDF_FONTS, buildPdfDefinition, ornamentSvg } from './pdfExport'

const scene = (name: string, body: string): ExportNode => ({ kind: 'scene', name, body, children: [] })
const a5: ExportLayout = { ...PRESETS.libro.layout, pageSize: 'A5', marginMm: 18 }
const opts: ExportOptions = { titlePage: true, author: 'Terence', sceneTitles: false, layout: a5 }

const book: ExportNode = {
  kind: 'group',
  level: 'libro',
  name: 'Lorna e Finn',
  children: [
    {
      kind: 'group',
      level: 'capitolo',
      name: 'Capitolo 1 – Il villaggio',
      children: [
        scene('Taverna', '[[Lorna Locarn|Lorna]] gioca a **Pavonir**.\n\nFinn *sorride* & ride.\n\n---\n\nDopo la riga.'),
        scene('Radura', 'Si tengono per mano. È «così» — e basta…')
      ]
    },
    { kind: 'group', level: 'capitolo', name: 'Capitolo 2', children: [scene('Unica', '- uno\n- due\n\n> citazione\n\n1. primo\n2. secondo')] }
  ]
}

const texts = (c: Content[]): ContentText[] => c.filter((x): x is ContentText => typeof x === 'object' && x !== null && 'text' in x)
const plain = (t: ContentText['text']): string =>
  typeof t === 'string' ? t : Array.isArray(t) ? t.map((x) => (typeof x === 'string' ? x : plain((x as ContentText).text))).join('') : ''

/** Il PDF vero, con pdfmake per Node: EB Garamond da @fontsource e Times dei caratteri standard. */
export async function renderPdf(def: TDocumentDefinitions): Promise<Buffer> {
  const require = createRequire(import.meta.url)
  const pdfmake = require('pdfmake')
  const dir = resolve(require.resolve('@fontsource/eb-garamond/package.json'), '../files')
  pdfmake.setLocalAccessPolicy(() => true)
  pdfmake.setUrlAccessPolicy(() => false)
  pdfmake.addFonts({
    [PDF_FONTS.garamond]: {
      normal: `${dir}/eb-garamond-latin-400-normal.woff`,
      italics: `${dir}/eb-garamond-latin-400-italic.woff`,
      bold: `${dir}/eb-garamond-latin-700-normal.woff`,
      bolditalics: `${dir}/eb-garamond-latin-700-italic.woff`
    },
    [PDF_FONTS.times]: { normal: 'Times-Roman', italics: 'Times-Italic', bold: 'Times-Bold', bolditalics: 'Times-BoldItalic' }
  })
  return pdfmake.createPdf(def).getBuffer()
}
const pages = (pdf: Buffer): number => (pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length
const save = (pdf: Buffer, name: string): void => {
  if (process.env.PDF_OUT) writeFileSync(resolve(process.env.PDF_OUT, name), pdf)
}

describe('esportazione in PDF', () => {
  it('frontespizio, capitoli su pagina nuova, scene separate, collegamenti tolti', () => {
    const def = buildPdfDefinition(book, opts)
    const t = texts(def.content as Content[])
    expect(t[0]).toMatchObject({ text: 'Lorna e Finn', style: 'title' })
    expect(t[1]).toMatchObject({ text: 'Terence', style: 'subtitle' })
    const headings = t.filter((x) => x.style === 'h0')
    expect(headings.map((h) => [h.text, h.pageBreak])).toEqual([
      ['Capitolo 1 – Il villaggio', 'before'],
      ['Capitolo 2', 'before']
    ])
    expect(t.some((x) => x.text === '* * *')).toBe(true)
    const all = t.map((x) => plain(x.text)).join('\n')
    expect(all).toContain('Lorna gioca a Pavonir.')
    expect(all).not.toContain('[[')
    // il primo paragrafo dopo il titolo non rientra, il secondo sì
    const p1 = t.find((x) => plain(x.text).startsWith('Lorna gioca'))!
    const p2 = t.find((x) => plain(x.text).startsWith('Finn'))!
    expect(p1.leadingIndent).toBe(0)
    expect(p2.leadingIndent).toBeCloseTo((0.6 / 2.54) * 72)
    expect(def.pageSize).toBe('A5')
    expect(def.defaultStyle).toMatchObject({ font: 'Garamond', fontSize: 12, lineHeight: 1.15, alignment: 'justify' })
  })

  it('niente numero sul frontespizio', () => {
    const def = buildPdfDefinition(book, opts)
    const footer = def.footer as (n: number, total: number) => Content
    expect(footer(1, 3)).toBe('')
    expect(footer(2, 3)).toMatchObject({ text: '2' })
    expect(buildPdfDefinition(book, { ...opts, layout: { ...a5, pageNumbers: 'none' } }).footer).toBeUndefined()
  })

  it('un capitolo da solo ha il suo nome in cima, senza pagina bianca', () => {
    const def = buildPdfDefinition(book.children[0], opts)
    const t = texts(def.content as Content[])
    expect(t[0]).toMatchObject({ text: 'Capitolo 1 – Il villaggio', style: 'h0' })
    expect(t[0].pageBreak).toBeUndefined()
  })

  it('crea un PDF vero: frontespizio + due capitoli = tre pagine', async () => {
    const pdf = await renderPdf(buildPdfDefinition(book, opts))
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pages(pdf)).toBe(3)
    save(pdf, 'libro.pdf')
  }, 30000)

  it('separatore nella scena: linea, ornamenti disegnati o testo', async () => {
    expect(ornamentSvg('⁂', 12)).not.toBeNull()
    expect(ornamentSvg('❦ ❦ ❦', 12)!.svg.match(/<path/g)).toHaveLength(3)
    expect(ornamentSvg('* * *', 12)).toBeNull()
    expect(ornamentSvg('fine ❦', 12)).toBeNull()
    const blocks = (separator: string): Content[] =>
      (buildPdfDefinition(book, { ...opts, layout: { ...a5, separator } }).content as Content[]).filter(
        (c) => typeof c === 'object' && c !== null && ('svg' in c || 'canvas' in c || ('text' in c && c.text === separator))
      )
    expect(blocks('')).toHaveLength(1)
    expect(blocks('❦')).toHaveLength(1)
    expect(blocks('* * *').length).toBeGreaterThanOrEqual(1)
    for (const [separator, name] of [['⁂', 'asterismo'], ['❦', 'fiore'], ['❧', 'fiore-girato'], ['☙', 'fiore-sinistra'], ['✻', 'stella'], ['❖', 'rombo'], ['#', 'cancelletto']]) {
      const pdf = await renderPdf(buildPdfDefinition(book, { ...opts, layout: { ...a5, separator } }))
      expect(pages(pdf)).toBe(3)
      save(pdf, `separatore-${name}.pdf`)
    }
  }, 60000)

  it('senza frontespizio il primo capitolo sta sulla prima pagina', async () => {
    const pdf = await renderPdf(buildPdfDefinition(book, { ...opts, titlePage: false, layout: { ...a5, pageSize: 'A4' } }))
    expect(pages(pdf)).toBe(2)
  }, 30000)

  it('titolo del capitolo da solo su una pagina: una pagina in più per capitolo', async () => {
    const pdf = await renderPdf(buildPdfDefinition(book, { ...opts, layout: { ...a5, chapterStart: 'ownPage' } }))
    expect(pages(pdf)).toBe(5)
    save(pdf, 'titolo-da-solo.pdf')
  }, 30000)

  it('per editor: Times, interlinea doppia, intestazione Cognome / Titolo / pagina, recapiti e lunghezza', async () => {
    const def = buildPdfDefinition(book, {
      titlePage: true,
      author: 'Terence Rossi',
      contacts: 'Via Roma 1, Milano\nterence@example.com',
      wordCount: true,
      sceneTitles: false,
      layout: PRESETS.editor.layout
    })
    expect(def.defaultStyle).toMatchObject({ font: 'Times', fontSize: 12, lineHeight: 2 * (1.15 / 0.9), alignment: 'left' })
    expect(def.footer).toBeUndefined()
    const header = def.header as (n: number, total: number) => Content
    expect(header(1, 4)).toBe('')
    expect(header(3, 4)).toMatchObject({ text: 'Rossi / Lorna e Finn / 3', alignment: 'right' })
    const c = def.content as Content[]
    expect(JSON.stringify(c[0])).toContain('Via Roma 1, Milano')
    expect(JSON.stringify(c[0])).toContain('parole')
    // capitolo a un terzo della pagina
    const h = texts(c).find((x) => x.style === 'h0')!
    expect((h.margin as number[])[1]).toBeGreaterThan(200)
    const pdf = await renderPdf(def)
    expect(pages(pdf)).toBe(3)
    save(pdf, 'editor.pdf')
  }, 30000)
})

describe('lunghezza', () => {
  it('conta parole e cartelle da 1800 battute', () => {
    const m = measure(book)
    expect(m.words).toBe(23)
    expect(m.pages).toBe(1)
    expect(wordCountLine(book)).toBe('circa 23 parole · 1 cartella')
    const long = scene('x', 'parola '.repeat(12345))
    expect(wordCountLine(long)).toBe('circa 12.300 parole · 49 cartelle')
  })
})
