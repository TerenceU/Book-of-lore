import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { Thesaurus, baseForms, contentWords, matchCase, parseSenseLabel } from './thesaurus'
import { cleanWiki, looksItalian, parseWikitext } from './wiktionary'

const fixture = (n: string): string => readFileSync(resolve(__dirname, 'fixtures', n), 'utf8')

describe('thesaurus (formato MyThes)', () => {
  const small = new Thesaurus(
    ['UTF-8', 'corona|2', '(s.f.)|diadema|ghirlanda|serto', '(s.f.)|autorità|regno', 'dorato|1', '(agg. Del colore dell\'oro)|aureo|d\'oro|ambrato', 'stella|1', '(s.f.)|astro|sole'].join('\n')
  )

  it('legge voci e significati', () => {
    expect(small.size).toBe(3)
    const c = small.lookup('Corona')!
    expect(c.word).toBe('corona')
    expect(c.senses.map((s) => s.words)).toEqual([['diadema', 'ghirlanda', 'serto'], ['autorità', 'regno']])
    expect(c.senses[0].pos).toBe('nome')
    expect(small.lookup('dorato')!.senses[0].gloss).toBe("Del colore dell'oro")
  })

  it('trova la forma base di una parola flessa', () => {
    expect(small.lookup('corone')!.word).toBe('corona')
    expect(small.lookup('dorate')!.word).toBe('dorato')
    expect(small.lookup('dorata')!.word).toBe('dorato')
    expect(small.lookup('xyz')).toBeNull()
  })

  it('parole vicine: le voci che la elencano', () => {
    expect(small.related('sole')).toEqual(['stella'])
  })

  it('categorie del significato', () => {
    expect(parseSenseLabel('(v. Avvilire)')).toEqual({ pos: 'verbo', gloss: 'Avvilire' })
    expect(parseSenseLabel('(s.m. Cibo a base di agnello)')).toEqual({ pos: 'nome', gloss: 'Cibo a base di agnello' })
    expect(parseSenseLabel('(agg.)')).toEqual({ pos: 'aggettivo', gloss: '' })
  })

  it('forme base', () => {
    expect(baseForms('petali')).toContain('petalo')
    expect(baseForms('bianchi')).toContain('bianco')
    expect(baseForms('brillava')).toContain('brillare')
    expect(baseForms('fiorisce')).toContain('fiorire')
  })

  it('il file vero si carica e risponde', () => {
    const t = new Thesaurus(readFileSync(resolve(__dirname, '../renderer/src/spell/thes/th_it_IT_v2.dat'), 'utf8'))
    expect(t.size).toBeGreaterThan(20000)
    const words = t.lookup('corona')!.senses.flatMap((s) => s.words)
    expect(words).toContain('ghirlanda')
    expect(t.lookup('dorate')!.word).toBe('dorato')
    expect(t.related('sole')).toContain('stella')
  })
})

describe('frasi e maiuscole', () => {
  it('parole importanti di una frase', () => {
    expect(contentWords('il colore del sole')).toEqual(['colore', 'sole'])
    expect(contentWords("La corona con i petali dell'oro")).toEqual(['corona', 'petali', 'oro'])
  })
  it('maiuscola come nel testo', () => {
    expect(matchCase('ghirlanda', 'Corona')).toBe('Ghirlanda')
    expect(matchCase('ghirlanda', 'corona')).toBe('ghirlanda')
  })
})

describe('Wikizionario', () => {
  it('legge significati, sinonimi e parole collegate', () => {
    const e = parseWikitext('corona', fixture('corona.wiki'))!
    expect(e.senses[0].pos).toBe('nome')
    expect(e.senses[0].defs.length).toBeGreaterThan(5)
    expect(e.senses[0].defs[0]).toMatch(/^\(storia, politica, diritto\) ornamento costituito/)
    expect(e.sinonimi).toEqual(expect.arrayContaining(['ghirlanda', 'serto', 'diadema', 'aureola', 'cornice']))
    expect(e.collegate).toEqual(expect.arrayContaining(['coronamento', 'incoronazione', 'coroncina']))
    // le traduzioni non entrano
    expect(e.sinonimi).not.toContain('crown')
    expect(e.formOf).toEqual([]) // «… di coronare» è senza collegamento
  })

  it('forme flesse: porta alla parola base', () => {
    expect(parseWikitext('petali', fixture('petali.wiki'))!.formOf).toEqual(['petalo'])
    const d = parseWikitext('dorata', fixture('dorata.wiki'))!
    expect(d.formOf).toEqual(['dorato', 'dorare'])
    expect(d.sinonimi).toEqual(expect.arrayContaining(['ricoperta d’oro', 'gialla', 'fulva']))
    expect(d.contrari).toEqual(expect.arrayContaining(['scura', 'nera']))
    expect(parseWikitext('fiorì', fixture('fiorì.wiki'))!.formOf).toEqual(['fiorire'])
  })

  it('pagina senza italiano', () => {
    expect(parseWikitext('x', '== {{-en-}} ==\n{{-sost-|en}}\n# thing')).toBeNull()
  })

  it('pulizia del markup e titoli', () => {
    expect(cleanWiki("{{Term|botanica|it}} parte [[centrale]] della [[a|cornice]] '''x'''")).toBe('(botanica) parte centrale della cornice x')
    expect(looksItalian('giallo oro')).toBe(true)
    expect(looksItalian('黄金')).toBe(false)
    expect(looksItalian('Goldgelb')).toBe(true)
  })
})
