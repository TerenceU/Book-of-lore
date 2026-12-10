// @vitest-environment happy-dom
// Rigenera virgolette: anteprima, poi una versione di ogni scena e il testo riscritto (file in memoria).
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { LoreApi } from '@shared/api'
import { parseNote } from '@shared/note'
import { vault } from '../store'
import { setEditorPrefs } from '../editorPrefs'
import { DialogProvider } from './dialogs'
import { QuotesDialog } from './QuotesDialog'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let files: Map<string, string>
let aux: Map<string, string>

const S1 = 'Manoscritto/Lorna/Capitolo 1/Il risveglio.md'
const S2 = 'Manoscritto/Lorna/Capitolo 1/Il mercato.md'
const S3 = 'Manoscritto/Lorna/Capitolo 2/La lettera.md'

beforeEach(() => {
  files = new Map([
    [S1, '---\nid: s1\nordine: 1\n---\n\n"Ciao," disse Lorna. “Che bel giorno.”\n'],
    [S2, '---\nordine: 2\n---\n\nAll’osteria c’era un po’ di gente.\n'],
    [S3, '---\nid: s3\nordine: 1\n---\n\n«Ti scrivo dal fronte.\n\nPoi "basta.\n']
  ])
  aux = new Map()
  const lore: Partial<LoreApi> = {
    write: async (p, t) => (files.set(p, t), Date.now()),
    listAux: async (dir) => [...aux.keys()].filter((p) => p.startsWith(dir + '/')).map((p) => p.slice(dir.length + 1)),
    readAux: async (p) => aux.get(p) ?? null,
    writeAux: async (p, t) => void aux.set(p, t),
    deleteAux: async (p) => void aux.delete(p)
  }
  ;(window as unknown as { lore: Partial<LoreApi> }).lore = lore
  vault.load({
    root: 'mondo',
    files: [...files].map(([path, text]) => ({ path, text, mtime: 1 })),
    folders: ['Manoscritto', 'Manoscritto/Lorna', 'Manoscritto/Lorna/Capitolo 1', 'Manoscritto/Lorna/Capitolo 2']
  })
  setEditorPrefs({ virgolette: 'caporali' })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

const render = (props: Parameters<typeof QuotesDialog>[0]): void =>
  act(() => root.render(createElement(DialogProvider, null, createElement(QuotesDialog, props))))
const button = (text: string): HTMLButtonElement => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes(text))!

describe('Rigenera virgolette', () => {
  it('anteprima: scene e virgolette che cambiano, dubbi', () => {
    render({ onClose: () => undefined })
    expect(document.querySelector('.quotes-summary')!.textContent).toContain('Cambiano 4 virgolette in 1 scena su 3')
    const doubts = [...document.querySelectorAll('.quotes-doubts li')].map((li) => li.textContent)
    expect(doubts).toHaveLength(2)
    expect(doubts[0]).toContain('La lettera')
    // cambiando stile cambia l'anteprima (ed è la stessa preferenza della correzione mentre si scrive)
    act(() => button('Alte').click())
    expect(document.querySelector('.quotes-summary')!.textContent).toContain('Cambiano 3 virgolette in 2 scene su 3')
  })

  it('salva una versione e poi riscrive; la scena senza id lo riceve', async () => {
    files.set(S2, '---\nordine: 2\n---\n\n"Sì," rispose.\n')
    vault.apply({ kind: 'change', path: S2, text: files.get(S2)!, mtime: 2 })
    let closed = false
    render({ onClose: () => (closed = true), scope: { path: 'Manoscritto/Lorna/Capitolo 1', name: 'Capitolo 1' } })
    await act(async () => button('Rigenera 2 scene').click())
    expect(closed).toBe(true)
    expect(parseNote(files.get(S1)!).body.trim()).toBe('«Ciao,» disse Lorna. «Che bel giorno.»')
    const s2 = parseNote(files.get(S2)!)
    expect(s2.body.trim()).toBe('«Sì,» rispose.')
    expect(typeof s2.frontmatter.id).toBe('string')
    // le versioni hanno il testo di prima
    const versions = [...aux].filter(([p]) => p.includes('prima di rigenerare le virgolette'))
    expect(versions).toHaveLength(2)
    expect(versions.map(([, t]) => t)).toContain('---\nid: s1\nordine: 1\n---\n\n"Ciao," disse Lorna. “Che bel giorno.”\n')
    expect(versions.some(([p]) => p.includes(String(s2.frontmatter.id)))).toBe(true)
    // fuori dal capitolo non si tocca niente
    expect(files.get(S3)).toContain('Poi "basta.')
  })
})
