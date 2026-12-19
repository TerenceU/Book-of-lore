import { describe, expect, it } from 'vitest'
import type { Tappa } from '@shared/lingue/viaggio'
import { parziale, testoParziale } from './parziali'

const tappe = [
  { tipo: 'partenza', lingue: [
    { codice: 'he', lingua: 'ebr.', parola: 'בית', ruolo: 'inizio' },
    { codice: 'fr', lingua: 'fr.', parola: 'maison', ruolo: 'fine' }
  ] },
  { tipo: 'riscrittura', codice: 'he', da: 'בית', a: 'bayit', regole: [] },
  { tipo: 'pezzo', codice: 'he', ruolo: 'inizio', da: 'bayit', pezzo: 'ba', come: '' },
  { tipo: 'pezzo', codice: 'fr', ruolo: 'fine', da: 'maison', pezzo: 'son', come: '' },
  { tipo: 'unione', parola: 'bason', cambi: [] },
  { tipo: 'parolaFinale', prima: 'bason', dopo: 'bazon', regole: [] },
  { tipo: 'dizionario', parola: 'bazon' }
] as unknown as Tappa[]

describe('la parola dopo ogni passo', () => {
  it('dalle parole vere alla parola finita', () => {
    expect(testoParziale(parziale(tappe, 'fonti'))).toBe('ebr. בית · fr. maison')
    expect(testoParziale(parziale(tappe, 'riscrittura'))).toBe('ebr. bayit · fr. maison')
    expect(testoParziale(parziale(tappe, 'pezzi'))).toBe('ba + son')
    expect(testoParziale(parziale(tappe, 'unione'))).toBe('bason')
    expect(testoParziale(parziale(tappe, 'lunghezza'))).toBe('bason')
    expect(testoParziale(parziale(tappe, 'finale'))).toBe('bazon')
  })
  it('una parola senza viaggio di nascita: sempre la parola finita', () => {
    const solo = [{ tipo: 'dizionario', parola: 'dom' }] as unknown as Tappa[]
    expect(testoParziale(parziale(solo, 'pezzi'))).toBe('dom')
  })
})
