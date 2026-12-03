import { describe, expect, it } from 'vitest'
import { SearchIndex, markdownToText, parseQuery, snippet, suggestNames } from './search'

const idx = new SearchIndex()
idx.set({ path: 'Luoghi/Città di Orienna.md', title: 'Città di Orienna', type: 'luoghi', fm: { aliases: ['La capitale'] }, body: 'Capitale del regno. Vi vive [[Lorna Locarn|Lorna]].' }, '1')
idx.set({ path: 'Personaggi/Lorna Locarn.md', title: 'Lorna Locarn', type: 'personaggi', fm: { residenza: ['[[Città di Orienna]]'] }, body: 'Giovane maga di **Fertin**. Ama il tè del Gurgardak.' }, '1')
idx.set({ path: 'Capitoli/Capitolo 1.md', title: 'Capitolo 1', type: 'capitoli', fm: {}, body: 'Lorna compie diciotto anni. Il villaggio di Fertin è in festa.' }, '1')

describe('ricerca', () => {
  it('ignora accenti e maiuscole', () => {
    expect(idx.search('citta')[0].path).toBe('Luoghi/Città di Orienna.md')
  })

  it('tutte le parole devono esserci', () => {
    expect(idx.search('lorna fertin').map((h) => h.path).sort()).toEqual(['Capitoli/Capitolo 1.md', 'Personaggi/Lorna Locarn.md'])
    expect(idx.search('lorna gurgardak').map((h) => h.path)).toEqual(['Personaggi/Lorna Locarn.md'])
  })

  it('prefissi e frasi esatte', () => {
    expect(idx.search('gurgar').map((h) => h.path)).toEqual(['Personaggi/Lorna Locarn.md'])
    expect(idx.search('"diciotto anni"').map((h) => h.path)).toEqual(['Capitoli/Capitolo 1.md'])
    expect(idx.search('"anni diciotto"')).toEqual([])
  })

  it('altri nomi e filtro per tipo', () => {
    expect(idx.search('capitale', { type: 'luoghi' })[0].where).toBe('nomi')
    expect(idx.search('lorna', { type: 'capitoli' }).map((h) => h.path)).toEqual(['Capitoli/Capitolo 1.md'])
  })

  it('il titolo pesa di più', () => {
    expect(idx.search('lorna')[0].path).toBe('Personaggi/Lorna Locarn.md')
  })

  it('aggiorna e rimuove', () => {
    const i = new SearchIndex()
    i.set({ path: 'a.md', title: 'A', fm: {}, body: 'mela' }, '1')
    i.set({ path: 'a.md', title: 'A', fm: {}, body: 'pera' }, '2')
    expect(i.search('mela')).toEqual([])
    expect(i.search('pera')).toHaveLength(1)
    i.remove('a.md')
    expect(i.search('pera')).toEqual([])
  })
})

describe('testo e estratti', () => {
  it('markdown in testo semplice', () => {
    expect(markdownToText('## Titolo\n- **uno** e [[A|alias]] e [[Cartella/B]]').trim()).toBe('Titolo\nuno e alias e B')
  })
  it('query', () => {
    expect(parseQuery('Città "la capitale" ORIENNA')).toEqual({ words: ['citta', 'orienna'], phrases: ['la capitale'] })
  })
  it('estratto con evidenziazione', () => {
    const s = snippet('Una lunga storia in cui Lorna parte da Fertin.', ['fertin'])
    expect(s.filter((x) => x.mark).map((x) => x.text)).toEqual(['Fertin'])
    expect(s.map((x) => x.text).join('')).toBe('Una lunga storia in cui Lorna parte da Fertin.')
  })
})


describe('suggerimenti di nomi', () => {
  const list = [
    { path: 'a', title: 'Lorna Locarn', aliases: [] },
    { path: 'b', title: 'Lefus Locarn', aliases: [] },
    { path: 'c', title: 'Robard Dornagar', aliases: ['Robard III', 'Il Re'] },
    { path: 'd', title: 'Orienna', aliases: [] }
  ]
  it('ordina per inizio, parola, contenuto', () => {
    expect(suggestNames('lo', list).map((m) => m.candidate.path)).toEqual(['a', 'b'])
    expect(suggestNames('locarn', list).map((m) => m.candidate.path)).toEqual(['b', 'a'])
    expect(suggestNames('ienn', list).map((m) => m.candidate.path)).toEqual(['d'])
  })
  it('trova gli altri nomi', () => {
    const m = suggestNames('il re', list)
    expect(m[0].candidate.path).toBe('c')
    expect(m[0].alias).toBe('Il Re')
  })
})
