import { describe, expect, it } from 'vitest'
import {
  calendarFromEraNotes,
  eraClashes,
  eraNameFromTitle,
  eraNoteDates,
  eraNotes,
  eraNumberOf,
  eraPages,
  eraTitle,
  erasWithoutNote,
  noteYear
} from './ere'
import type { Calendar } from './calendar'

const cal: Calendar = {
  ere: [
    { numero: 1, nome: 'Era del Sale', inizio: 0, fine: 900, mesi: [{ nome: 'Gero', giorni: 40 }] },
    { numero: 2, nome: '' }
  ],
  mesi: []
}
const page = (path: string, fm: Record<string, unknown>): { path: string; title: string; fm: Record<string, unknown> } => ({
  path: `Eventi/Ere/${path}.md`,
  title: path,
  fm
})

describe('ere come schede', () => {
  it('legge il numero dell’era dal frontmatter', () => {
    expect(eraNumberOf({ era: 3 })).toBe(3)
    expect(eraNumberOf({ era: '4' })).toBe(4)
    expect(eraNumberOf({ era: 'quarta' })).toBeUndefined()
    expect(eraNumberOf({})).toBeUndefined()
  })

  it('titolo e nome: «Era N» vuol dire senza nome', () => {
    expect(eraTitle({ numero: 2, nome: '' })).toBe('Era 2')
    expect(eraTitle({ numero: 1, nome: 'Era del Sale' })).toBe('Era del Sale')
    expect(eraNameFromTitle('Era 2', 2)).toBe('')
    expect(eraNameFromTitle('Era 3', 2)).toBe('Era 3')
  })

  it('una scheda per numero; le ere senza scheda; i numeri doppi', () => {
    const pages = eraPages([page('b', { era: 1 }), page('a', { era: 1 }), { path: 'Eventi/Guerra.md', title: 'Guerra', fm: {} }])
    expect([...eraNotes(pages).values()].map((n) => n.path)).toEqual(['Eventi/Ere/a.md'])
    expect(erasWithoutNote(cal, eraNotes(pages)).map((e) => e.numero)).toEqual([2])
    expect([...eraClashes(pages).keys()]).toEqual([1])
    // con due schede sullo stesso numero il calendario non cambia
    expect(calendarFromEraNotes(cal, pages)).toBeNull()
  })

  it('all’apertura: nomi dai titoli, ere nuove, anni vuoti tenuti, schede legate per id', () => {
    const pages = eraPages([
      page('Era della Cenere', { id: 'a', era: 1 }),
      page('Era 2', { id: 'b', era: 2 }),
      page('Era dei Draghi', { id: 'c', era: 3 })
    ])
    const next = calendarFromEraNotes(cal, pages, true)!
    expect(next.ere).toEqual([
      { numero: 1, nome: 'Era della Cenere', inizio: 0, fine: 900, mesi: [{ nome: 'Gero', giorni: 40 }], pagina: 'a' },
      { numero: 2, nome: '', pagina: 'b' },
      { numero: 3, nome: 'Era dei Draghi', pagina: 'c' }
    ])
    expect(calendarFromEraNotes(next, pages, true)).toBeNull()
  })

  it('Inizio e Fine della scheda diventano gli anni dell’era', () => {
    const pages = eraPages([
      page('Era del Sale', { era: 1, inizio: 'Anno 0, Era 1', fine: '1200' }),
      page('Era 2', { era: 2, inizio: 'boh', fine: 'in corso' })
    ])
    const next = calendarFromEraNotes(cal, pages)!
    expect(next.ere[0]).toMatchObject({ numero: 1, inizio: 0, fine: 1200 })
    // «boh» non si capisce: l'inizio resta com'era; «in corso»: nessuna fine
    expect(next.ere[1]).toEqual({ numero: 2, nome: '' })

    // campo vuoto: toglie l'anno, se non si chiede di tenerlo (all'apertura)
    const empty = eraPages([page('Era del Sale', { era: 1 })])
    expect(calendarFromEraNotes(cal, empty)!.ere[0]).toEqual({ numero: 1, nome: 'Era del Sale', mesi: [{ nome: 'Gero', giorni: 40 }] })
    expect(calendarFromEraNotes(cal, empty, true)).toBeNull()
  })

  it('cambiando il numero nella scheda l’era si sposta con i suoi mesi', () => {
    const linked: Calendar = {
      ere: [
        { numero: 1, nome: 'Era del Sale', inizio: 0, fine: 900, mesi: [{ nome: 'Gero', giorni: 40 }], pagina: 'a' },
        { numero: 2, nome: 'Era del Ferro', pagina: 'b' }
      ],
      mesi: []
    }
    // si scambiano 1 e 2
    const pages = eraPages([
      page('Era del Sale', { id: 'a', era: 2, inizio: 'Anno 0, Era 1', fine: 'Anno 900, Era 1' }),
      page('Era del Ferro', { id: 'b', era: 1 })
    ])
    const next = calendarFromEraNotes(linked, pages)!
    expect(next.ere).toEqual([
      { numero: 1, nome: 'Era del Ferro', pagina: 'b' },
      { numero: 2, nome: 'Era del Sale', inizio: 0, fine: 900, mesi: [{ nome: 'Gero', giorni: 40 }], pagina: 'a' }
    ])
    // le date della scheda dicono ancora «Era 1»: si riscrivono col numero nuovo
    expect(eraNoteDates(next.ere[1], pages[1], next)).toEqual({ inizio: 'Anno 0, Era 2', fine: 'Anno 900, Era 2' })
  })

  it('dal calendario alla scheda', () => {
    expect(eraNoteDates(cal.ere[0], { inizio: '', fine: '' }, cal)).toEqual({ inizio: 'Anno 0, Era 1', fine: 'Anno 900, Era 1' })
    expect(eraNoteDates(cal.ere[0], { inizio: 'Anno 0, Era 1', fine: '900' }, cal)).toBeNull()
    expect(eraNoteDates({ numero: 2, nome: '' }, { inizio: '', fine: 'Anno 30' }, cal)).toEqual({ fine: null })
    expect(noteYear('Anno 0, Era 1', cal)).toBe(0)
  })
})
