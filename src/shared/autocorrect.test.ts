import { describe, expect, it } from 'vitest'
import { COMMON_FIXES, cleanEditorPrefs, doubleQuote, fixWord, addUserFix, formatUserFixes, parseUserFixes, shouldCapitalize, userFixList, singleQuote } from './autocorrect'

describe('maiuscola a inizio frase', () => {
  it('a inizio paragrafo, anche dopo virgolette o lineetta', () => {
    for (const b of ['', '«', '“', '"', '— ', '(', '  ']) expect(shouldCapitalize(b), JSON.stringify(b)).toBe(true)
  })
  it('dopo . ! ? e uno spazio', () => {
    for (const b of ['Era sera. ', 'Davvero? ', 'Basta! ', 'Disse: «Vai.» ', 'Era sera. ', 'Fine. «', 'Davvero?! '])
      expect(shouldCapitalize(b), b).toBe(true)
  })
  it('non a metà frase, dopo abbreviazioni, iniziali, numeri e puntini', () => {
    for (const b of ['Era sera ', 'Era sera, ', 'Era sera.', 'Pane, latte ecc. ', 'Il dott. ', 'J. ', 'Capitolo 1. ', 'Aspetta... ', 'Aspetta… ', 'vedi es. '])
      expect(shouldCapitalize(b), b).toBe(false)
  })
})

describe('virgolette', () => {
  it('caporali e alte: aperte dopo spazio o a inizio, chiuse dopo una parola', () => {
    expect(doubleQuote(undefined, 'caporali')).toBe('«')
    expect(doubleQuote(' ', 'caporali')).toBe('«')
    expect(doubleQuote('o', 'caporali')).toBe('»')
    expect(doubleQuote('.', 'caporali')).toBe('»')
    expect(doubleQuote('(', 'alte')).toBe('“')
    expect(doubleQuote('a', 'alte')).toBe('”')
    expect(doubleQuote('a', 'dritte')).toBeNull()
  })
  it('apostrofo', () => {
    expect(singleQuote('l')).toBe('’')
    expect(singleQuote(' ')).toBe('‘')
  })
})

describe('errori comuni', () => {
  it('corregge e conserva le maiuscole', () => {
    expect(fixWord('perchè', COMMON_FIXES)).toBe('perché')
    expect(fixWord('Perchè', COMMON_FIXES)).toBe('Perché')
    expect(fixWord('PERCHÈ', COMMON_FIXES)).toBe('PERCHÉ')
    expect(fixWord('pò', COMMON_FIXES)).toBe("po'")
    expect(fixWord("qual'è", COMMON_FIXES)).toBe('qual è')
    expect(fixWord('perché', COMMON_FIXES)).toBeNull()
    expect(fixWord('Lorna', COMMON_FIXES)).toBeNull()
  })
  it('due maiuscole iniziali', () => {
    expect(fixWord('DOmani', {})).toBe('Domani')
    expect(fixWord('ONU', {})).toBeNull()
    expect(fixWord('USA', {})).toBeNull()
  })
  it('correzioni personali', () => {
    const f = parseUserFixes('Pavonr → Pavonir\nlorna->Lorna\n\nriga sbagliata\ndue parole = no')
    expect(f).toEqual({ pavonr: 'Pavonir', lorna: 'Lorna' })
    expect(fixWord('pavonr', f)).toBe('Pavonir')
    expect(fixWord('lorna', f)).toBe('Lorna')
  })
  it('correzioni personali raggruppate per parola giusta', () => {
    const t = 'pavonr → Pavonir\nlorna = Lorna\npavnoir -> Pavonir\nPavonr → Pavonir\nmezza →\nvecchia → Giusta | altra\n'
    expect(parseUserFixes(t)).toMatchObject({ pavonr: 'Pavonir', pavnoir: 'Pavonir', lorna: 'Lorna', vecchia: 'Giusta' })
    const list = userFixList(t)
    expect(list).toEqual([
      { word: 'Pavonir', wrongs: ['pavonr', 'pavnoir'] },
      { word: 'Lorna', wrongs: ['lorna'] },
      { word: 'Giusta', wrongs: ['vecchia'] }
    ])
    expect(formatUserFixes([...list, { word: 'Vuota', wrongs: [' '] }, { word: '', wrongs: ['x'] }])).toBe(
      'pavonr → Pavonir\npavnoir → Pavonir\nlorna → Lorna\nvecchia → Giusta'
    )
  })
  it('aggiungi una forma sbagliata a una parola giusta', () => {
    const t = 'pavonr → Pavonir\nlorna → Lorna'
    expect(addUserFix(t, 'pavnoir', 'Pavonir')).toBe('pavonr → Pavonir\npavnoir → Pavonir\nlorna → Lorna')
    expect(addUserFix(t, 'finm', 'Finn')).toBe('pavonr → Pavonir\nlorna → Lorna\nfinm → Finn')
    // stava sotto Pavonir: si sposta (e Pavonir, rimasto vuoto, sparisce)
    expect(addUserFix(t, 'pavonr', 'Pavone')).toBe('lorna → Lorna\npavonr → Pavone')
    expect(addUserFix(t, 'due parole', 'X')).toBe(t)
  })
  it('preferenze pulite', () => {
    expect(cleanEditorPrefs({ virgolette: 'boh', maiuscole: false })).toMatchObject({ virgolette: 'caporali', maiuscole: false, ortografia: true })
  })
})
