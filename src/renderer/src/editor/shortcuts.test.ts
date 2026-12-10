// @vitest-environment happy-dom
// Le scorciatoie di formattazione nell'editor vero: si «premono» come la tastiera italiana.
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Shortcuts } from './shortcuts'
import { EDITOR_SHORTCUTS, comboText, hintText, matches } from '../shortcuts'

let editor: Editor | null = null
/** L'HTML senza il paragrafo vuoto che Tiptap lascia in fondo. */
const html = (ed: Editor): string => ed.getHTML().replace(/<p><\/p>$/, '')

function make(html: string): Editor {
  editor = new Editor({ extensions: [StarterKit, Shortcuts], content: html })
  return editor
}

/** Preme Ctrl (+ altro) col tasto fisico `code`; `key` è il carattere della tastiera italiana. */
function press(ed: Editor, code: string, key: string, mods: { shift?: boolean; alt?: boolean } = {}): boolean {
  const ev = new KeyboardEvent('keydown', { code, key, ctrlKey: true, shiftKey: !!mods.shift, altKey: !!mods.alt, bubbles: true, cancelable: true })
  return ed.view.someProp('handleKeyDown', (f) => f(ed.view, ev)) ?? false
}

afterEach(() => {
  editor?.destroy()
  editor = null
})

describe('scorciatoie dell\'editor', () => {
  it('Ctrl+I mette in corsivo la selezione', () => {
    const ed = make('<p>Lorna corre</p>')
    ed.commands.setTextSelection({ from: 1, to: 6 })
    expect(press(ed, 'KeyI', 'i')).toBe(true)
    expect(html(ed)).toBe('<p><em>Lorna</em> corre</p>')
    press(ed, 'KeyI', 'i')
    expect(html(ed)).toBe('<p>Lorna corre</p>')
  })

  it('Ctrl+B grassetto, Ctrl+Maiusc+B citazione', () => {
    const ed = make('<p>Lorna</p>')
    ed.commands.selectAll()
    press(ed, 'KeyB', 'b')
    expect(html(ed)).toBe('<p><strong>Lorna</strong></p>')
    press(ed, 'KeyB', 'B', { shift: true })
    expect(html(ed)).toBe('<blockquote><p><strong>Lorna</strong></p></blockquote>')
  })

  it('Ctrl+1/2/3 titoli e Ctrl+0 testo normale', () => {
    const ed = make('<p>Capitolo</p>')
    ed.commands.setTextSelection(2)
    press(ed, 'Digit2', '2')
    expect(html(ed)).toBe('<h2>Capitolo</h2>')
    press(ed, 'Digit0', '0')
    expect(html(ed)).toBe('<p>Capitolo</p>')
  })

  it('Ctrl+Maiusc+8 fa l\'elenco anche se sulla tastiera italiana Maiusc+8 è «(»', () => {
    const ed = make('<p>uno</p>')
    ed.commands.setTextSelection(2)
    press(ed, 'Digit8', '(', { shift: true })
    expect(html(ed)).toBe('<ul><li><p>uno</p></li></ul>')
  })

  it('i tasti senza scorciatoia passano oltre', () => {
    const ed = make('<p>uno</p>')
    expect(press(ed, 'KeyQ', 'q')).toBe(false)
    // Ctrl+Alt+I non è Ctrl+I
    expect(press(ed, 'KeyI', 'i', { alt: true })).toBe(false)
  })
})

describe('testi delle scorciatoie', () => {
  it('suggerimento e etichetta', () => {
    expect(comboText(EDITOR_SHORTCUTS.bulletList.combo)).toBe('Ctrl+Maiusc+8')
    expect(hintText(EDITOR_SHORTCUTS.bulletList.combo)).toBe('⇧8')
    expect(hintText({ code: 'KeyK', key: 'K', alt: true })).toBe('Alt+K')
    expect(matches({ key: 'i', code: 'KeyI', ctrlKey: false, metaKey: true, altKey: false, shiftKey: false }, EDITOR_SHORTCUTS.italic.combo)).toBe(true)
  })

  it('nessuna combinazione usata due volte', () => {
    const all = Object.values(EDITOR_SHORTCUTS).map((s) => comboText(s.combo))
    expect(new Set(all).size).toBe(all.length)
  })
})

describe('tastiera Colemak', () => {
  it('conta la lettera scritta, non la posizione del tasto', () => {
    const ed = make('<p>Lorna</p>')
    ed.commands.selectAll()
    // in Colemak la «i» sta dove in QWERTY c'è la «L»
    expect(press(ed, 'KeyL', 'i')).toBe(true)
    expect(html(ed)).toBe('<p><em>Lorna</em></p>')
    // e il tasto fisico «I» scrive «u»: sottolineato, non corsivo
    press(ed, 'KeyI', 'u')
    expect(html(ed)).toBe('<p><em><u>Lorna</u></em></p>')
  })
})
