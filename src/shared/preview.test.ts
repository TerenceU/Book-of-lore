import { describe, expect, it } from 'vitest'
import { firstParagraph, notePreview, noteFieldValues } from './preview'
import { TYPE_BY_ID } from './schema'

describe('anteprima di una scheda', () => {
  it('prende il primo paragrafo vero, senza titoli né collegamenti in forma grezza', () => {
    expect(firstParagraph('## Storia\n\nCittà cinta da mura, sulla [[Via del Sale|via]] del **sale**.\n\nAltro.')).toBe(
      'Città cinta da mura, sulla via del sale.'
    )
    expect(firstParagraph('## Personalità\n\n## Storia\n')).toBe('')
  })

  it('mostra i campi compilati del tipo, le etichette e gli altri nomi', () => {
    const p = notePreview({
      title: 'Lorna',
      type: TYPE_BY_ID.get('personaggi'),
      fm: { aliases: ['la Rossa'], tags: ['#protagonista'], eta: '17', sesso: 'Femmina', residenza: ['[[Harrowgate]]'], morto: false },
      body: 'Ladra di Harrowgate.'
    })
    expect(p.aliases).toEqual(['la Rossa'])
    expect(p.tags).toEqual(['protagonista'])
    expect(p.text).toBe('Ladra di Harrowgate.')
    expect(p.fields).toEqual([
      { label: 'Sesso', value: 'Femmina' },
      { label: 'Età', value: '17' },
      { label: 'Luogo di residenza', value: 'Harrowgate' }
    ])
  })

  it('accorcia i testi lunghi', () => {
    const p = notePreview({ title: 'X', fm: {}, body: 'parola '.repeat(100) })
    expect(p.text.length).toBeLessThanOrEqual(240)
    expect(p.text.endsWith('…')).toBe(true)
  })

  it('per inserirli nel testo dà tutti i campi compilati, interi', () => {
    const lungo = 'molto '.repeat(30).trim()
    const f = noteFieldValues({
      type: TYPE_BY_ID.get('personaggi'),
      fm: { titoli: ['Principe', 'Ladro'], eta: '17', altezza: '', peso: '50 kg', etnia: lungo }
    })
    expect(f).toEqual([
      { label: 'Titoli', value: 'Principe, Ladro' },
      { label: 'Età', value: '17' },
      { label: 'Peso', value: '50 kg' },
      { label: 'Etnia', value: lungo }
    ])
  })
})
