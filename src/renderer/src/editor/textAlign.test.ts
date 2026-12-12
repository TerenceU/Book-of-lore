// @vitest-environment happy-dom
// Allineamento: pulsanti/scorciatoie nell'editor e andata e ritorno nel Markdown; poi Word e PDF.
import { afterEach, describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { AlignedHeading, AlignedParagraph, TextAlign } from './textAlign'
import { Shortcuts } from './shortcuts'
import { WikiLink } from './wikiLink'
import { lexAligned, stripAlign, tokenAlign } from '@shared/align'
import { markdownToText } from '@shared/search'
import { type ExportNode, buildDocx } from '@shared/docxExport'
import { buildPdfDefinition } from '@shared/pdfExport'

let editor: Editor | null = null

function make(md: string): Editor {
  editor = new Editor({
    extensions: [
      StarterKit.configure({ paragraph: false, heading: false }),
      AlignedParagraph,
      AlignedHeading.configure({ levels: [1, 2, 3, 4] }),
      TextAlign,
      Markdown.configure({ markedOptions: { gfm: true } }),
      WikiLink,
      Shortcuts
    ],
    content: md,
    contentType: 'markdown'
  })
  return editor
}

const press = (ed: Editor, code: string, key: string): boolean => {
  const ev = new KeyboardEvent('keydown', { code, key, ctrlKey: true, altKey: true, bubbles: true, cancelable: true })
  return ed.view.someProp('handleKeyDown', (f) => f(ed.view, ev)) ?? false
}

afterEach(() => {
  editor?.destroy()
  editor = null
})

describe('allineamento nell\'editor', () => {
  it('legge e riscrive il Markdown senza perdere corsivo e collegamenti', () => {
    const md = 'Prima riga.\n\n<p align="center">La pelle con le *crepe*, [[Lorna]].</p>\n\n<h2 align="right">Fine</h2>\n\nUltima.'
    const ed = make(md)
    expect(ed.getHTML()).toContain('<p data-align="center" style="text-align: center;">La pelle con le <em>crepe</em>')
    expect(ed.getHTML()).toContain('<h2 data-align="right" style="text-align: right;">Fine</h2>')
    expect(ed.getMarkdown()).toBe(md)
  })

  it('un paragrafo senza allineamento resta Markdown normale', () => {
    const ed = make('Solo testo *corsivo*.\n\n## Titolo')
    expect(ed.getMarkdown()).toBe('Solo testo *corsivo*.\n\n## Titolo')
  })

  it('Ctrl+Alt+2 centra il paragrafo del cursore; di nuovo lo riporta come prima', () => {
    const ed = make('Uno.\n\nDue.')
    ed.commands.setTextSelection(2)
    expect(press(ed, 'Digit2', '2')).toBe(true)
    expect(ed.getMarkdown()).toBe('<p align="center">Uno.</p>\n\nDue.')
    press(ed, 'Digit2', '2')
    expect(ed.getMarkdown()).toBe('Uno.\n\nDue.')
  })

  it('la selezione su più paragrafi li allinea tutti (anche i titoli)', () => {
    const ed = make('# Titolo\n\nUno.\n\nDue.')
    ed.commands.selectAll()
    ed.commands.toggleTextAlign('justify')
    expect(ed.getMarkdown()).toBe('<h1 align="justify">Titolo</h1>\n\n<p align="justify">Uno.</p>\n\n<p align="justify">Due.</p>')
    ed.commands.setTextSelection(2)
    expect(press(ed, 'Digit3', '3')).toBe(true)
    expect(ed.getMarkdown().split('\n\n')[0]).toBe('<h1 align="right">Titolo</h1>')
  })
})

describe('allineamento fuori dall\'editor', () => {
  const md = 'Normale.\n\n<p align="center">Al *centro*.</p>\n\n<h3 align="right">Destra</h3>'

  it('marked dà i token con align; il testo semplice non ha tag', () => {
    const t = lexAligned(md).filter((x) => x.type !== 'space')
    expect(t.map((x) => [x.type, tokenAlign(x)])).toEqual([
      ['paragraph', null],
      ['paragraph', 'center'],
      ['heading', 'right']
    ])
    expect(stripAlign(md)).toBe('Normale.\n\nAl *centro*.\n\n### Destra')
    expect(markdownToText(md)).not.toMatch(/align|<p/)
    // «<p align=» in mezzo a una frase resta testo
    expect(lexAligned('Scrivo <p align="center">x</p> nel testo.').map((x) => tokenAlign(x))).toEqual([null])
  })

  const book: ExportNode = { kind: 'scene', name: 'Scena', body: md, children: [] }

  it('Word: paragrafo centrato e titolo a destra', async () => {
    const data = await buildDocx(book, { titlePage: false, sceneTitles: false })
    const xml = await (await JSZip.loadAsync(data)).file('word/document.xml')!.async('string')
    const para = (text: string): string => xml.split('<w:p>').find((p) => p.includes(text)) ?? xml.split('<w:p ').find((p) => p.includes(text))!
    expect(para('centro')).toContain('<w:jc w:val="center"/>')
    expect(para('Destra')).toContain('<w:jc w:val="right"/>')
    expect(para('Normale')).not.toContain('<w:jc ')
  })

  it('PDF: paragrafo centrato senza rientro', () => {
    const def = buildPdfDefinition(book, { titlePage: false, sceneTitles: false })
    const all = JSON.stringify(def.content)
    const at = (word: string): Record<string, unknown> => {
      const found: Record<string, unknown>[] = []
      const walk = (n: unknown): void => {
        if (Array.isArray(n)) n.forEach(walk)
        else if (n && typeof n === 'object') {
          const o = n as Record<string, unknown>
          if ('alignment' in o || 'leadingIndent' in o) if (JSON.stringify(o.text ?? '').includes(word)) found.push(o)
          Object.values(o).forEach(walk)
        }
      }
      walk(def.content)
      return found[found.length - 1]
    }
    expect(all).toContain('centro')
    expect(at('centro')).toMatchObject({ alignment: 'center', leadingIndent: 0 })
    expect(at('Destra')).toMatchObject({ alignment: 'right' })
  })
})
