// @vitest-environment happy-dom
// Controllo del testo nell'editor vero, col dizionario italiano: errori, forme blu, correzione da sola, nomi del Mondo.
import { readFileSync } from 'fs'
import { join } from 'path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { type Content, Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { DEFAULT_EDITOR_PREFS, type EditorPrefs } from '@shared/autocorrect'
import { autoFixFor } from '@shared/proofing'
import { Autocorrect } from './autocorrect'
import { Proofing, proofAt, refreshMeta } from './proofing'
import { WikiLink } from './wikiLink'
import { LinguaMark } from './linguaMark'
import { hoverTargets } from './hoverTargets'
import { createSpeller } from '../spell/hunspell'
import { addToDictionary, isKnown, setSpeller, suggestions } from '../spell/lexicon'
import { vault } from '../store'

let prefs: EditorPrefs = { ...DEFAULT_EDITOR_PREFS }
let editor: Editor | null = null
const saved: Record<string, unknown> = {}

beforeAll(async () => {
  const dir = join(__dirname, '../spell/dict')
  setSpeller(await createSpeller(readFileSync(join(dir, '../vendor/hunspell.wasm')), readFileSync(join(dir, 'it_IT.aff')), readFileSync(join(dir, 'it_IT.dic'))))
  ;(window as unknown as { lore: unknown }).lore = {
    readSetting: async (n: string) => saved[n] ?? null,
    writeSetting: async (n: string, d: unknown) => void (saved[n] = d)
  }
  vault.load({
    root: 'C:/mondo',
    folders: ['Razze', 'Personaggi'],
    files: [
      { path: 'Razze/Passotto.md', text: '---\ntipo: razze\n---\n', mtime: 0 },
      { path: 'Personaggi/Lorna.md', text: '---\ntipo: personaggi\naliases:\n  - la Rossa\n---\n', mtime: 0 }
    ]
  } as Parameters<typeof vault.load>[0])
})

function make(world = true, content: Content = '<p></p>'): Editor {
  editor = new Editor({
    extensions: [
      StarterKit,
      Autocorrect.configure({ prefs: () => prefs, typo: (w) => (isKnown(w) === false ? autoFixFor(w, suggestions(w, 1)[0]) : null) }),
      Proofing.configure({ spell: () => prefs.ortografia, world: () => world, onOpen: () => {} }),
      WikiLink.configure({ onOpen: () => {}, exists: () => true }),
      LinguaMark
    ],
    content
  })
  editor.commands.focus('end')
  return editor
}

function type(ed: Editor, text: string): void {
  for (const ch of text) {
    const { from, to } = ed.state.selection
    const handled = ed.view.someProp('handleTextInput', (f) => f(ed.view, from, to, ch, () => ed.state.tr.insertText(ch, from, to)))
    if (!handled) ed.view.dispatch(ed.state.tr.insertText(ch, from, to))
  }
}
const text = (ed: Editor): string => ed.state.doc.textBetween(0, ed.state.doc.content.size, '\n')
/** Le sottolineature e i nomi colorati: «testo:tipo». */
function marks(ed: Editor): string[] {
  const out: string[] = []
  ed.state.doc.descendants((n, pos) => {
    if (!n.isText) return
    for (let i = 0; i < n.text!.length; i++)
      for (const m of proofAt(ed.state, pos + i + 1)) {
        const s = `${ed.state.doc.textBetween(m.from, m.to)}:${m.spec.kind}`
        if (!out.includes(s) && m.from === pos + i) out.push(s)
      }
  })
  return out
}

afterEach(() => {
  editor?.destroy()
  editor = null
  prefs = { ...DEFAULT_EDITOR_PREFS }
})

describe('controllo del testo', () => {
  it('dopo un collegamento le sottolineature restano sulle parole giuste', () => {
    const ed = make()
    ed.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Cercare ' },
            { type: 'wikiLink', attrs: { target: 'Il re dei ladri', alias: 'il re dei ladri', heading: null } },
            { type: 'text', text: '. Lorna vide i passotti e un erorre.' }
          ]
        }
      ]
    })
    expect(marks(ed)).toEqual(['Lorna:world', 'passotti:world', 'erorre:spell'])
  })

  it('corregge da solo gli errori di battitura', () => {
    const ed = make()
    type(ed, 'coem sarrebbe a dier, in oltre. ')
    expect(text(ed)).toBe('Come sarebbe a dire, in oltre. ')
    expect(marks(ed)).toEqual(['in oltre:gram'])
  })

  it('senza correzione da sola, le parole sbagliate restano sottolineate (non quella che si scrive)', () => {
    prefs = { ...prefs, battitura: false }
    const ed = make()
    type(ed, 'Coem sarrebbe a dier')
    expect(marks(ed)).toEqual(['Coem:spell', 'sarrebbe:spell'])
    type(ed, ' ')
    expect(marks(ed)).toEqual(['Coem:spell', 'sarrebbe:spell', 'dier:spell'])
  })

  it('i nomi del Mondo non sono errori e si colorano, anche al plurale', () => {
    const ed = make()
    type(ed, 'I passotti guardano Lorna, detta la Rossa. ')
    expect(text(ed)).toBe('I passotti guardano Lorna, detta la Rossa. ')
    expect(marks(ed)).toEqual(['passotti:world', 'Lorna:world', 'la Rossa:world'])
  })

  it('i nomi a metà frase non si correggono da soli; il dizionario personale li accetta', () => {
    const ed = make(false)
    type(ed, 'Vide Pavonir. ')
    expect(text(ed)).toBe('Vide Pavonir. ')
    expect(marks(ed)).toEqual(['Pavonir:spell'])
    addToDictionary('Pavonir')
    ed.view.dispatch(refreshMeta(ed.state, true))
    type(ed, 'X')
    expect(marks(ed)).toEqual([])
    expect(saved.dizionario).toEqual({ parole: ['Pavonir'] })
  })

  it('a ogni tasto ricontrolla solo il paragrafo toccato, con lo stesso risultato di un controllo completo', () => {
    const ed = make()
    ed.commands.setContent('<p>Lorna vide un erorre.</p><p>Poi arrivò il pasotto.</p><p>Fine dela storia.</p>')
    // si scrive nel secondo paragrafo, si va a capo e si cancella una parola nel primo
    ed.commands.setTextSelection(ed.state.doc.child(0).nodeSize + 6)
    type(ed, 'nn ')
    ed.commands.splitBlock()
    type(ed, 'Sbaglio quì. ')
    ed.view.dispatch(ed.state.tr.delete(7, 11))
    // il cursore lascia la parola che si stava scrivendo: ora si controlla anche quella
    ed.commands.setTextSelection(1)
    const after = marks(ed)
    const json = ed.getJSON()
    ed.destroy()
    const fresh = make(true, json)
    fresh.commands.setTextSelection(1)
    expect(after).toEqual(marks(fresh))
    expect(after).toEqual(expect.arrayContaining(['Lorna:world', 'erorre:spell', 'dela:spell']))
  })

  it('passando col mouse: nome del Mondo, parola sbagliata, collegamento e lingua, solo se il mouse è proprio lì', () => {
    const ed = make()
    ed.commands.setContent({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Lorna vide un erorre e ' },
            { type: 'wikiLink', attrs: { target: 'Harrowgate', alias: null, heading: null } },
            { type: 'text', text: ' disse ' },
            { type: 'text', text: 'tuleth', marks: [{ type: 'lingua', attrs: { lingua: 'Elfico', it: 'vieni' } }] }
          ]
        }
      ]
    })
    ed.commands.setTextSelection(1)
    const at = (word: string): number => ed.state.doc.textContent.indexOf(word) + 2
    const resolve = { linkText: (p: string) => p.replace(/^.*\//, '').replace(/\.md$/, ''), pathOf: (t: string) => (t === 'Harrowgate' ? 'Luoghi/Harrowgate.md' : undefined) }
    const kinds = (pos: number, classes: string[], link: number | null = null): string[] =>
      hoverTargets(ed.state, pos, new Set(classes), link, resolve).map((t) =>
        t.kind === 'note' ? `note:${t.target}:${t.link}` : t.kind === 'lingua' ? `lingua:${t.segno.lingua}:${t.segno.it}` : `proof:${t.spec.kind}`
      )
    expect(kinds(at('Lorna'), ['lore-name', 'wc-personaggi'])).toEqual(['note:Lorna:false'])
    expect(kinds(at('erorre'), ['sp-err'])).toEqual(['proof:spell'])
    // il mouse sulla parola accanto: nessuna scheda
    expect(kinds(at('erorre'), [])).toEqual([])
    let linkPos = -1
    ed.state.doc.descendants((n, p) => {
      if (n.type.name === 'wikiLink') linkPos = p
    })
    expect(kinds(linkPos, ['wikilink'], linkPos)).toEqual(['note:Harrowgate:true'])
    expect(kinds(ed.state.doc.content.size - 3, ['lingua-testo'])).toEqual(['lingua:Elfico:vieni'])
  })
})
