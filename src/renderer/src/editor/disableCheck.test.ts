import { describe, expect, it } from 'vitest'
import { DEFAULT_EDITOR_PREFS } from '@shared/autocorrect'
import { grammarHints, tokenize } from '@shared/proofing'
import { disableCheckFor } from './disableCheck'

const p = DEFAULT_EDITOR_PREFS

describe('disableCheckFor', () => {
  it('ortografia, dubbi, accenti, frase', () => {
    expect(disableCheckFor({ kind: 'spell', word: 'xx' })!.patch(p)).toEqual({ ortografia: false })
    expect(disableCheckFor({ kind: 'gram', fix: null, why: '', soft: true })!.patch(p)).toEqual({ dubbi: false })
    expect(disableCheckFor({ kind: 'gram', fix: 'lì', why: '', group: 'accenti' })!.patch(p)).toEqual({ accenti: false })
    expect(disableCheckFor({ kind: 'gram', fix: ' ', why: '', group: 'frasi' })!.name).toBe('Forma della frase')
  })

  it('stile e tic', () => {
    expect(disableCheckFor({ kind: 'style', style: 'rafforzativo', why: '' })!.patch(p)).toEqual({ stileAvverbi: false })
    const tic = disableCheckFor({ kind: 'tic', tic: 'gesti', id: 'x', label: 'annuì', why: '' })!
    expect(tic.name).toBe('Tic: gesti')
    const out = tic.patch(p).tics!
    expect(out.categorie.gesti).toBe(false)
    expect(out.categorie.parole).toBe(p.tics.categorie.parole)
  })

  it('le segnalazioni della grammatica dicono da quale controllo vengono', () => {
    const text = 'Era li vicino.  Poi andò.'
    const hints = grammarHints(text, tokenize(text), { accents: true, sentences: true })
    expect(hints.find((h) => h.fix === 'lì')?.group).toBe('accenti')
    expect(hints.find((h) => h.why === 'Spazio doppio')?.group).toBe('frasi')
  })
})
