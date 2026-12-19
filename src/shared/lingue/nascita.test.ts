import { describe, expect, it } from 'vitest'
import { creaMotore, fusionePredefinita, NASCITA_BASE, somiglianza, type Fusione, type Nascita } from './fusione'
import { leggiLingua, scriviLingua } from './lingua'
import type { Sorgente } from './sorgenti'

/** Lingue di prova senza riscrittura: le parole restano come sono. */
const so = (codice: string): Sorgente => ({ codice, nome: codice, abbr: codice + '.', passi: [{ tipo: 'minuscole' }] })
const SORGENTI = [so('fi'), so('fr'), so('is')]

/** Un gruppo solo: inizio dal finlandese, fine dal francese (e in mezzo l'islandese, se chiesto). */
function motore(n: Partial<Nascita> = {}, mezzo?: string[]): ReturnType<typeof creaMotore> {
  const f: Fusione = { ...fusionePredefinita(), nascita: { ...NASCITA_BASE, ...n } }
  f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mescola: ['fr'], ...(mezzo ? { mezzo } : {}) }]
  f.gruppoPredefinito = 'Tutto'
  return creaMotore(f, SORGENTI)
}

describe('come si spezzano le parole', () => {
  const m = motore()
  it('sillabe dall’inizio, dalla fine e dal centro', () => {
    expect(m.sillabeInizio('talonen', 1)).toBe('ta')
    expect(m.sillabeInizio('talonen', 2)).toBe('talo')
    expect(m.sillabeInizio('kirkko', 1)).toBe('kir')
    expect(m.sillabeFine('maisonette', 1)).toBe('te')
    expect(m.sillabeFine('maisonette', 2)).toBe('nette')
    expect(m.sillabe('talonen')).toEqual(['ta', 'lo', 'nen'])
    expect(m.centro('talonen', 1)).toBe('lo')
  })

  it('con le sillabe scelte la parola usa proprio quei pezzi', () => {
    const r = motore({ sillabeRadice: 2, sillabeMescola: 1 }).genera({ fi: 'talonen', fr: 'maisonette' }, 'x', new Set())
    expect(r?.parola).toBe('talote')
  })

  it('la lingua di mezzo mette una sillaba dal centro della sua parola', () => {
    const r = motore({ sillabeRadice: 1, sillabeMescola: 1 }, ['is']).genera({ fi: 'talonen', is: 'husinu', fr: 'maisonette' }, 'x', new Set())
    expect(r?.parola).toBe('tasite')
    expect(r?.mezzo).toBe('is')
    expect(r?.origine).toMatch(/mezzo is\. husinu/)
  })

  it('inversione sempre: l’inizio viene dalla mescola', () => {
    const r = motore({ sillabeRadice: 1, sillabeMescola: 1, inversione: 'sempre' }).genera({ fi: 'talonen', fr: 'maisonette' }, 'x', new Set())
    expect(r).toMatchObject({ radice: 'fr', mescola: 'fi' })
    expect(r?.origine).toMatch(/invertita/)
  })

  it('inversione «anche»: le invertite come alternative', () => {
    const r = motore({ inversione: 'anche' }).genera({ fi: 'talonen', fr: 'maisonette' }, 'x', new Set())
    expect(r?.radice).toBe('fi')
    expect(r?.alt.some((a) => /invertita/.test(a.origine))).toBe(true)
  })

  it('se troppo simile a una parola di partenza, si scambiano radice e mescola', () => {
    const fonti = { fi: 'kelo', fr: 'kameri' } // ke+meri = kemeri, quasi la parola francese; invertita ka+kelo no
    const dritta = motore({ sillabeRadice: 1, sillabeMescola: 2 }).genera(fonti, 'x', new Set())
    expect(somiglianza(dritta!.parola, 'kameri')).toBeGreaterThanOrEqual(0.75)
    const r = motore({ sillabeRadice: 1, sillabeMescola: 2, inversione: 'seSimile', somiglianza: 75 }).genera(fonti, 'x', new Set())
    expect(r?.origine).toMatch(/invertita/)
  })

  it('senza impostazioni resta tutto come prima', () => {
    const fonti = { fi: 'talonen', fr: 'maisonette' }
    const prima = motore().genera(fonti, 'x', new Set())
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    expect(creaMotore(f, SORGENTI).genera(fonti, 'x', new Set())).toEqual(prima)
  })

  it('somiglianza', () => {
    expect(somiglianza('casa', 'casa')).toBe(1)
    expect(somiglianza('casa', 'cosa')).toBe(0.75)
    expect(somiglianza('', 'x')).toBe(0)
  })

  it('si salva e si rilegge (valori fuori misura sistemati)', () => {
    const l = leggiLingua(
      JSON.stringify({
        nome: 'Elfico',
        modo: 'automatica',
        voci: [],
        fusione: {
          gruppiCampi: [{ nome: 'T', campi: [], radice: ['fi'], mescola: ['fr'], mezzo: ['is'] }],
          nascita: { sillabeRadice: 9, sillabeMezzo: 0, sillabeMescola: 2, inversione: 'boh', somiglianza: 10 }
        }
      })
    )!
    expect(l.fusione?.gruppiCampi[0].mezzo).toEqual(['is'])
    expect(l.fusione?.nascita).toEqual({ sillabeRadice: 4, sillabeMezzo: 1, sillabeMescola: 2, inversione: 'mai', somiglianza: 30 })
    expect(JSON.parse(scriviLingua(l)).fusione.nascita.sillabeMescola).toBe(2)
  })
})

describe('esempi mostrati in «Come nasce una parola»', () => {
  it('le unioni di esempio con le regole di partenza', () => {
    const m = creaMotore(fusionePredefinita(), SORGENTI)
    expect(m.fondi('ta', 'emo')).toBe("ta'emo")
    expect(m.fondi('kirk', 'stal')).toBe('kirkestal')
    expect(m.fondi('mai', 'tr')).toBe('maitre')
    expect(creaMotore({ ...fusionePredefinita(), finaleMorbido: false }, SORGENTI).fondi('mai', 'tr')).toBe('maitr')
  })
})

describe('lettere per ogni pezzo', () => {
  it('limita: accorcia e allunga dentro la stessa parola', () => {
    const m = creaMotore(fusionePredefinita(), SORGENTI)
    expect(m.limita('kirk', 'kirkko', 'inizio', { min: 0, max: 2 })).toBe('ki')
    expect(m.limita('ko', 'kirkko', 'fine', { min: 0, max: 1 })).toBe('o')
    expect(m.limita('ko', 'kirkko', 'fine', { min: 4, max: 0 })).toBe('rkko')
    expect(m.limita('ta', 'talonen', 'inizio', { min: 3, max: 0 })).toBe('tal')
    expect(m.limita('lo', 'talonen', 'centro', { min: 4, max: 0 })).toBe('alon')
    // un suono di più lettere conta uno e non si spezza
    expect(m.limita('shalom', 'shalom', 'inizio', { min: 0, max: 2 })).toBe('sha')
    expect(m.limita('x', 'x', 'inizio', undefined)).toBe('x')
  })

  it('«1 sillaba ma mai più di 2 lettere»', () => {
    const r = motore({ sillabeRadice: 1, lettereRadice: { min: 0, max: 2 }, sillabeMescola: 1 }).genera({ fi: 'kirkko', fr: 'maisonette' }, 'x', new Set())
    expect(r?.parola).toBe('kite')
  })

  it('si salva e si rilegge', () => {
    const l = leggiLingua(
      JSON.stringify({ nome: 'E', modo: 'automatica', voci: [], fusione: { nascita: { lettereRadice: { min: 5, max: 2 }, lettereMescola: { min: 0, max: 0 } } } })
    )!
    expect(l.fusione?.nascita?.lettereRadice).toEqual({ min: 2, max: 5 })
    expect(l.fusione?.nascita?.lettereMescola).toBeUndefined()
  })
})

describe('percentuali delle lingue in un gruppo', () => {
  const conPesi = (pesi: Record<string, number>): ReturnType<typeof creaMotore> => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi', 'is'], mescola: ['fr'], pesi: { radice: pesi } }]
    f.gruppoPredefinito = 'Tutto'
    return creaMotore(f, SORGENTI)
  }
  const parole = Array.from({ length: 400 }, (_, i) => 'parola' + i)
  const quante = (m: ReturnType<typeof creaMotore>, lingua: string): number =>
    parole.filter((it) => m.genera({ it, fi: 'talonen', is: 'husinu', fr: 'maisonette' }, 'x', new Set())?.radice === lingua).length

  it('20% / 80%: più o meno quelle proporzioni', () => {
    const n = quante(conPesi({ fi: 20, is: 80 }), 'fi')
    expect(n).toBeGreaterThan(400 * 0.12)
    expect(n).toBeLessThan(400 * 0.28)
  })

  it('la stessa parola esce sempre con la stessa lingua', () => {
    const m = conPesi({ fi: 50, is: 50 })
    const f = { it: 'casa', fi: 'talonen', is: 'husinu', fr: 'maisonette' }
    const prima = m.genera(f, 'x', new Set())?.radice
    for (let i = 0; i < 5; i++) expect(conPesi({ fi: 50, is: 50 }).genera(f, 'x', new Set())?.radice).toBe(prima)
  })

  it('se la lingua scelta non ha la parola si usa un’altra; peso zero = solo di riserva', () => {
    expect(quante(conPesi({ fi: 0, is: 100 }), 'is')).toBe(400)
    const m = conPesi({ fi: 0, is: 100 })
    expect(m.genera({ it: 'casa', fi: 'talonen', fr: 'maisonette' }, 'x', new Set())?.radice).toBe('fi')
  })

  it('si salva e si rilegge', () => {
    const l = leggiLingua(
      JSON.stringify({
        nome: 'E',
        modo: 'automatica',
        voci: [],
        fusione: { gruppiCampi: [{ nome: 'T', campi: [], radice: ['fi', 'is'], mescola: ['fr'], pesi: { radice: { fi: 20, is: 180 }, mescola: { fr: 0 } } }] }
      })
    )!
    expect(l.fusione?.gruppiCampi[0].pesi).toEqual({ radice: { fi: 20, is: 100 } })
  })
})

describe('casi della «lingua del disegno»', () => {
  it('parole troppo lunghe: si mescola tutto (mezzo compreso) e poi si taglia, non si scarta', () => {
    const f = { ...fusionePredefinita(), corta: { ideale: 2, max: 6 } }
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mescola: ['fr'], mezzo: ['is'] }]
    f.gruppoPredefinito = 'Tutto'
    const r = creaMotore(f, SORGENTI).genera({ fi: 'who', is: 'kto', fr: 'kuka' }, 'grammatica', new Set(), 'chi', true)
    expect(r).toMatchObject({ radice: 'fi', mezzo: 'is', mescola: 'fr' })
    expect(r!.parola.length).toBeLessThanOrEqual(6)
    expect(r!.origine).toMatch(/accorciata/)
  })

  it('taglio al centro, in fondo, o scarta', () => {
    const m = (taglio?: 'centro' | 'fine' | 'scarta') => creaMotore({ ...fusionePredefinita(), taglio, finaleMorbido: false }, SORGENTI)
    expect(m().taglia('whoktoka', 6)).toBe('whooka')
    expect(m('fine').taglia('whoktoka', 6)).toBe('whokto')
    expect(m().taglia('kelvar', 6)).toBe('kelvar')
    // un suono di più lettere non si spezza
    expect(m('fine').taglia('abcdesh', 6).endsWith('s')).toBe(false)
    const f = { ...fusionePredefinita(), taglio: 'scarta' as const, corta: { ideale: 2, max: 3 } }
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    // con «scarta» le troppo lunghe non ci sono: resta la parola di una lingua sola
    expect(creaMotore(f, SORGENTI).genera({ fi: 'talonen', fr: 'maisonette' }, 'x', new Set(), '', true)?.mescola).toBeNull()
  })

  it('la stessa lingua per inizio e fine solo se non c’è altro', () => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi', 'is'], mescola: ['fi', 'fr'] }]
    f.gruppoPredefinito = 'Tutto'
    const m = creaMotore(f, SORGENTI)
    expect(m.genera({ fi: 'taalla', fr: 'ici' }, 'x', new Set())).toMatchObject({ radice: 'fi', mescola: 'fr' })
    expect(m.genera({ fi: 'taalla', fr: 'ici', is: 'herna' }, 'x', new Set())?.mescola).not.toBe(undefined)
    expect(m.genera({ fi: 'taallakin' }, 'x', new Set())).toMatchObject({ radice: 'fi', mescola: 'fi' })
  })
})

describe('nessuna parola da una lingua sola se ce ne sono due', () => {
  it('inizio di una lettera (inglese I → i) si usa lo stesso', () => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    expect(creaMotore(f, SORGENTI).genera({ fi: 'i', fr: 'moi' }, 'grammatica', new Set(), 'io', true)?.mescola).toBe('fr')
  })
  it('se le lingue nei loro ruoli non bastano si mescolano due lingue qualsiasi del gruppo', () => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mescola: ['fr', 'is'] }]
    f.gruppoPredefinito = 'Tutto'
    // finlandese assente: prima avrebbe dato la parola francese nuda
    const r = creaMotore(f, SORGENTI).genera({ fr: 'maison', is: 'hus' }, 'x', new Set())
    expect(r?.mescola).toBeTruthy()
    // con ruoliRigidi (come il metowir originale) resta una lingua sola
    expect(creaMotore({ ...f, ruoliRigidi: true }, SORGENTI).genera({ fr: 'maison', is: 'hus' }, 'x', new Set())?.mescola).toBeNull()
  })
})

describe('come tagliare le parole: posizioni per lingua e mischia', () => {
  const base = (pezzi: Fusione['pezzi']) => {
    const f = { ...fusionePredefinita(), finaleMorbido: false, corta: { ideale: 4, max: 12 }, pezzi }
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mezzo: ['is'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    return creaMotore(f, SORGENTI)
  }
  const fonti = { fi: 'anixy', is: 'minae', fr: 'moi', it: 'io' }

  it('dalla posizione alla posizione, per lingua', () => {
    const m = base({ fi: { da: 2, a: 4 }, is: { da: 1, a: 2 }, fr: { da: 1, a: 1 } })
    expect(m.pezzoDa('anixy', { da: 2, a: 4 })).toBe('nix')
    const r = m.genera(fonti, 'grammatica', new Set(), 'io', true)!
    expect(r.parola).toBe('nixmim')
    // parola più corta delle posizioni: le ultime lettere che ci stanno
    expect(m.pezzoDa('moi', { da: 3, a: 5 })).toBe('moi')
    expect(m.pezzoDa('moi', { da: 5, a: 6 })).toBe('oi')
  })

  it('i suoni di più lettere contano una posizione', () => {
    expect(base({}).pezzoDa('shalom', { da: 1, a: 2 })).toBe('sha')
  })

  it('mischia: stesse lettere, alternando consonanti e vocali, sempre uguale per la stessa parola', () => {
    const m = base({ fi: { da: 1, a: 5, mischia: true } })
    const [x] = m.mischiaPezzi(['anixy', 'mi', 'oi'], [true, false, false], 'io')
    expect([...x].sort().join('')).toBe([...'anixy'].sort().join(''))
    expect(m.mischiaPezzi(['anixy', 'mi', 'oi'], [true, false, false], 'io')[0]).toBe(x)
    const r1 = m.genera(fonti, 'grammatica', new Set(), 'io', true)!.parola
    expect(m.genera(fonti, 'grammatica', new Set(), 'io', true)!.parola).toBe(r1)
  })

  it('più lingue mischiate si mescolano fra loro, ogni pezzo tiene la sua lunghezza', () => {
    const m = base({})
    const out = m.mischiaPezzi(['ka', 'mi', 'tor'], [true, false, true], 'parola')
    expect(out[1]).toBe('mi')
    expect(out[0].length + out[2].length).toBe(5)
    expect([...(out[0] + out[2])].sort().join('')).toBe([...'kator'].sort().join(''))
  })

  it('si salva e si rilegge', () => {
    const letta = leggiLingua(
      JSON.stringify({ nome: 'X', modo: 'automatica', voci: [], fusione: { pezzi: { he: { da: 4, a: 2, mischia: true }, fi: { da: 0, a: 99 } } } })
    )!
    expect(JSON.parse(scriviLingua(letta)).fusione.pezzi.he).toEqual({ da: 2, a: 4, mischia: true })
    expect(letta.fusione!.pezzi).toEqual({ he: { da: 2, a: 4, mischia: true }, fi: { da: 1, a: 30 } })
  })
})

describe('prese: da dove, quanto e da dove partire, per lingua e ruolo', () => {
  const conPrese = (prese: Fusione['prese'], pezzi?: Fusione['pezzi']) => {
    const f: Fusione = { ...fusionePredefinita(), finaleMorbido: false, lunghezza: { ideale: 6, max: 14 }, prese, ...(pezzi ? { pezzi } : {}) }
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['fi'], mezzo: ['is'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    return creaMotore(f, SORGENTI)
  }
  const m = conPrese(undefined)

  it('lettere dall’inizio, dalla fine e dal centro; da quale partire', () => {
    expect(m.prendi('talonen', { da: 'inizio', unita: 'lettere', quante: 3 })).toBe('tal')
    expect(m.prendi('talonen', { da: 'inizio', unita: 'lettere', quante: 3, parti: 2 })).toBe('alo')
    expect(m.prendi('talonen', { da: 'fine', unita: 'lettere', quante: 3 })).toBe('nen')
    expect(m.prendi('talonen', { da: 'fine', unita: 'lettere', quante: 3, parti: 2 })).toBe('one')
    expect(m.prendi('talonen', { da: 'centro', unita: 'lettere', quante: 3 })).toBe('lon')
    // parola più corta: quello che c'è
    expect(m.prendi('moi', { da: 'inizio', unita: 'lettere', quante: 3, parti: 3 })).toBe('moi')
  })

  it('sillabe', () => {
    expect(m.prendi('talonen', { da: 'inizio', unita: 'sillabe', quante: 1 })).toBe('ta')
    expect(m.prendi('talonen', { da: 'fine', unita: 'sillabe', quante: 1 })).toBe('nen')
    expect(m.prendi('talonen', { da: 'centro', unita: 'sillabe', quante: 1 })).toBe('lo')
    expect(m.prendi('talonen', { da: 'fine', unita: 'sillabe', quante: 1, parti: 2 })).toBe('lo')
  })

  it('la parola nasce dai pezzi scelti, e le prese vincono sulle vecchie posizioni', () => {
    const fonti = { fi: 'talonen', fr: 'maisonette' }
    const p = conPrese({ fi: { inizio: { da: 'inizio', unita: 'lettere', quante: 3 } }, fr: { fine: { da: 'fine', unita: 'lettere', quante: 2 } } }, { fi: { da: 4, a: 7 } })
    const r = p.genera(fonti, 'x', new Set())!
    expect(r.parola).toBe(p.fondi('tal', 'te'))
    expect(r.origine).toContain('talonen')
    // la metà dal centro della sua lingua
    const z = conPrese({ fi: { inizio: { da: 'inizio', unita: 'lettere', quante: 2 } }, is: { mezzo: { da: 'centro', unita: 'lettere', quante: 1 } }, fr: { fine: { da: 'fine', unita: 'lettere', quante: 2 } } })
    expect(z.genera({ ...fonti, is: 'minae' }, 'x', new Set())!.parola).toBe(z.fondi(z.fondi('ta', 'n'), 'te'))
    // «da sole» = come sceglie il motore
    const libera = conPrese({ fi: { inizio: { da: 'inizio', unita: 'sillabe', quante: 0 } } })
    expect(libera.genera(fonti, 'x', new Set())!.parola).toBe(m.genera(fonti, 'x', new Set())!.parola)
  })

  it('si salva e si rilegge (solo valori buoni)', () => {
    const letta = leggiLingua(
      JSON.stringify({
        nome: 'X',
        modo: 'automatica',
        voci: [],
        fusione: { prese: { he: { inizio: { da: 'fine', unita: 'lettere', quante: 99, parti: 2 }, mischia: true, boh: 1 }, fi: { mezzo: { da: 'centro', unita: 'sillabe', quante: 2, parti: 3 } }, x: 4 } }
      })
    )!
    expect(letta.fusione!.prese).toEqual({
      he: { inizio: { da: 'fine', unita: 'lettere', quante: 20, parti: 2 }, mischia: true },
      fi: { mezzo: { da: 'centro', unita: 'sillabe', quante: 2 } }
    })
    expect(JSON.parse(scriviLingua(letta)).fusione.prese.he.mischia).toBe(true)
  })
})
