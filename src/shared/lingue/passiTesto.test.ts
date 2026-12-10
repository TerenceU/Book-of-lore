import { describe, expect, it } from 'vitest'
import { passiInTesto, testoInPassi } from './passiTesto'
import { semplifica, trascrivi, type Passo } from './trascrivi'
import { SORGENTI } from './sorgenti'

describe('regole di trascrizione come testo', () => {
  for (const s of SORGENTI)
    it(`va e torna uguale: ${s.nome}`, () => {
      const r = testoInPassi(passiInTesto(s.passi))
      expect(r.errori).toEqual([])
      expect(r.passi).toEqual(s.passi)
    })
  it('righe sbagliate e commenti', () => {
    const r = testoInPassi('# prova\nch → kh\nboh\n( → x\n[^a-z] →\n -> y')
    expect(r.passi).toEqual([
      { tipo: 'sostituisci', da: 'ch', a: 'kh', testo: true },
      { tipo: 'sostituisci', da: '[^a-z]', a: '' }
    ])
    expect(r.errori).toHaveLength(3)
    expect(r.errori[0]).toMatch(/Riga 3/)
  })
  it('anche con ->', () => {
    expect(testoInPassi('ph -> f').passi).toEqual([{ tipo: 'sostituisci', da: 'ph', a: 'f', testo: true }])
  })
})

describe('regole semplici', () => {
  it('testo semplice, a inizio e a fine parola, con lettere speciali', () => {
    const passi: Passo[] = [
      { tipo: 'sostituisci', da: 'ps', a: 's', testo: true, dove: 'inizio' },
      { tipo: 'sostituisci', da: 'os', a: 'o', testo: true, dove: 'fine' },
      { tipo: 'sostituisci', da: '.', a: '$1', testo: true }
    ]
    expect(trascrivi('psos.os', passi)).toBe('sos$1o')
    expect(testoInPassi(passiInTesto(passi)).passi.slice(0, 2)).toEqual(passi.slice(0, 2))
    expect(semplifica([{ tipo: 'sostituisci', da: '^kh', a: 'k' }])).toEqual([
      { tipo: 'sostituisci', da: 'kh', a: 'k', testo: true, dove: 'inizio' }
    ])
    expect(semplifica([{ tipo: 'sostituisci', da: '[^a-z]', a: '' }])[0]).not.toHaveProperty('testo')
  })
})
