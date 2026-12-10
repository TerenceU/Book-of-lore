// @vitest-environment happy-dom
// Tradurre il testo selezionato nell'editor, ritradurlo, rimettere l'italiano, togliere il segno.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { LinguaMark } from './linguaMark'
import { vociLingue } from './linguaAzioni'
import { nuovaLingua, scriviLingua } from '@shared/lingue/lingua'
import { vault } from '../store'
import type { MenuItem } from '../ui/dialogs'

let ed: Editor | null = null
let files: Record<string, string> = {}
const toasts: string[] = []
let mondo = 0

beforeEach(() => {
  const l = nuovaLingua('manuale')
  l.grammatica.togliArticoli = true
  l.voci.push({ it: 'casa', parola: 'dom' }, { it: 'grande', parola: 'mag' })
  files = { '.bookoflore/lingue/abc.json': scriviLingua(l) }
  ;(window as unknown as { lore: unknown }).lore = {
    readAux: async (p: string) => files[p] ?? null,
    writeAux: async (p: string, t: string) => void (files[p] = t)
  }
  vault.load({
    root: `C:/ed${++mondo}`,
    folders: ['Lingue'],
    files: [{ path: 'Lingue/Elfico.md', text: '---\nid: abc\ntipo: lingue\n---\n', mtime: 0 }]
  } as unknown as Parameters<typeof vault.load>[0])
  toasts.length = 0
})
afterEach(() => ed?.destroy())

const make = (md: string): Editor =>
  (ed = new Editor({ extensions: [StarterKit, Markdown, LinguaMark], content: md, contentType: 'markdown' }))
const cerca = (items: MenuItem[], label: string): MenuItem | undefined => {
  for (const i of items) {
    if (i.label === label) return i
    const c = i.children && cerca(i.children, label)
    if (c) return c
  }
  return undefined
}
const trova = (items: MenuItem[], label: string): MenuItem => {
  const i = cerca(items, label)
  if (!i) throw new Error(`manca «${label}» in ${JSON.stringify(items.map((x) => x.label))}`)
  return i
}
const fine = (): Promise<void> => new Promise((r) => setTimeout(r, 20))

describe('lingue nell’editor', () => {
  it('traduce la selezione e la segna, poi rimette l’italiano', async () => {
    const e = make('Vide la casa grande. Poi')
    e.commands.setTextSelection({ from: 5, to: 21 })
    trova(
      vociLingue(e, (m) => toasts.push(m)),
      'Elfico'
    ).action!()
    await fine()
    expect(e.getMarkdown().trim()).toBe('Vide <span data-lingua="Elfico" title="la casa grande.">dom mag.</span> Poi')
    expect(toasts[0]).toMatch(/Tradotto in Elfico/)
    // il cursore dentro il testo in lingua
    e.commands.setTextSelection(8)
    const items = vociLingue(e, (m) => toasts.push(m))
    expect(items[0].label).toBe('🗣 Elfico: «la casa grande.»')
    trova(items, 'Rimetti l’italiano').action!()
    expect(e.getMarkdown().trim()).toBe('Vide la casa grande. Poi')
  })
  it('segna senza tradurre e toglie il segno', () => {
    const e = make('uno due')
    e.commands.setTextSelection({ from: 5, to: 8 })
    const segna = trova(
      vociLingue(e, () => {}),
      'Segna come scritto in'
    )
    segna.children![0].action!()
    expect(e.getMarkdown().trim()).toBe('uno <span data-lingua="Elfico">due</span>')
    e.commands.setTextSelection(6)
    trova(
      vociLingue(e, () => {}),
      'Togli il segno di lingua'
    ).action!()
    expect(e.getMarkdown().trim()).toBe('uno due')
  })
  it('senza selezione né testo in lingua: solo un suggerimento', () => {
    const e = make('uno')
    e.commands.setTextSelection(2)
    expect(vociLingue(e, () => {}).map((i) => i.disabled)).toEqual([true])
  })
})
