// @vitest-environment happy-dom
// Misura dei tempi su un libro vero (scrittura nell'editor, salvataggio, albero del manoscritto, tic):
// DOCX=percorso npx vitest run perf.data
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { docxToMarkdown } from './manuscriptFile'
import { countText, splitManuscript } from '@shared/manuscript'
import { Proofing } from './editor/proofing'
import { WikiLink } from './editor/wikiLink'
import { createSpeller } from './spell/hunspell'
import { setSpeller } from './spell/lexicon'
import { vault } from './store'
import { msTree } from './libri'

const file = process.env.DOCX

function time(label: string, fn: () => void, runs = 5): number {
  fn()
  const t0 = performance.now()
  for (let i = 0; i < runs; i++) fn()
  const ms = (performance.now() - t0) / runs
  console.log(`${label}: ${ms.toFixed(2)} ms`)
  return ms
}

describe.skipIf(!file)('tempi su un libro vero', () => {
  it('misura', async () => {
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const chapters = splitManuscript(md, 'md', 'Libro')
    const dir = join(__dirname, 'spell/dict')
    setSpeller(await createSpeller(readFileSync(join(dir, '../vendor/hunspell.wasm')), readFileSync(join(dir, 'it_IT.aff')), readFileSync(join(dir, 'it_IT.dic'))))
    ;(window as unknown as { lore: unknown }).lore = { readSetting: async () => null, writeSetting: async () => undefined, write: async () => undefined }

    const files: { path: string; text: string; mtime: number }[] = []
    const folders = new Set<string>(['Manoscritto', 'Manoscritto/Libro'])
    chapters.forEach((c, i) => {
      const cd = `Manoscritto/Libro/${String(i + 1).padStart(2, '0')} ${c.title.replace(/[\\/:*?"<>|]/g, '')}`
      folders.add(cd)
      c.scenes.forEach((s, j) => files.push({ path: `${cd}/Scena ${j + 1}.md`, text: `---\nordine: ${j}\n---\n${s.body}`, mtime: 0 }))
    })
    for (let i = 0; i < 300; i++) files.push({ path: `Personaggi/P${i}.md`, text: `---\ntipo: personaggi\n---\nTesto [[P${(i + 1) % 300}]]`, mtime: 0 })
    folders.add('Personaggi')
    vault.load({ root: 'C:/m', folders: [...folders], files } as Parameters<typeof vault.load>[0])
    const scenes = files.filter((f) => f.path.startsWith('Manoscritto'))
    const longest = scenes.reduce((a, b) => (b.text.length > a.text.length ? b : a))
    const body = longest.text.replace(/^---[\s\S]*?---\n/, '')
    console.log(`${scenes.length} scene, la più lunga ${countText(body).words} parole`)

    time('msTree (albero del manoscritto)', () => msTree())
    time('indice collegamenti dopo un salvataggio', () => {
      vault.version++
      vault.resolve('P1')
    })
    time('countText della scena', () => countText(body))

    const ed = new Editor({
      extensions: [
        StarterKit,
        Markdown,
        WikiLink.configure({ onOpen: () => {}, exists: () => true }),
        Proofing.configure({
          spell: () => true,
          accents: () => true,
          sentences: () => true,
          style: () => ({ frasi: true, avverbi: true, semplici: true, passivo: true, ripetizioni: true, ripetizioniAmbito: 'paragrafo' }),
          world: () => true,
          onOpen: () => {}
        })
      ],
      content: body,
      contentType: 'markdown'
    })
    ed.commands.focus('end')
    time('un tasto nell\'editor (controlli accesi)', () => {
      const { from } = ed.state.selection
      ed.view.dispatch(ed.state.tr.insertText('a', from, from))
    }, 20)
    time('getMarkdown della scena', () => ed.getMarkdown())
    ed.destroy()
  }, 300000)
})
