import { describe, expect, it } from 'vitest'
import { WorldIndex, autoFixFor, grammarHints, stemKey, tokenize, wordOk } from './proofing'

const DICT = new Set(['come', 'sarebbe', 'a', 'dire', 'rosa', 'il', 'gatto', 'in', 'oltre', 'di', "l'ora", "po'", 'i', 'vola', 'rossa'])
const isWord = (w: string): boolean => DICT.has(w) || DICT.has(w.toLowerCase()) && /^\p{Lu}/u.test(w)

describe('tokenize e wordOk', () => {
  it('parole con apostrofi, niente numeri', () => {
    expect(tokenize("Disse: «l’ora è un po' tarda» H2O 3a").map((t) => t.text)).toEqual(['Disse', 'l’ora', 'è', 'un', "po'", 'tarda'])
  })
  it('apostrofo finale come virgoletta chiusa, e tutto maiuscolo', () => {
    expect(wordOk('l’ora', isWord)).toBe(true)
    expect(wordOk("gatto'", isWord)).toBe(true)
    expect(wordOk('GATTO', isWord)).toBe(true)
    expect(wordOk('Coem', isWord)).toBe(false)
  })
})

describe('blu', () => {
  const hints = (s: string): string[] => grammarHints(s, tokenize(s)).map((h) => `${s.slice(h.from, h.to)}→${h.fix}`)
  it('parole da unire', () => {
    expect(hints('In oltre il gatto, in vece, vola')).toEqual(['In oltre→Inoltre', 'in vece→invece'])
    expect(hints("C'è l’ho io")).toEqual(["C'è l’ho→Ce l'ho"])
    // con la punteggiatura in mezzo non sono la stessa forma
    expect(hints('in, oltre')).toEqual([])
  })
  it('parole brevi ripetute', () => {
    expect(hints('il il gatto')).toEqual([' il→'])
    expect(hints('piano piano')).toEqual([])
  })
})

describe('correzione automatica', () => {
  it('errori di battitura vicini', () => {
    expect(autoFixFor('Coem', 'Come')).toBe('Come')
    expect(autoFixFor('sarrebbe', 'sarebbe')).toBe('sarebbe')
    expect(autoFixFor('dier', 'dire')).toBe('dire')
  })
  it('non tocca nomi, prime lettere e parole lontane', () => {
    expect(autoFixFor('Lorna', 'Orna')).toBeNull()
    expect(autoFixFor('Lorna', 'Lorena')).toBeNull()
    expect(autoFixFor('mangare', 'mangiare')).toBe('mangiare')
    expect(autoFixFor('pangiare', 'mangiare')).toBeNull()
    expect(autoFixFor('casaa', 'casa')).toBe('casa')
    expect(autoFixFor('ab', 'a')).toBeNull()
    expect(autoFixFor('scuola', 'scuola  ')).toBeNull()
  })
})

describe('nomi del Mondo', () => {
  const idx = new WorldIndex([
    { name: 'Passotto', path: 'Razze/Passotto.md', typeId: 'razze' },
    { name: 'Rosa', path: 'Personaggi/Rosa.md', typeId: 'personaggi' },
    { name: 'Regno di Polimorfeo', path: 'Luoghi/Regno di Polimorfeo.md', typeId: 'luoghi' },
    { name: 'Polimorfeo', path: 'Luoghi/Polimorfeo.md', typeId: 'luoghi' },
    { name: 'Monaca', path: 'Professioni/Monaca.md', typeId: 'professioni' }
  ])
  const found = (s: string): string[] => idx.find(s, tokenize(s), isWord).map((m) => `${s.slice(m.from, m.to)}:${m.entry.typeId}`)
  it('riconosce i nomi, anche al plurale, e il più lungo', () => {
    expect(found('I passotti volano sul Regno di Polimorfeo, Polimorfeo.')).toEqual(['passotti:razze', 'Regno di Polimorfeo:luoghi', 'Polimorfeo:luoghi'])
    expect(found('le monache')).toEqual(['monache:professioni'])
  })
  it('le parole italiane solo con la maiuscola', () => {
    expect(found('Una rosa per Rosa')).toEqual(['Rosa:personaggi'])
  })
  it('nome o cognome da soli, solo con la maiuscola; niente particelle', () => {
    const p = new WorldIndex([
      { name: 'Finn Morrow', path: 'Personaggi/Finn Morrow.md', typeId: 'personaggi' },
      { name: 'Lorna la Rossa', path: 'Personaggi/Lorna.md', typeId: 'personaggi' },
      { name: 'Maria Della Valle', path: 'Personaggi/Maria.md', typeId: 'personaggi' }
    ])
    const f = (s: string): string[] => p.find(s, tokenize(s), isWord).map((m) => s.slice(m.from, m.to))
    expect(f('"Finn?" Lorna guardò Finn Morrow e Rossa. finn, Della Valle')).toEqual(['Finn', 'Lorna', 'Finn Morrow', 'Rossa', 'Valle'])
  })
  it('con o senza maiuscole, a scelta', () => {
    const p = new WorldIndex([{ name: 'Rosa', path: 'Personaggi/Rosa.md', typeId: 'personaggi' }, { name: 'Finn Morrow', path: 'P/F.md', typeId: 'personaggi' }])
    const f = (s: string, exact: boolean): string[] => p.find(s, tokenize(s), isWord, exact).map((m) => s.slice(m.from, m.to))
    expect(f('una rosa per Rosa e finn', true)).toEqual(['Rosa'])
    expect(f('una rosa per Rosa e finn', false)).toEqual(['rosa', 'Rosa', 'finn'])
  })
  it('le parole dei nomi non sono errori', () => {
    expect(idx.knows('passotti')).toBe(true)
    expect(idx.knows('Polimorfeo')).toBe(true)
    expect(idx.knows('cavallo')).toBe(false)
    expect(stemKey('monache')).toBe(stemKey('Monaca'))
  })
})
