import { describe, expect, it } from 'vitest'
import { tokenize } from './proofing'
import { gulpease, readability, sentences, styleHints } from './style'

const all = { frasi: true, avverbi: true, semplici: true, passivo: true }

describe('rafforzativi e ripetizioni', () => {
  const only = (s: string, o: object): string[] => hints(s, o as typeof all)
  it('rafforzativi', () => {
    expect(only('Era molto stanco e proprio arrabbiato, una notte bellissima.', { avverbi: true })).toEqual([
      'troppiAvverbi:Era molto stanco e proprio arrabbiato, una notte bellissima.',
      'rafforzativo:molto',
      'rafforzativo:proprio',
      'rafforzativo:bellissima'
    ])
    // «molto tempo», «il proprio nome»: niente
    expect(only('Passò molto tempo. Disse il proprio nome.', { avverbi: true })).toEqual([])
    expect(only('Camminava lentamente.', { avverbi: true })).toEqual(['avverbio:lentamente'])
  })
  it('ripetizioni nel paragrafo', () => {
    expect(only("La corona brillava. Sulla corona c'erano corone d'oro e l'oro brillava.", { ripetizioni: true })).toEqual([
      'ripetizione:corona',
      'ripetizione:brillava',
      'ripetizione:corona',
      'ripetizione:corone',
      'ripetizione:oro',
      'ripetizione:oro',
      'ripetizione:brillava'
    ])
    // nella frase: più blando, «brillava» in due frasi diverse non conta
    expect(only("La corona brillava. Sulla corona c'era l'oro, tanto oro che brillava.", { ripetizioni: true, ripetizioniAmbito: 'frase' })).toEqual([
      'ripetizione:oro',
      'ripetizione:oro'
    ])
    // articoli e parole comuni non contano; nomi da saltare nemmeno
    expect(only('Il gatto e il cane. Il cane e Finn, Finn ride.', { ripetizioni: true, skip: [[27, 31], [33, 37]] })).toEqual(['ripetizione:cane', 'ripetizione:cane'])
  })
})
const hints = (s: string, o = all): string[] => styleHints(s, tokenize(s), o).map((h) => `${h.kind}:${s.slice(h.from, h.to)}${h.fix ? '→' + h.fix : ''}`)

describe('frasi', () => {
  it('divide le frasi, non dopo abbreviazioni e iniziali', () => {
    const t = 'Venne il dott. Rossi con J. Smith. «Chi sei?» chiese. Poi… niente'
    expect(sentences(t).map((s) => t.slice(s.from, s.to))).toEqual(['Venne il dott. Rossi con J. Smith.', '«Chi sei?» chiese.', 'Poi… niente'])
  })
  it('frasi lunghe', () => {
    const long = Array.from({ length: 30 }, () => 'casa').join(' ') + '.'
    const veryLong = Array.from({ length: 45 }, () => 'casa').join(' ') + '.'
    expect(hints(long)).toEqual([`difficile:${long}`])
    expect(hints(veryLong)).toEqual([`moltoDifficile:${veryLong}`])
    expect(hints('Una frase breve e chiara.')).toEqual([])
  })
  it('Gulpease', () => {
    expect(gulpease(0, 0, 0)).toBe(100)
    expect(readability([{ text: 'Il gatto dorme. Il cane abbaia.', tokens: tokenize('Il gatto dorme. Il cane abbaia.') }]).gulpease).toBeGreaterThan(80)
  })
})

describe('parole', () => {
  it('avverbi e troppi avverbi', () => {
    expect(hints('Camminava lentamente, davvero piano. La mente vola.')).toEqual([
      'troppiAvverbi:Camminava lentamente, davvero piano.',
      'avverbio:lentamente',
      'rafforzativo:davvero'
    ])
  })
  it('alternative più semplici', () => {
    expect(hints('Pertanto effettuò il controllo al fine di capire.')).toEqual([
      'semplice:Pertanto→Quindi',
      'semplice:effettuò',
      'semplice:al fine di→per'
    ])
  })
  it('forma passiva', () => {
    expect(hints('Il re venne ucciso. La lettera fu scritta. È stata vista. È stato bello. Fu felice.')).toEqual([
      'passivo:venne ucciso',
      'passivo:fu scritta',
      'passivo:È stata vista'
    ])
  })
  it('solo i controlli accesi', () => {
    expect(hints('Pertanto venne ucciso lentamente.', { frasi: false, avverbi: false, semplici: false, passivo: true })).toEqual(['passivo:venne ucciso'])
  })
})
