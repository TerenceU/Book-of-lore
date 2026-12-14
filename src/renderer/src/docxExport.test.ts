import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { PRESETS } from '@shared/exportCommon'
import { ExportNode, buildDocx, exportFileName, stripWikiLinks } from '@shared/docxExport'
import { LINE_MARKER, splitManuscript, wordLinesToMarkers } from '@shared/manuscript'
import { docxToMarkdown } from './manuscriptFile'

const scene = (name: string, body: string): ExportNode => ({ kind: 'scene', name, body, children: [] })

describe('esportazione in Word', () => {
  it('toglie i collegamenti lasciando il nome', () => {
    expect(stripWikiLinks('[[Lorna Locarn|Lorna]] e [[Luoghi/Fertin]] e [[Finn#Infanzia]]')).toBe('Lorna e Fertin e Finn')
  })

  it('andata e ritorno: il .docx esportato si reimporta con gli stessi capitoli e scene', async () => {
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
            scene('Taverna', '[[Lorna Locarn|Lorna]] gioca a **Pavonir**.\n\nFinn *sorride* & ride.'),
            scene('Radura', 'Si tengono per mano.')
          ]
        },
        { kind: 'group', level: 'capitolo', name: 'Capitolo 2', children: [scene('Unica', '- uno\n- due\n\n1. primo\n2. secondo')] }
      ]
    }
    const data = await buildDocx(book, { titlePage: true, author: 'Terence', sceneTitles: false })
    expect(new Uint8Array(data).slice(0, 2)).toEqual(new Uint8Array([0x50, 0x4b])) // è uno zip
    const md = await docxToMarkdown(data)
    const chapters = splitManuscript(md, 'md', 'x')
    expect(chapters.map((c) => [c.title, c.scenes.length])).toEqual([
      ['Capitolo 1 – Il villaggio', 2],
      ['Capitolo 2', 1]
    ])
    expect(chapters[0].scenes[0].body).toBe('Lorna gioca a **Pavonir**.\n\nFinn *sorride* & ride.')
    expect(chapters[0].scenes[1].body).toBe('Si tengono per mano.')
    expect(chapters[1].scenes[0].body).toContain('uno')
    expect(chapters[1].scenes[0].body).toContain('secondo')
  })

  it('la riga dentro la scena («---») va in Word e torna, senza dividere la scena', async () => {
    const book: ExportNode = {
      kind: 'group',
      level: 'libro',
      name: 'L',
      children: [
        { kind: 'group', level: 'capitolo', name: 'Capitolo 1', children: [scene('A', 'Prima.\n\n---\n\nDopo.'), scene('B', 'Altra scena.')] },
        { kind: 'group', level: 'capitolo', name: 'Capitolo 2', children: [scene('C', 'Fine.')] }
      ]
    }
    const data = await buildDocx(book, { titlePage: false, sceneTitles: false })
    const chapters = splitManuscript(await docxToMarkdown(data), 'md', 'x')
    expect(chapters[0].scenes.map((s) => s.body)).toEqual(['Prima.\n\n---\n\nDopo.', 'Altra scena.'])
  })

  it('il separatore scelto (linea, ornamento, «#», «* * *»…) torna «---» senza dividere la scena', async () => {
    for (const separator of ['', '⁂', '❦', '#', '* * *', '§', 'fine ❦ fine']) {
      const book: ExportNode = {
        kind: 'group',
        level: 'libro',
        name: 'L',
        children: [
          { kind: 'group', level: 'capitolo', name: 'Capitolo 1', children: [scene('A', 'Prima.\n\n---\n\nDopo.'), scene('B', 'Altra.')] },
          { kind: 'group', level: 'capitolo', name: 'Capitolo 2', children: [scene('C', 'Fine.')] }
        ]
      }
      const data = await buildDocx(book, { titlePage: false, sceneTitles: false, layout: { ...PRESETS.libro.layout, separator } })
      const docXml = await (await JSZip.loadAsync(data)).file('word/document.xml')!.async('string')
      if (separator) expect(docXml).toContain(separator.split(' ')[0])
      if (separator.includes('❦')) expect(docXml).toContain('Segoe UI Symbol')
      const chapters = splitManuscript(await docxToMarkdown(data), 'md', 'x')
      expect(chapters[0].scenes.map((s) => s.body), separator).toEqual(['Prima.\n\n---\n\nDopo.', 'Altra.'])
    }
  })

  it('riga di Word (bordo sotto al paragrafo) → segnaposto dopo il paragrafo', () => {
    const p = (t: string, bdr = ''): string =>
      `<w:p><w:pPr>${bdr ? `<w:pBdr><w:bottom w:val="${bdr}" w:sz="6" w:space="1" w:color="auto"/></w:pBdr>` : ''}</w:pPr><w:r><w:t>${t}</w:t></w:r></w:p>`
    const xml = `<w:body>${p('uno', 'single')}${p('due')}${p('tre', 'none')}</w:body>`
    const out = wordLinesToMarkers(xml)
    expect(out.indexOf(LINE_MARKER)).toBeGreaterThan(out.indexOf('uno'))
    expect(out.indexOf(LINE_MARKER)).toBeLessThan(out.indexOf('due'))
    expect(out.split(LINE_MARKER).length).toBe(2)
  })

  it('«---» resta nella scena, «***» divide', () => {
    const ch = splitManuscript('# Capitolo 1\n\nUno.\n\n---\n\nDue.\n\n***\n\nTre.\n\n# Capitolo 2\n\nQuattro.', 'md', 'x')
    expect(ch[0].scenes.map((s) => s.body)).toEqual(['Uno.\n\n---\n\nDue.', 'Tre.'])
    const txt = splitManuscript('Capitolo 1\nUno.\n---\nDue.', 'txt', 'x')
    expect(txt[0].scenes[0].body).toBe('Uno.\n\n---\n\nDue.')
  })


  it('per editor: Times New Roman, interlinea doppia, intestazione, capitoli a un terzo; si reimporta senza il frontespizio', async () => {
    const book: ExportNode = {
      kind: 'group',
      level: 'libro',
      name: 'Lorna e Finn',
      children: [
        { kind: 'group', level: 'capitolo', name: 'Capitolo 1', children: [scene('A', 'Uno.\n\nDue.'), scene('B', 'Tre.')] },
        { kind: 'group', level: 'capitolo', name: 'Capitolo 2', children: [scene('C', 'Quattro.')] }
      ]
    }
    const data = await buildDocx(book, {
      titlePage: true,
      author: 'Terence Rossi',
      contacts: 'Via Roma 1\nterence@example.com',
      wordCount: true,
      sceneTitles: false,
      layout: PRESETS.editor.layout
    })
    const zip = await JSZip.loadAsync(data)
    const files = Object.keys(zip.files)
    const docXml = await zip.file('word/document.xml')!.async('string')
    const styles = await zip.file('word/styles.xml')!.async('string')
    const headers = await Promise.all(files.filter((f) => /^word\/header\d+\.xml$/.test(f)).map((f) => zip.file(f)!.async('string')))
    expect(styles).toContain('Times New Roman')
    expect(styles).toMatch(/w:line="480"/)
    expect(headers.join('')).toContain('Rossi / Lorna e Finn / ')
    expect(docXml).toContain('<w:titlePg/>')
    expect(docXml).toContain('Via Roma 1')
    expect(docXml).toContain('circa 4 parole')
    expect(docXml).toMatch(/w:ind w:firstLine="709"/)
    // A4, margini 2,5 cm
    expect(docXml).toMatch(/w:pgSz w:w="11907" w:h="16840"/)
    const chapters = splitManuscript(await docxToMarkdown(data), 'md', 'x')
    expect(chapters.map((c) => [c.title, c.scenes.map((s) => s.body)])).toEqual([
      ['Capitolo 1', ['Uno.\n\nDue.', 'Tre.']],
      ['Capitolo 2', ['Quattro.']]
    ])
  })

  it('titolo del capitolo da solo su una pagina: il testo comincia sulla pagina dopo', async () => {
    const book: ExportNode = {
      kind: 'group',
      level: 'libro',
      name: 'L',
      children: [{ kind: 'group', level: 'capitolo', name: 'Capitolo 1', children: [scene('A', 'Uno.\n\nDue.')] }]
    }
    const data = await buildDocx(book, { titlePage: false, sceneTitles: false, layout: { ...PRESETS.libro.layout, chapterStart: 'ownPage' } })
    const docXml = await (await JSZip.loadAsync(data)).file('word/document.xml')!.async('string')
    const uno = docXml.indexOf('Uno.')
    const before = docXml.slice(docXml.lastIndexOf('<w:p>', uno), uno)
    expect(before).toContain('<w:pageBreakBefore/>')
    const due = docXml.indexOf('Due.')
    expect(docXml.slice(docXml.lastIndexOf('<w:p>', due), due)).not.toContain('pageBreakBefore')
  })
  it('nome del file', () => {
    expect(exportFileName('Libro: 1 / bozza?')).toBe('Libro 1  bozza.docx')
  })
})
