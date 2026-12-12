import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { creaMotore, fusionePredefinita } from './fusione'
import { SORGENTI } from './sorgenti'
import { fontiPerForgia, generaMancanti, generaVoce, vocabolarioDiBase, type Vocabolario } from './generatore'

const voc = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'src', 'lingue', 'vocabolario.json'), 'utf8')
) as Vocabolario
const atteso = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'fusione-attesa.json'), 'utf8')) as {
  iniziali: string[]
  casi: { mg: string | null; en: string }[]
}
// il metowir originale scartava le parole troppo lunghe e usava le lingue solo nei loro ruoli: per confrontarlo si fa uguale
const motore = creaMotore({ ...fusionePredefinita(), taglio: 'scarta', ruoliRigidi: true }, SORGENTI)

describe('generatore', () => {
  it("vocabolario di base: le stesse parole dell'originale", () => {
    const nuove = vocabolarioDiBase(voc, motore, [], atteso.iniziali)
    expect(nuove.length).toBeGreaterThan(1000)
    // le parole grammaticali sono costruite per prime, nello stesso ordine
    expect(nuove.slice(0, 83).map((v) => v.parola)).toEqual(atteso.casi.slice(0, 83).map((c) => c.mg))
    const originali = new Set(atteso.casi.map((c) => c.mg))
    const uguali = nuove.filter((v) => originali.has(v.parola)).length
    expect(uguali / nuove.length).toBeGreaterThan(0.95)
  })
  it('una parola coniugata: genera il lemma e tiene la forma irregolare', () => {
    const r = generaMancanti(voc, motore, [], ['sconfisse'], () => false)
    expect(r.fallite).toEqual([])
    expect(r.voci[0].it).toBe('sconfiggere|sconfisse')
    expect(r.voci[0].fonti?.it).toBe('sconfiggere')
    expect(r.voci[0].alt?.length).toBeGreaterThan(0)
  })
  it('lemma già nel dizionario: aggiunge solo la forma', () => {
    const r = generaMancanti(voc, motore, [{ it: 'sconfiggere', parola: 'xyz' }], ['sconfisse'], () => false)
    expect(r.voci).toEqual([{ it: 'sconfiggere|sconfisse', parola: 'xyz' }])
  })
  it('parola grammaticale e parola sconosciuta', () => {
    expect(generaVoce(voc, motore, 'oppure', new Set())?.voce.it).toBe('o|oppure')
    expect(generaMancanti(voc, motore, [], ['blablabla'], () => false).fallite).toEqual(['blablabla'])
  })
  it('una parola già presa non si riusa', () => {
    const a = generaVoce(voc, motore, 'cuore', new Set())!
    const b = generaVoce(voc, motore, 'cuore', new Set([a.voce.parola]))!
    expect(b.voce.parola).not.toBe(a.voce.parola)
  })
  it('fonti per la Forgia, con italiano e inglese', () => {
    const f = fontiPerForgia(voc, 'spade')
    expect(f?.lemma).toBe('spada')
    expect(f?.fonti.it).toBe('spada')
    expect(f?.fonti.en).toBeTruthy()
  })
})

import { CAMPI_WN as TUTTI_I_CAMPI, suggerimentoCampo } from './generatore'
describe('esempi dei gruppi di significato', () => {
  it('ogni gruppo ha i suoi esempi', () => {
    for (const id of Object.keys(TUTTI_I_CAMPI)) expect(suggerimentoCampo(id), id).toMatch(/^Comprende .+…$/)
    expect(suggerimentoCampo('verb.motion')).toBe('Comprende correre, camminare, volare, cadere…')
  })
})
