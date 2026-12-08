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
