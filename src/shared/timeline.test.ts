import { describe, expect, it } from 'vitest'
import { DATE_PAIRS, buildTimeline, groupByEra } from './timeline'
import { TYPES } from './schema'
import { Calendar } from './calendar'

const cal: Calendar = { ere: [{ numero: 4, nome: 'Era delle sottospecie', inizio: 0, fine: 4039 }], mesi: [] }

const notes = [
  { path: 'Eventi/La piaga.md', title: 'La piaga', type: 'eventi', fm: { inizio: 'Anno: 1232 Era: 4', fine: 'Anno:1832 Era: 4' } },
  { path: 'Eventi/La creazione.md', title: 'La creazione', type: 'eventi', fm: { inizio: 'Anno: 0 Era: 1', fine: 'In corso' } },
  { path: 'Eventi/Senza data.md', title: 'Senza data', type: 'eventi', fm: {} },
  { path: 'Personaggi/Lorna.md', title: 'Lorna', type: 'personaggi', fm: { nascita: 'Anno: 1454 Era: 4' } },
  { path: 'Personaggi/Ruben.md', title: 'Ruben', type: 'personaggi', fm: { morte: 'Era: 4 Anno: 1397' } },
  { path: 'Luoghi/Fertin.md', title: 'Fertin', type: 'luoghi', fm: { fondazione: '0/0/0', fine: 'still living' } },
  { path: 'Note/Ere.md', title: 'Ere', type: 'note', fm: {} }
]

describe('linea del tempo', () => {
  it('voci in ordine con inizio, fine e durata', () => {
    const t = buildTimeline(notes, cal)
    expect(t.items.map((i) => `${i.label} ${i.title}`)).toEqual([
      'Inizio La creazione',
      'Inizio La piaga',
      'Morte Ruben',
      'Nascita Lorna',
      'Fine La piaga'
    ])
    expect(t.items[1].years).toBe(600)
    expect(t.items[0].end?.ongoing).toBe(true)
    // ogni voce sa da quale campo viene, per poterla correggere dalla linea del tempo
    expect(t.items.map((i) => i.field)).toEqual(['inizio', 'inizio', 'morte', 'nascita', 'fine'])
    expect(t.items[1].endField).toBe('fine')
    expect(t.undated.map((u) => `${u.title}.${u.field}`)).toEqual(['Senza data.inizio'])
    expect(t.unreadable.map((u) => `${u.title}.${u.field}`)).toEqual(['Fertin.fondazione'])
  })

  it('filtra per tipo e raggruppa per era', () => {
    const t = buildTimeline(notes, cal, new Set(['eventi']))
    expect(groupByEra(t.items).map((g) => [g.era, g.items.length])).toEqual([
      [1, 1],
      [4, 2]
    ])
  })
})

describe('date per tutti i tipi', () => {
  it('le razze nascono e si estinguono', () => {
    const t = buildTimeline(
      [{ path: 'Razze/Elfi.md', title: 'Elfi', type: 'razze', fm: { origine: 'Anno 10 Era 4', estinzione: 'Anno 900 Era 4' } }],
      cal
    )
    expect(t.items.map((i) => `${i.label} ${i.title}`)).toEqual(['Origine Elfi', 'Estinzione Elfi'])
    expect(t.items[0].years).toBe(890)
  })

  it('ogni tipo ha i suoi due campi data nel modulo', () => {
    for (const ty of TYPES) {
      const p = DATE_PAIRS[ty.id]
      expect(p, ty.id).toBeTruthy()
      const keys = ty.fields.filter((f) => f.kind === 'date').map((f) => f.key)
      expect(keys, ty.id).toEqual(expect.arrayContaining([p.start, p.end]))
    }
  })
})
