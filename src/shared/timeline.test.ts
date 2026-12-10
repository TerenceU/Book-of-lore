import { describe, expect, it } from 'vitest'
import { DATE_PAIRS, ageMatches, buildTimeline, computedAge, dateInEra, groupByEra } from './timeline'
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

describe('date scritte rilasciando una scheda su un’era', () => {
  const cal = { ere: [{ numero: 4, nome: 'Era del Sale' }], mesi: [{ nome: 'Gero', giorni: 30 }], eraPredefinita: 1 }
  it('basta l’anno: l’era si aggiunge', () => {
    expect(dateInEra('1441', 4, cal)).toBe('1441, Era 4')
    expect(dateInEra(' 12 Gero 1441 ', 4, cal)).toBe('12 Gero 1441, Era 4')
  })
  it('se l’era è scritta, o la data è vuota o «in corso», resta com’è', () => {
    expect(dateInEra('1441 E2', 4, cal)).toBe('1441 E2')
    expect(dateInEra('', 4, cal)).toBe('')
    expect(dateInEra('in corso', 4, cal)).toBe('in corso')
    expect(dateInEra('1441', undefined, cal)).toBe('1441')
  })
})

describe('età dei personaggi', () => {
  const cal: Calendar = {
    ere: [
      { numero: 3, nome: '', inizio: 0, fine: 999 },
      { numero: 4, nome: '' }
    ],
    mesi: []
  }
  it('da nascita e morte, anche attraverso le ere', () => {
    expect(computedAge({ nascita: 'Anno 1441, Era 4', morte: 'Anno 1503, Era 4' }, cal)).toBe(62)
    expect(computedAge({ nascita: 'Anno 990, Era 3', morte: 'Anno 20, Era 4' }, cal)).toBe(30)
  })
  it('non si dice se manca qualcosa', () => {
    expect(computedAge({ nascita: 'Anno 1441, Era 4' }, cal)).toBeUndefined()
    expect(computedAge({ nascita: 'Anno 1441, Era 4', morte: 'in corso' }, cal)).toBeUndefined()
    // l'era 4 non ha fine: dall'era 4 all'era 5 non si sa quanti anni passano
    expect(computedAge({ nascita: 'Anno 10, Era 4', morte: 'Anno 3, Era 5' }, cal)).toBeUndefined()
  })
  it('un’età già giusta non si riscrive', () => {
    expect(ageMatches('62 anni', 62)).toBe(true)
    expect(ageMatches(62, 62)).toBe(true)
    expect(ageMatches('', 62)).toBe(false)
  })
})
