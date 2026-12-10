// @vitest-environment happy-dom
// Le correzioni automatiche nell'editor vero: si «scrive» un carattere alla volta come farebbe la tastiera.
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { DEFAULT_EDITOR_PREFS, type EditorPrefs } from '@shared/autocorrect'
import { Autocorrect } from './autocorrect'

let prefs: EditorPrefs = { ...DEFAULT_EDITOR_PREFS }
let editor: Editor | null = null

function make(): Editor {
  editor = new Editor({ extensions: [StarterKit, Autocorrect.configure({ prefs: () => prefs })], content: '<p></p>' })
  editor.commands.focus('end')
  return editor
}

/** Scrive come la tastiera: ogni carattere passa dalle regole (handleTextInput). */
function type(ed: Editor, text: string): void {
  for (const ch of text) {
    if (ch === '\n') {
      ed.commands.enter()
      continue
    }
    const { from, to } = ed.state.selection
    const handled = ed.view.someProp('handleTextInput', (f) => f(ed.view, from, to, ch, () => ed.state.tr.insertText(ch, from, to)))
    if (!handled) ed.view.dispatch(ed.state.tr.insertText(ch, from, to))
  }
}
const text = (ed: Editor): string => ed.state.doc.textBetween(0, ed.state.doc.content.size, '\n')

afterEach(() => {
  editor?.destroy()
  editor = null
  prefs = { ...DEFAULT_EDITOR_PREFS }
})

describe('correzione automatica nell’editor', () => {
  it('maiuscola a inizio paragrafo e dopo il punto, anche con le accentate', () => {
    const ed = make()
    type(ed, 'era sera. é tardi.\nè notte, disse lui. ecc. basta')
    expect(text(ed)).toBe('Era sera. É tardi.\nÈ notte, disse lui. Ecc. basta')
  })

  it('virgolette caporali, alte o dritte; << e >>', () => {
    const ed = make()
    type(ed, 'disse "ciao" e <<va>>')
    expect(text(ed)).toBe('Disse «ciao» e «va»')
    prefs = { ...prefs, virgolette: 'alte' }
    type(ed, ' "sì"')
    expect(text(ed)).toBe('Disse «ciao» e «va» “sì”')
    prefs = { ...prefs, virgolette: 'dritte' }
    type(ed, ' "no"')
    expect(text(ed)).toBe('Disse «ciao» e «va» “sì” "no"')
  })

  it('dentro un dialogo le virgolette vanno al livello dopo', () => {
    prefs = { ...prefs, virgolette: 'caporali' }
    const ed = make()
    type(ed, '"mi ha detto "vieni" e basta"')
    expect(text(ed)).toBe('«Mi ha detto “vieni” e basta»')
  })

  it('apostrofo, E\' → È, errori comuni, puntini e trattini', () => {
    const ed = make()
    type(ed, "E' l'ora perchè un pò di tempo... -- qual'è ")
    expect(text(ed)).toBe('È l’ora perché un po’ di tempo… — qual è ')
  })

  it('Backspace subito dopo annulla la correzione', () => {
    const ed = make()
    type(ed, 'perchè ')
    expect(text(ed)).toBe('Perché ')
    ed.commands.undoInputRule()
    expect(text(ed)).toBe('Perchè ')
  })

  it('spente: il testo resta com’è', () => {
    prefs = { ...prefs, maiuscole: false, apostrofo: false, correzioni: false, punteggiatura: false, virgolette: 'dritte' }
    const ed = make()
    type(ed, `era "qui" perchè l'ho... detto -- `)
    expect(text(ed)).toBe(`era "qui" perchè l'ho... detto -- `)
  })

  it('correzioni personali', () => {
    prefs = { ...prefs, personali: 'pavonr → Pavonir' }
    const ed = make()
    type(ed, 'gioca a pavonr.')
    expect(text(ed)).toBe('Gioca a Pavonir.')
  })
})
