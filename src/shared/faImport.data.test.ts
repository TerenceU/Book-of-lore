// Prova sui dati veri: si attiva solo con FA_EXPORT=cartella con i .txt di Fantasia Archive.
// Con FA_OUT=cartella scrive anche le schede convertite.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { convertFa, parseFaExport, FaBlueprint } from './faImport'

const src = process.env.FA_EXPORT
describe.skipIf(!src)('importazione FA (dati veri)', () => {
  it('converte tutto', () => {
    const docs: Record<string, ReturnType<typeof parseFaExport>> = {}
    let blueprints: FaBlueprint[] = []
    for (const f of fs.readdirSync(src!)) {
      if (!f.endsWith('.txt')) continue
      const list = parseFaExport(fs.readFileSync(path.join(src!, f), 'utf8'))
      const name = f.slice(0, -4)
      if (name === 'blueprints') blueprints = list as unknown as FaBlueprint[]
      else if (name !== 'project-data') docs[name] = list
    }
    const res = convertFa({ blueprints, docs })
    console.log(res.counts, res.files.length, 'file')
    console.log(res.warnings.join('\n'))
    expect(res.files.length).toBeGreaterThan(0)
    const out = process.env.FA_OUT
    if (out) {
      for (const e of fs.existsSync(out) ? fs.readdirSync(out) : []) fs.rmSync(path.join(out, e), { recursive: true, force: true })
      for (const f of res.files) {
        const p = path.join(out, f.path)
        fs.mkdirSync(path.dirname(p), { recursive: true })
        fs.writeFileSync(p, f.text)
      }
    }
  })
})
