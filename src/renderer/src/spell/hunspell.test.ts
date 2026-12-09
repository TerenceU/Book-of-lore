// @vitest-environment happy-dom
import { readFileSync } from 'fs'
import { join } from 'path'
import { beforeAll, describe, expect, it } from 'vitest'
import { type Speller, createSpeller } from './hunspell'
import { autoFixFor, grammarHints, tokenize, wordOk } from '@shared/proofing'

let sp: Speller
beforeAll(async () => {
  const dir = join(__dirname, 'dict')
  sp = await createSpeller(readFileSync(join(dir, '../vendor/hunspell.wasm')), readFileSync(join(dir, 'it_IT.aff')), readFileSync(join(dir, 'it_IT.dic')))
})

describe('dizionario italiano', () => {
  it('trova gli errori della frase e li corregge', () => {
    const s = 'Coem sarrebbe a dier, in oltre'
    const wrong = tokenize(s).filter((t) => !wordOk(t.text, (w) => sp.correct(w)))
    expect(wrong.map((t) => t.text)).toEqual(['Coem', 'sarrebbe', 'dier'])
    expect(wrong.map((t) => autoFixFor(t.text, sp.suggest(t.text)[0]))).toEqual(['Come', 'sarebbe', 'dire'])
    expect(grammarHints(s, tokenize(s)).map((h) => h.fix)).toEqual(['inoltre'])
  })
  it('accetta apostrofi, accenti e maiuscole', () => {
    for (const w of ["l’ora", "c'è", "po'", 'perché', 'Città', 'PERCHÉ', "dell'altro", 'andavamo']) expect(wordOk(w, (x) => sp.correct(x)), w).toBe(true)
    for (const w of ['perchè', "un'altro", 'dovè']) expect(wordOk(w, (x) => sp.correct(x)), w).toBe(false)
  })
})
