// Prova sui dati veri: si attiva solo con VAULT=cartella di un mondo.
import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { parseNote } from './note'
import { typeOf } from './schema'
import { buildTimeline } from './timeline'
import { cleanCalendar, formatDate } from './calendar'

const root = process.env.VAULT
describe.skipIf(!root)('linea del tempo (dati veri)', () => {
  it('legge le date', () => {
    const notes: Parameters<typeof buildTimeline>[0] = []
    const walk = (dir: string): void => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name.startsWith('.')) continue
        const p = path.join(dir, e.name)
        if (e.isDirectory()) walk(p)
        else if (e.name.endsWith('.md')) {
          const rel = path.relative(root!, p).split(path.sep).join('/')
          const n = parseNote(fs.readFileSync(p, 'utf8'))
          notes.push({ path: rel, title: e.name.slice(0, -3), type: typeOf(rel, n.frontmatter.tipo)?.id, fm: n.frontmatter })
        }
      }
    }
    walk(root!)
    const calFile = path.join(root!, '.bookoflore', 'calendario.json')
    const cal = cleanCalendar(fs.existsSync(calFile) ? JSON.parse(fs.readFileSync(calFile, 'utf8')) : null)
    const t = buildTimeline(notes, cal)
    for (const i of t.items)
      console.log(`${formatDate(i.date, cal).padEnd(20)} ${i.label.padEnd(10)} ${i.title}${i.years !== undefined ? ` (${i.years} anni)` : ''}`)
    console.log('senza data:', t.undated.map((u) => u.title).join(', ') || '-')
    console.log('non comprese:', t.unreadable.map((u) => `${u.title}.${u.field}="${u.raw}"`).join(', ') || '-')
    expect(t.items.length).toBeGreaterThan(0)
  })
})
