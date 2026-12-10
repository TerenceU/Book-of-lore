// Prova della ricerca dei tic su un libro vero: DOCX=percorso TIC_OUT=file [TIC_LIVELLO=bassa|media|alta] npx vitest run tics.data
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it } from 'vitest'
import { docxToMarkdown } from './manuscriptFile'
import { tokenize } from '@shared/proofing'
import { DEFAULT_TIC_SETTINGS, FreqList, TicMatcher, findTics, markdownParagraphs, type TicSensitivity } from '@shared/tics'

const file = process.env.DOCX

describe.skipIf(!file)('tic su un libro vero', () => {
  it('elenca i tic', async () => {
    const buf = readFileSync(file!)
    const md = await docxToMarkdown(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))
    const paras = markdownParagraphs(md)
    const freq = new FreqList(readFileSync(join(__dirname, 'spell/freq/it_freq.txt'), 'utf8'))
    const t0 = performance.now()
    const tics = findTics(paras, tokenize, {
      settings: { ...DEFAULT_TIC_SETTINGS, sensibilita: (process.env.TIC_LIVELLO as TicSensitivity) ?? 'media' },
      freq
    })
    const ms = performance.now() - t0
    const m = new TicMatcher(tics)
    const t1 = performance.now()
    let hits = 0
    for (const p of paras) hits += m.match(p, tokenize(p)).length
    const ms2 = performance.now() - t1
    const out = [`${paras.length} paragrafi, ricerca ${Math.round(ms)} ms, evidenziazione ${Math.round(ms2)} ms, ${hits} segni`]
    for (const t of tics) out.push(`[${t.kind}] ${t.label} — ${t.count} — ${t.why}`)
    writeFileSync(process.env.TIC_OUT ?? 'tics.txt', out.join('\n'))
  }, 120000)
})
