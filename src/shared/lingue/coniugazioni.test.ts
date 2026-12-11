import { describe, expect, it } from 'vitest'
import { analizzaVerbo, coniugazioneDi, type Coniugazione } from './coniugazioni'
import { Traduttore, testoDi } from './traduttore'
import { grammaticaVuota, leggiLingua } from './lingua'

describe('tempo e persona dei verbi italiani', () => {
  it('verbi regolari', () => {
    expect(analizzaVerbo('cantasti', 'cantare')).toEqual([{ tempo: 'remoto', persona: 1 }])
    expect(analizzaVerbo('canterò', 'cantare')).toEqual([{ tempo: 'futuro', persona: 0 }])
    expect(analizzaVerbo('mangeremo', 'mangiare')).toEqual([{ tempo: 'futuro', persona: 3 }])
    expect(analizzaVerbo('temevano', 'temere')).toEqual([{ tempo: 'imperfetto', persona: 5 }])
    expect(analizzaVerbo('dormendo', 'dormire')).toEqual([{ tempo: 'gerundio' }])
    expect(analizzaVerbo('finisco', 'finire')).toEqual([{ tempo: 'presente', persona: 0 }])
    expect(analizzaVerbo('cantare', 'cantare')).toEqual([{ tempo: 'infinito' }])
  })
  it('verbi irregolari', () => {
    expect(analizzaVerbo('sarò', 'essere')).toEqual([{ tempo: 'futuro', persona: 0 }])
    expect(analizzaVerbo('sono', 'essere').map((a) => a.persona)).toEqual([0, 5])
    expect(analizzaVerbo('fui', 'essere')).toEqual([{ tempo: 'remoto', persona: 0 }])
    expect(analizzaVerbo('facevo', 'fare')).toEqual([{ tempo: 'imperfetto', persona: 0 }])
    expect(analizzaVerbo('dissero', 'dire')).toEqual([{ tempo: 'remoto', persona: 5 }])
    expect(analizzaVerbo('scrisse', 'scrivere')).toEqual([{ tempo: 'remoto', persona: 2 }])
    expect(analizzaVerbo('scritto', 'scrivere')).toEqual([{ tempo: 'participio' }])
  })
  it('il pronome soggetto sceglie la persona', () => {
    const cs: Coniugazione[] = [{ tempo: 'presente', persone: [{ fine: 'm' }, {}, {}, {}, {}, { fine: 'nt' }] }]
    expect(coniugazioneDi(cs, 'sono', 'essere', 'io')?.fine).toBe('m')
    expect(coniugazioneDi(cs, 'sono', 'essere', 'loro')?.fine).toBe('nt')
  })
})

describe('il traduttore coniuga', () => {
  const t = new Traduttore([{ it: 'essere', parola: 'pzhibic' }, { it: 'io', parola: 'yaya' }, { it: 'cantare', parola: 'lir' }], {
    ...grammaticaVuota(),
    coniugazioni: [
      { tempo: 'presente', persone: [{ fine: 'um' }, { fine: 'is' }, {}, {}, {}, { fine: 'unt' }] },
      { tempo: 'futuro', persone: [{ inizio: 'va', fine: 'ro' }, {}, {}, {}, {}, {}] }
    ]
  })
  it('io sono e io sarò non sono più uguali', () => {
    expect(testoDi(t.daItaliano('io sono'))).toBe('yaya pzhibicum')
    expect(testoDi(t.daItaliano('io sarò'))).toBe('yaya vapzhibicro')
    expect(testoDi(t.daItaliano('loro sono'))).toBe('[loro] pzhibicunt')
    expect(testoDi(t.daItaliano('tu canti'))).toBe('[tu] liris')
    // il pronome può essere qualche parola prima, nella stessa frase
    expect(testoDi(t.daItaliano('loro dove sono'))).toBe('[loro] [dove] pzhibicunt')
    expect(testoDi(t.daItaliano('loro. Dove sono'))).toBe('[loro]. Dove pzhibicum')
    // senza pronome decide il participio dopo
    expect(testoDi(t.daItaliano('dove sono andati'))).toBe('[dove] pzhibicunt [andati]')
  })
  it('senza una coniugazione per quel tempo la parola resta com’è', () => {
    expect(testoDi(t.daItaliano('io cantavo'))).toBe('yaya lir')
  })
  it('le coniugazioni si salvano e si rileggono', () => {
    const l = leggiLingua(
      JSON.stringify({ versione: 1, modo: 'manuale', voci: [], grammatica: { coniugazioni: [{ tempo: 'remoto', persone: [{ fine: 'a' }] }, { tempo: 'boh' }] } })
    )
    expect(l?.grammatica.coniugazioni).toEqual([{ tempo: 'remoto', persone: [{ fine: 'a' }, {}, {}, {}, {}, {}] }])
  })
})
