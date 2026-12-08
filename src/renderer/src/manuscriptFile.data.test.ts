// Prova su un .docx vero: DOCX=percorso npx vitest run manuscriptFile.data
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { docxToMarkdown } from './manuscriptFile'
import { splitManuscript } from '@shared/manuscript'

const file = process.env.DOCX

describe.skipIf(!file)('importazione di un .docx vero', () => {
  it('trova capitoli e scene', async () => {
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const chapters = splitManuscript(md, 'md', 'libro')
    console.log(md.slice(0, 1500))
    for (const c of chapters) console.log(`${c.title}: ${c.scenes.map((s) => `${s.title} (${s.body.length})`).join(', ')}`)
    expect(chapters.length).toBeGreaterThan(0)
  }, 60000)
})

describe.skipIf(!file)('andata e ritorno di un .docx vero', () => {
  it('importa, esporta e reimporta senza perdere capitoli né testo', async () => {
    const { buildDocx } = await import('@shared/docxExport')
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const first = splitManuscript(md, 'md', 'libro')
    const book = {
      kind: 'group' as const,
      level: 'libro' as const,
      name: 'Libro',
      children: first.map((c) => ({
        kind: 'group' as const,
        level: 'capitolo' as const,
        name: c.title,
        children: c.scenes.map((s) => ({ kind: 'scene' as const, name: s.title, body: s.body, children: [] }))
      }))
    }
    const again = splitManuscript(await docxToMarkdown(await buildDocx(book, { titlePage: true, sceneTitles: false })), 'md', 'libro')
    expect(again.map((c) => c.title)).toEqual(first.map((c) => c.title))
    const words = (cs: typeof first): number => cs.flatMap((c) => c.scenes).reduce((a, s) => a + s.body.split(/\s+/).length, 0)
    console.log('parole prima/dopo', words(first), words(again))
    expect(Math.abs(words(again) - words(first))).toBeLessThan(words(first) * 0.01)
  }, 120000)
})
