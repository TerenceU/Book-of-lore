// @vitest-environment happy-dom
// Trova e sostituisci nell'editor, e il punto preciso di una parola trovata con «Cerca nel mondo».
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { AlignedHeading, AlignedParagraph, TextAlign } from './textAlign'
import { WikiLink } from './wikiLink'
import { FindReplace, findInText, findStep, getFind, locateNeedles, openFind, replaceAll, replaceCurrent, setFindQuery } from './findReplace'
import { SearchIndex } from '@shared/search'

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
      FindReplace
    ],
    content: md,
    contentType: 'markdown'
  })
  return editor
}

afterEach(() => {
  editor?.destroy()
  editor = null
})

const sel = (ed: Editor): string => ed.state.doc.textBetween(ed.state.selection.from, ed.state.selection.to)

describe('trova nel testo', () => {
  const opts = { caseSensitive: false, wholeWord: false }
  it('maiuscole, parole intere, apostrofi', () => {
    expect(findInText('Re e regno, il re.', 're', opts)).toEqual([
      [0, 2],
      [5, 7],
      [15, 17]
    ])
    expect(findInText('Re e regno, il re.', 're', { ...opts, wholeWord: true })).toEqual([
      [0, 2],
      [15, 17]
    ])
    expect(findInText('Re e regno, il re.', 're', { ...opts, caseSensitive: true })).toEqual([
      [5, 7],
      [15, 17]
    ])
    expect(findInText('l’uomo', "l'uomo", opts)).toEqual([[0, 6]])
  })
  it('gli accenti contano', () => {
    expect(findInText('è e é', 'e', { ...opts, wholeWord: true })).toEqual([[2, 3]])
  })
})

describe('trova e sostituisci nell’editor', () => {
  it('conta, scorre e ricomincia', () => {
    const ed = make('Lorna parte.\n\nPoi **Lorna** torna da lorna.')
    openFind(ed)
    setFindQuery(ed, 'lorna')
    const s = getFind(ed.state)
    expect(s.open).toBe(true)
    expect(s.matches).toHaveLength(3)
    expect(sel(ed)).toBe('Lorna')
    findStep(ed, 1)
    expect(getFind(ed.state).current).toBe(1)
    findStep(ed, 1)
    findStep(ed, 1)
    expect(getFind(ed.state).current).toBe(0)
    findStep(ed, -1)
    expect(getFind(ed.state).current).toBe(2)
  })

  it('sostituisce una alla volta, con la maiuscola come prima', () => {
    const ed = make('Lorna parte. Poi lorna torna.')
    openFind(ed)
    setFindQuery(ed, 'lorna')
    replaceCurrent(ed, 'mira')
    expect(ed.getText()).toBe('Mira parte. Poi lorna torna.')
    expect(getFind(ed.state).matches).toHaveLength(1)
    expect(sel(ed)).toBe('lorna')
    replaceCurrent(ed, 'mira')
    expect(ed.getText()).toBe('Mira parte. Poi mira torna.')
  })

  it('sostituisce tutte con un solo Annulla, e lascia i grassetti', () => {
    const ed = make('Lorna parte.\n\nPoi **Lorna** torna da lorna.')
    openFind(ed)
    setFindQuery(ed, 'lorna', { caseSensitive: true, wholeWord: false })
    expect(replaceAll(ed, 'Mira')).toBe(1)
    expect(ed.getText({ blockSeparator: '|' })).toBe('Lorna parte.|Poi Lorna torna da Mira.')
    setFindQuery(ed, 'lorna', { caseSensitive: false, wholeWord: false })
    expect(replaceAll(ed, 'mira')).toBe(2)
    expect(ed.getMarkdown()).toContain('**Mira**')
    ed.commands.undo()
    expect(ed.getText({ blockSeparator: '|' })).toBe('Lorna parte.|Poi Lorna torna da Mira.')
  })

  it('Ctrl+F con una parola selezionata la cerca', () => {
    const ed = make('Il drago dorme.')
    ed.commands.setTextSelection({ from: 4, to: 9 })
    openFind(ed)
    expect(getFind(ed.state).query).toBe('drago')
    expect(getFind(ed.state).matches).toHaveLength(1)
  })
})

describe('dalla ricerca nel mondo al punto del testo', () => {
  it('la volta n nel documento è la stessa dell’elenco dei risultati', () => {
    const body = 'La città dorme.\n\nA [[Orienna|Città]] si va in città, poi **Città** nuova.'
    const idx = new SearchIndex()
    idx.set({ path: 'a.md', title: 'A', fm: {}, body }, '1')
    const hit = idx.search('citta')[0]
    expect(hit.count).toBe(4)
    expect(hit.matches.map((m) => m.snippet.filter((x) => x.mark).length > 0)).toEqual([true, true, true, true])
    const ed = make(body)
    const at = (n: number): string => {
      const r = locateNeedles(ed.state.doc, hit.needles, n)
      const node = ed.state.doc.nodeAt(r.from)
      return node?.type.name === 'wikiLink' ? `[[${node.attrs.alias}]]` : ed.state.doc.textBetween(r.from, r.to)
    }
    expect([0, 1, 2, 3].map(at)).toEqual(['città', '[[Città]]', 'città', 'Città'])
    // se il testo è cambiato e sono meno, si va all'ultima
    expect(at(9)).toBe('Città')
  })
})
