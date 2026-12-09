// Prova delle regole blu su un libro vero: DOCX=percorso GRAM_OUT=file npx vitest run grammar.data
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, it } from 'vitest'
import { docxToMarkdown } from './manuscriptFile'
import { grammarHints, tokenize } from '@shared/proofing'

const file = process.env.DOCX

describe.skipIf(!file)('regole blu su un libro vero', () => {
  it('elenca le segnalazioni', async () => {
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const byWhy = new Map<string, string[]>()
    for (const para of md.split(/\n+/)) {
      const text = para.replace(/^#+\s*/, '').replace(/[*_]/g, '')
      for (const h of grammarHints(text, tokenize(text), { accents: true, sentences: true, doubts: true })) {
        const why = h.why.replace(/«[^»]*»/g, '«…»')
        const ctx = `${text.slice(Math.max(0, h.from - 30), h.from)}[${text.slice(h.from, h.to)}→${h.fix}]${text.slice(h.to, h.to + 30)}`
        byWhy.set(why, [...(byWhy.get(why) ?? []), ctx])
      }
    }
    const out = [...byWhy].sort((a, b) => b[1].length - a[1].length).map(([w, l]) => `## ${w} (${l.length})\n${l.slice(0, 40).join('\n')}`)
    writeFileSync(process.env.GRAM_OUT ?? 'gram.txt', out.join('\n\n'))
  }, 120000)
})
