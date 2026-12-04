import { describe, expect, it } from 'vitest'
import { Calendar, absoluteYear, cleanCalendar, compareDates, formatDate, monthsFor, parseDate, withEra, yearsBetween } from './calendar'

const cal: Calendar = {
  ere: [
    { numero: 1, nome: 'Era del Disegno', inizio: 0, fine: 219 },
    { numero: 2, nome: 'Era della generazione', inizio: 0, fine: 2132 },
    { numero: 3, nome: 'Era delle Grandi Distruzioni', inizio: 0, fine: 19309 },
    { numero: 4, nome: 'Era delle sottospecie', inizio: 0, fine: 4039 },
    { numero: 5, nome: '', inizio: 0, fine: 487 },
    { numero: 6, nome: '', inizio: 0, fine: 2911 },
    { numero: 7, nome: '', inizio: 0, fine: 3900 },
    { numero: 8, nome: '', inizio: 3901 }
  ],
  mesi: ['Gero', 'Fero', 'Maro', 'Apro', 'Magero', 'Giro', 'Luro', 'Agro', 'Sero', 'Otro', 'Noro', 'Dero', 'Undero', 'Quero'].map(
    (nome) => ({ nome, giorni: 40 })
  )
}

describe('lettura delle date', () => {
  it('le forme presenti nei dati di Polimorfeo', () => {
    expect(parseDate('Anno: 1441 Era: 4')).toEqual({ era: 4, year: 1441 })
    expect(parseDate('Anno:1832 Era: 4')).toEqual({ era: 4, year: 1832 })
    expect(parseDate('Anno: 20 Era:  1')).toEqual({ era: 1, year: 20 })
    expect(parseDate('Era 2 Anno 2098')).toEqual({ era: 2, year: 2098 })
    expect(parseDate('Era: 4 Anno: 1343')).toEqual({ era: 4, year: 1343 })
    expect(parseDate('01/10/1995')).toEqual({ day: 1, month: 10, year: 1995 })
    expect(parseDate('290')).toEqual({ year: 290 })
    expect(parseDate('0/0/0')).toBeUndefined()
    expect(parseDate('still living')).toEqual({ ongoing: true })
    expect(parseDate('In corso')).toEqual({ ongoing: true })
    expect(parseDate('Undefined')).toBeUndefined()
  })

  it('altre forme comode', () => {
    expect(parseDate('Anno 1441, Era 4')).toEqual({ era: 4, year: 1441 })
    expect(parseDate('1441 E4')).toEqual({ era: 4, year: 1441 })
    expect(parseDate('12 Gero 1441, Era 4', cal)).toEqual({ era: 4, year: 1441, month: 1, day: 12 })
    expect(parseDate('Magero 300 era delle sottospecie', cal)).toEqual({ era: 4, year: 300, month: 5 })
    expect(parseDate('3/2/50 Era 5')).toEqual({ era: 5, year: 50, month: 2, day: 3 })
  })

  it('era predefinita per le date senza era', () => {
    expect(parseDate('1441', { ...cal, eraPredefinita: 4 })).toEqual({ era: 4, year: 1441 })
  })
})

describe('ordine, durate e scrittura', () => {
  it('ordina per era, anno, mese, giorno', () => {
    const list = ['Anno: 1454 Era: 4', 'Era 2 Anno 2098', 'In corso', '5 Fero 1454 Era 4', 'Anno: 392 Era: 7'].map((s) => parseDate(s, cal)!)
    list.sort(compareDates)
    expect(list.map((d) => formatDate(d, cal))).toEqual(['Anno 2098, Era 2', 'Anno 1454, Era 4', '5 Fero 1454, Era 4', 'Anno 392, Era 7', 'in corso'])
  })

  it('anni tra date anche in ere diverse', () => {
    expect(yearsBetween(parseDate('Anno: 1232 Era: 4')!, parseDate('Anno:1832 Era: 4')!, cal)).toBe(600)
    // Lorna: nata 1454 E4, morta 392 E7 → (4040-1454) + 488 + 2912 + 392
    expect(yearsBetween(parseDate('Anno: 1454 Era: 4')!, parseDate('Anno: 392 Era: 7')!, cal)).toBe(6378)
    expect(yearsBetween(parseDate('10 Maro 1400 Era 4', cal)!, parseDate('5 Maro 1420 Era 4', cal)!, cal)).toBe(19)
  })

  it('ere che non partono da zero', () => {
    expect(absoluteYear({ era: 8, year: 3901 }, cal)! - absoluteYear({ era: 7, year: 3900 }, cal)!).toBe(1)
  })

  it('senza le lunghezze delle ere non si inventa', () => {
    expect(yearsBetween({ era: 1, year: 5 }, { era: 2, year: 5 }, { ere: [], mesi: [] })).toBeUndefined()
  })

  it('scrive con il nome dell\'era', () => {
    expect(formatDate({ era: 4, year: 1441 }, cal, { eraName: true })).toBe('Anno 1441, Era 4 (Era delle sottospecie)')
    expect(formatDate({ day: 1, month: 10, year: 1995 })).toBe('1/10/1995')
  })
})

describe('mesi per era', () => {
  const c: Calendar = cleanCalendar({
    ere: [
      { numero: 1, nome: 'Antica', mesi: [{ nome: 'Brina', giorni: 50 }, { nome: 'Fiore', giorni: 50 }] },
      { numero: 2, nome: 'Nuova' }
    ],
    mesi: [{ nome: 'Gero', giorni: 40 }]
  })

  it("ogni era legge e scrive i propri mesi, le altre quelli comuni", () => {
    expect(parseDate('3 Fiore 100 Era 1', c)).toEqual({ era: 1, year: 100, month: 2, day: 3 })
    expect(parseDate('3 Gero 100 Era 2', c)).toEqual({ era: 2, year: 100, month: 1, day: 3 })
    expect(formatDate({ era: 1, year: 100, month: 2, day: 3 }, c)).toBe('3 Fiore 100, Era 1')
    expect(monthsFor(c, 2).map((m) => m.nome)).toEqual(['Gero'])
  })

  it('withEra cambia o aggiunge', () => {
    expect(withEra(c, 2, { fine: 99 }).ere[1].fine).toBe(99)
    expect(withEra(c, 5, { nome: 'Tarda' }).ere.map((e) => e.numero)).toEqual([1, 2, 5])
  })
})
