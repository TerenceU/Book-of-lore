// @vitest-environment happy-dom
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
    const { createSpeller } = await import('./spell/hunspell')
    const { join } = await import('node:path')
    const dir = join(__dirname, 'spell/dict')
    const sp = await createSpeller(readFileSync(join(dir, '../vendor/hunspell.wasm')), readFileSync(join(dir, 'it_IT.aff')), readFileSync(join(dir, 'it_IT.dic')))
    const isWord = (w: string): boolean => sp.correct(w)
    const byWhy = new Map<string, string[]>()
    for (const para of md.split(/\n+/)) {
      const text = para.replace(/^#+\s*/, '').replace(/[*_]/g, '')
      for (const h of grammarHints(text, tokenize(text), { accents: true, sentences: true, doubts: true, isWord })) {
        const why = h.why.replace(/«[^»]*»/g, '«…»')
        const ctx = `${text.slice(Math.max(0, h.from - 30), h.from)}[${text.slice(h.from, h.to)}→${h.fix}]${text.slice(h.to, h.to + 30)}`
        byWhy.set(why, [...(byWhy.get(why) ?? []), ctx])
      }
    }
    const out = [...byWhy].sort((a, b) => b[1].length - a[1].length).map(([w, l]) => `## ${w} (${l.length})\n${l.slice(0, 40).join('\n')}`)
    writeFileSync(process.env.GRAM_OUT ?? 'gram.txt', out.join('\n\n'))
  }, 120000)
})

describe.skipIf(!file)('consigli di stile su un libro vero', () => {
  it('elenca i consigli', async () => {
    const { styleHints, readability } = await import('@shared/style')
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const byKind = new Map<string, string[]>()
    const paras = md.split(/\n+/).map((p) => p.replace(/^#+\s*/, '').replace(/[*_]/g, ''))
    for (const text of paras)
      for (const h of styleHints(text, tokenize(text), { frasi: true, avverbi: true, semplici: true, passivo: true }))
        byKind.set(h.kind, [...(byKind.get(h.kind) ?? []), text.slice(h.from, h.to).slice(0, 120)])
    const r = readability(paras.map((text) => ({ text, tokens: tokenize(text) })))
    const out = [`Gulpease ${r.gulpease}, ${r.words} parole, ${r.sentences} frasi`, ...[...byKind].map(([k, l]) => `## ${k} (${l.length})\n${l.slice(0, 25).join('\n')}`)]
    writeFileSync((process.env.GRAM_OUT ?? 'gram.txt') + '.stile.txt', out.join('\n\n'))
  }, 120000)
})
