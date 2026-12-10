// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { LinguaMark } from './linguaMark'
import { blockText } from './proofing'

let ed: Editor | null = null
afterEach(() => ed?.destroy())

function make(md: string): Editor {
  ed = new Editor({ extensions: [StarterKit, Markdown, LinguaMark], content: md, contentType: 'markdown' })
  return ed
}

describe("testo in lingua nell'editor", () => {
  it('il Markdown si legge e si riscrive uguale', () => {
    const md = 'Disse <span data-lingua="Elfico" title="vieni con me">tuleth **ar** nin</span>, poi tacque.'
    const e = make(md)
    expect(e.getMarkdown().trim()).toBe(md)
    const marks = e.state.doc.firstChild!.child(1).marks
    expect(marks.map((m) => [m.type.name, m.attrs.lingua, m.attrs.it])).toEqual([['lingua', 'Elfico', 'vieni con me']])
  })
  it('senza italiano e con virgolette nel nome', () => {
    const md = 'A <span data-lingua="Alto &quot;elfico&quot;">x</span>'
    expect(make(md).getMarkdown().trim()).toBe(md)
  })
  it('il correttore non vede il testo in lingua', () => {
    const e = make('ciao <span data-lingua="Elfico">tuleth</span> qui')
    expect(blockText(e.state.doc.firstChild!, true)).toBe('ciao ￼￼￼￼￼￼ qui')
    expect(blockText(e.state.doc.firstChild!)).toBe('ciao tuleth qui')
  })
  it('si mette e si toglie con i comandi', () => {
    const e = make('uno due')
    e.chain().setTextSelection({ from: 5, to: 8 }).setMark('lingua', { lingua: 'Nanico', it: 'due' }).run()
    expect(e.getMarkdown().trim()).toBe('uno <span data-lingua="Nanico" title="due">due</span>')
    e.chain().setTextSelection({ from: 5, to: 8 }).unsetMark('lingua').run()
    expect(e.getMarkdown().trim()).toBe('uno due')
  })
})
