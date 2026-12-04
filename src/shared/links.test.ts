import { describe, expect, it } from 'vitest'
import { LinkResolver, linksInText, linksInValue, parseWikiLink, replaceLinks, safeFileName, splitLinkQuery } from './links'

describe('collegamenti', () => {
  it('trova i link con alias e sezione', () => {
    expect(linksInText('Vedi [[Lorna]], [[Lonstadrek|la città]] e [[Storia#Era 4]].')).toEqual([
      { target: 'Lorna', heading: undefined, alias: undefined },
      { target: 'Lonstadrek', heading: undefined, alias: 'la città' },
      { target: 'Storia', heading: 'Era 4', alias: undefined }
    ])
  })

  it('link nel frontmatter', () => {
    expect(linksInValue({ razze: ['[[Umani]]', '[[Elfi]]'], x: 3 }).map((l) => l.target)).toEqual(['Umani', 'Elfi'])
  })

  it('rinomina mantenendo alias', () => {
    const out = replaceLinks('[[Lorna]] e [[lorna|lei]] e [[Altro]]', (l) =>
      l.target.toLowerCase() === 'lorna' ? { ...l, target: 'Lorna Dornagar' } : undefined
    )
    expect(out).toBe('[[Lorna Dornagar]] e [[Lorna Dornagar|lei]] e [[Altro]]')
  })

  it('risolve per nome e per percorso', () => {
    const r = new LinkResolver(['Personaggi/Lara.md', 'Personaggi/Corte/Lara.md', 'Luoghi/Lonstadrek.md'])
    expect(r.resolve('lonstadrek')).toBe('Luoghi/Lonstadrek.md')
    expect(r.resolve('Lara')).toBe('Personaggi/Lara.md')
    expect(r.resolve('Corte/Lara')).toBe('Personaggi/Corte/Lara.md')
    expect(r.linkTextFor('Personaggi/Corte/Lara.md')).toBe('Corte/Lara')
    expect(r.linkTextFor('Personaggi/Lara.md')).toBe('Lara')
  })

  it('nomi di file sicuri', () => {
    expect(safeFileName('Lara (orchessa)')).toBe('Lara (orchessa)')
    expect(safeFileName('Cap. 1: L\'inizio?')).toBe("Cap. 1꞉ L'inizio")
    expect(safeFileName('  ')).toBe('Senza nome')
  })
})


describe('nomi abbreviati', () => {
  it('Nome|testo mentre si scrive', () => {
    expect(splitLinkQuery('Alfred Cos')).toEqual({ name: 'Alfred Cos' })
    expect(splitLinkQuery('Alfred Cosimof | Alfred')).toEqual({ name: 'Alfred Cosimof', alias: 'Alfred' })
    expect(splitLinkQuery('Alfred Cosimof|')).toEqual({ name: 'Alfred Cosimof', alias: undefined })
    expect(splitLinkQuery('Alfred|Al]]')).toEqual({ name: 'Alfred', alias: 'Al' })
  })
  it('spazi attorno a | ignorati', () => {
    expect(parseWikiLink('[[Alfred Cosimof | Alfred]]')).toEqual({ target: 'Alfred Cosimof', heading: undefined, alias: 'Alfred' })
  })
})
