import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { Traduttore, testoDi } from './traduttore'
import { creaMotore, fusionePredefinita } from './fusione'
import { SORGENTI } from './sorgenti'
import { grammaticaVuota, type Grammatica, type Voce } from './lingua'
import { lemmi, numeroItaliano, formeVerbo } from './italiano'

// Frasi tradotte dal Traduttore Metowir originale, col suo dizionario.
const atteso = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'traduzioni-attese.json'), 'utf8')) as {
  voci: Voce[]
  casi: { it: string; mg: string; tipi: string[]; mancanti: string[]; indietro: string }[]
}

const GRAMMATICA: Grammatica = {
  togliArticoli: true,
  elisione: true,
  numeriComposti: true,
  prefissi: [
    { prefisso: 'le', parole: ['a'] },
    { prefisso: 'ya', parole: ['e', 'ed'] },
    { prefisso: 'de', parole: ['di', 'per'] }
  ]
}

describe('traduttore', () => {
  const t = new Traduttore(atteso.voci, GRAMMATICA, creaMotore(fusionePredefinita(), SORGENTI))
  for (const c of atteso.casi)
    it(`come l'originale: ${c.it}`, () => {
      const r = t.daItaliano(c.it)
      expect(testoDi(r)).toBe(c.mg)
      expect(r.pezzi.map((p) => p.tipo)).toEqual(c.tipi)
      expect(r.mancanti).toEqual(c.mancanti)
      expect(testoDi(t.versoItaliano(c.mg.replace(/\[([^\]]*)\]/g, '$1')), true)).toBe(c.indietro)
    })

  it('lingua manuale senza grammatica: articoli e preposizioni restano parole', () => {
    const m = new Traduttore(
      [
        { it: 'casa', parola: 'dom' },
        { it: 'la', parola: 'ta' }
      ],
      grammaticaVuota()
    )
    const r = m.daItaliano('la casa di Marco')
    expect(testoDi(r)).toBe('ta dom [di] Marco')
    expect(r.mancanti).toEqual(['di'])
    expect(r.pezzi.map((p) => p.tipo)).toEqual(['ok', 'ok', 'ignoto', 'nome'])
  })
  it('senza elisione i prefissi si attaccano e basta', () => {
    const g: Grammatica = { ...grammaticaVuota(), prefissi: [{ prefisso: 'de', parole: ['di'] }] }
    const m = new Traduttore([{ it: 'amore', parola: 'amor' }], g)
    expect(testoDi(m.daItaliano('di amore'))).toBe('deamor')
    expect(testoDi(m.versoItaliano('deamor'), true)).toBe('di amore')
  })
  it('forme coniugate e plurali', () => {
    const m = new Traduttore(
      [
        { it: 'mangiare', parola: 'syo' },
        { it: 'stella', parola: 'tehtar' }
      ],
      grammaticaVuota()
    )
    expect(testoDi(m.daItaliano('mangerò stelle'))).toBe('syo tehtar')
  })
})

describe('italiano', () => {
  it('numeri in lettere', () => {
    expect(numeroItaliano('centotto')).toBe(108)
    expect(numeroItaliano('duemilaventisei')).toBe(2026)
    expect(numeroItaliano('tre')).toBeNull()
  })
  it('lemmi', () => {
    const noti = new Set(['dovere', 'stella', 'sconfiggere'])
    expect(lemmi('devo', (l) => noti.has(l))).toEqual([['dovere', 'v']])
    expect(lemmi('stelle', (l) => noti.has(l))[0][0]).toBe('stella')
    expect(lemmi('sconfisse', (l) => noti.has(l))[0][0]).toBe('sconfiggere')
  })
  it('forme dei verbi', () => {
    expect(formeVerbo('finire')).toContain('finisco')
    expect(formeVerbo('cercare')).toContain('cerchiamo')
  })
})
