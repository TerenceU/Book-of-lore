// Prova del rigeneratore di virgolette su un libro vero: DOCX=percorso QUOTES_OUT=file [STILE=caporali|alte|dritte] npx vitest run quotes.data
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { docxToMarkdown } from './manuscriptFile'
import { convertQuotes } from '@shared/quotes'
import type { QuoteStyle } from '@shared/autocorrect'

const file = process.env.DOCX

describe.skipIf(!file)('virgolette su un libro vero', () => {
  it('riscrive e segnala i dubbi', async () => {
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const style = (process.env.STILE as QuoteStyle) ?? 'caporali'
    const r = convertQuotes(md, style)
    // il testo resta uguale tranne le virgolette
    const strip = (s: string): string => s.replace(/[«»“”„‘’"]/g, '')
    expect(strip(r.text)).toBe(strip(md))
    expect(convertQuotes(r.text, style).changed).toBe(0)
    // cosa è cambiato: alcuni esempi
    const before = md.split('\n')
    const after = r.text.split('\n')
    const examples = before.flatMap((l, i) => (l !== after[i] ? [`- ${l.slice(0, 160)}\n+ ${after[i].slice(0, 160)}`] : [])).slice(0, 40)
    const out = [
      `Stile ${style}: ${r.changed} virgolette cambiate, ${r.issues.length} dubbi`,
      '## Dubbi',
      ...r.issues.map((i) => `riga ${i.line}${i.skipped ? ' (lasciato)' : ''}: ${i.why}\n   ${i.text}`),
      '## Esempi',
      ...examples
    ]
    writeFileSync(process.env.QUOTES_OUT ?? 'quotes.txt', out.join('\n'))
  }, 60000)
})
