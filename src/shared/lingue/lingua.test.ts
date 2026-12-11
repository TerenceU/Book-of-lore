import { describe, expect, it } from 'vitest'
import { aggiungiAutomatica, fileLingua, leggiLingua, nuovaLingua, scriviLingua } from './lingua'

describe('file della lingua', () => {
  it('manuale: niente impostazioni di fusione', () => {
    const l = nuovaLingua('manuale')
    expect(l.fusione).toBeUndefined()
    expect(leggiLingua(scriviLingua(l))).toEqual(l)
  })
  it('automatica: va e torna uguale, una voce per riga', () => {
    const l = nuovaLingua('automatica')
    l.voci.push({ it: 'cuore', parola: 'lebsen', fonti: { he: 'lêb', fr: 'sein' }, alt: [{ parola: 'lebin', origine: 'x' }] })
    l.voci.push({ it: 'casa', parola: 'husper' })
    const t = scriviLingua(l)
    expect(t).toContain('\n    {"it":"casa","parola":"husper"}\n')
    expect(JSON.parse(t)).toEqual(l)
    expect(leggiLingua(t)).toEqual(l)
  })
  it('passare ad automatica tiene il dizionario', () => {
    const l = nuovaLingua('manuale')
    l.voci.push({ it: 'sole', parola: 'aur' })
    const a = aggiungiAutomatica(l)
    expect(a.modo).toBe('automatica')
    expect(a.voci).toEqual(l.voci)
    expect(a.fusione?.gruppiCampi.length).toBeGreaterThan(0)
  })
  it('legge file scritti a mano senza rompersi', () => {
    expect(leggiLingua('non json')).toBeNull()
    expect(leggiLingua('[1,2]')).toBeNull()
    const l = leggiLingua(
      '{"voci":[{"it":"sì","parola":"ken"},{"x":1},"y"],"grammatica":{"prefissi":[{"prefisso":"ya","parole":["e"]},{}]}}'
    )
    expect(l?.modo).toBe('manuale')
    expect(l?.voci).toEqual([{ it: 'sì', parola: 'ken' }])
    // i vecchi prefissi diventano parole speciali
    expect(l?.grammatica.speciali).toEqual([{ tipo: 'prefisso', pezzo: 'ya', parole: ['e'], cedeAlDizionario: true }])
    // un legame salvato col vecchio «trattino» diventa «-» in mezzo
    const v = leggiLingua('{"voci":[],"grammatica":{"speciali":[{"tipo":"legame","pezzo":"ek","parole":["era"],"trattino":true}]}}')
    expect(v?.grammatica.speciali[0].inMezzo).toBe('-')
    const a = leggiLingua(
      '{"modo":"automatica","fusione":{"vocali":"aeiouy"},"sorgenti":[{"codice":"xx","passi":[{"tipo":"boh"},{"tipo":"minuscole"}]}]}'
    )
    expect(a?.fusione?.vocali).toBe('aeiouy')
    expect(a?.fusione?.lunghezza).toEqual({ ideale: 6, max: 9 })
    expect(a?.sorgenti).toEqual([{ codice: 'xx', nome: 'xx', abbr: 'xx.', passi: [{ tipo: 'minuscole' }] }])
  })
  it("percorso dall'id della scheda", () => {
    expect(fileLingua('21337ef1-ffb2')).toBe('.bookoflore/lingue/21337ef1-ffb2.json')
    expect(fileLingua('../x')).toBe('.bookoflore/lingue/___x.json')
  })
})
