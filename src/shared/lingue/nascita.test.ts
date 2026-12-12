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
