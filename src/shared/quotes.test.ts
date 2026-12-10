import { describe, expect, it } from 'vitest'
import { convertQuotes, quotePair, typedQuote } from './quotes'

const caporali = (s: string): string => convertQuotes(s, 'caporali').text

describe('rigeneratore di virgolette', () => {
  it('dialoghi con le " dritte diventano caporali', () => {
    expect(caporali('"Ciao," disse Lorna. "Come stai?"')).toBe('«Ciao,» disse Lorna. «Come stai?»')
    expect(caporali('Mi guardò: "Non è il momento".')).toBe('Mi guardò: «Non è il momento».')
    expect(caporali('"Sì" — rispose — "vengo anch\'io".')).toBe("«Sì» — rispose — «vengo anch'io».")
    expect(caporali('("forse")')).toBe('(«forse»)')
    expect(caporali('*"Corri!"* gridò.')).toBe('*«Corri!»* gridò.')
  })

  it('da caporali e alte a ogni stile, e di nuovo indietro', () => {
    const src = '«Dove vai?» chiese. “Lontano”, rispose.'
    expect(convertQuotes(src, 'alte').text).toBe('“Dove vai?” chiese. “Lontano”, rispose.')
    expect(convertQuotes(src, 'dritte').text).toBe('"Dove vai?" chiese. "Lontano", rispose.')
    expect(caporali(convertQuotes(src, 'dritte').text)).toBe('«Dove vai?» chiese. «Lontano», rispose.')
  })

  it('non tocca gli apostrofi', () => {
    const s = "«L'altro giorno un po' di gente è venuta all’osteria» disse. Un po’ dopo, l’ho visto."
    expect(caporali(s)).toBe(s)
    expect(convertQuotes(s, 'caporali').changed).toBe(0)
    expect(caporali("\"Dammi un po' d'acqua, per l'amor del cielo.\"")).toBe("«Dammi un po' d'acqua, per l'amor del cielo.»")
    expect(caporali('Negli anni ‘70 c’era “un’altra” musica.')).toBe('Negli anni ‘70 c’era «un’altra» musica.')
  })

  it('citazioni dentro i dialoghi vanno al livello dopo', () => {
    expect(caporali('«Mi ha detto «vieni subito» e se n’è andato.»')).toBe('«Mi ha detto “vieni subito” e se n’è andato.»')
    expect(caporali('"Mi ha detto "vieni subito" e se n\'è andato."')).toBe("«Mi ha detto “vieni subito” e se n'è andato.»")
    expect(caporali('«Sul cartello c’era scritto ‘Vietato entrare’, giuro.»')).toBe(
      '«Sul cartello c’era scritto “Vietato entrare”, giuro.»'
    )
    expect(convertQuotes('«Mi disse «vieni» e basta.»', 'alte').text).toBe('“Mi disse ‘vieni’ e basta.”')
    // tre livelli
    expect(caporali('«Lui ha detto «lei ha urlato «basta» tre volte» ieri.»')).toBe(
      '«Lui ha detto “lei ha urlato ‘basta’ tre volte” ieri.»'
    )
  })

  it('le parole messe in evidenza con ‘ ’ fuori dai dialoghi restano', () => {
    const s = 'La cosiddetta ‘magia’ dei Passotti non era magia.'
    expect(caporali(s)).toBe(s)
  })

  it('una ’ dopo po’, di’ non chiude la citazione', () => {
    expect(caporali('«Mi disse ‘aspetta un po’ qui’ e sparì.»')).toBe('«Mi disse “aspetta un po’ qui” e sparì.»')
  })

  it('virgolette dispari: il paragrafo resta com’è e si segnala', () => {
    const src = 'Primo paragrafo, "giusto".\n\n"Ciao, disse lui, e se ne andò.\n\nTerzo "anche questo".'
    const r = convertQuotes(src, 'caporali')
    expect(r.text).toBe('Primo paragrafo, «giusto».\n\n"Ciao, disse lui, e se ne andò.\n\nTerzo «anche questo».')
    expect(r.changed).toBe(4)
    expect(r.issues).toHaveLength(1)
    expect(r.issues[0]).toMatchObject({ line: 3, skipped: true })
    expect(r.issues[0].text).toContain('Ciao, disse lui')
  })

  it('dritte che chiudono prima di aprire: si segnala', () => {
    const r = convertQuotes('Disse" una cosa e poi "', 'caporali')
    expect(r.text).toBe('Disse" una cosa e poi "')
    expect(r.issues[0].skipped).toBe(true)
  })

  it('dialogo su più paragrafi: si riapre e non si segnala; aperta e mai chiusa sì', () => {
    const multi = '«Il primo giorno arrivammo al fiume.\n\n«Il secondo giorno lo attraversammo.»'
    expect(convertQuotes(multi, 'alte')).toMatchObject({
      text: '“Il primo giorno arrivammo al fiume.\n\n“Il secondo giorno lo attraversammo.”',
      issues: []
    })
    const r = convertQuotes('«Non finisce mai.\n\nPoi andò via.', 'caporali')
    expect(r.issues).toHaveLength(1)
    expect(r.issues[0]).toMatchObject({ line: 1, skipped: false })
  })

  it('non tocca frontmatter, codice, collegamenti, indirizzi e HTML', () => {
    const src = [
      '---',
      'titolo: "La scena"',
      'id: "abc"',
      '---',
      '',
      'Vide [[Lorna|"la rossa"]] e [[Città "Vecchia"]]. "Andiamo," disse.',
      '',
      `Il codice \`print("x")\` e il sito "https://esempio.it/l'altro" e [link](https://x.it/"y") e <span title="t">"sì"</span>.`,
      '',
      '```',
      'a = "b"',
      '```'
    ].join('\n')
    const out = caporali(src)
    expect(out).toContain('titolo: "La scena"')
    expect(out).toContain('[[Lorna|"la rossa"]] e [[Città "Vecchia"]]. «Andiamo,» disse.')
    expect(out).toContain('`print("x")`')
    expect(out).toContain("«https://esempio.it/l'altro»")
    expect(out).toContain('(https://x.it/"y")')
    expect(out).toContain('<span title="t">«sì»</span>')
    expect(out).toContain('a = "b"')
  })

  it('riscrivere due volte non cambia più niente', () => {
    const src = '"Ciao," disse. "Mi ha detto "vai" e sono andato."\n\nLui: ‘forse’.'
    const once = convertQuotes(src, 'caporali')
    const twice = convertQuotes(once.text, 'caporali')
    expect(twice.changed).toBe(0)
    expect(twice.text).toBe(once.text)
  })

  it('le " senza verso chiaro si alternano se sono pari', () => {
    expect(caporali('Lui"disse"così')).toBe('Lui«disse»così')
  })

  it('livelli oltre il terzo', () => {
    expect(quotePair('caporali', 3)).toEqual(['“', '”'])
    expect(quotePair('alte', 2)).toEqual(['‘', '’'])
  })
})

describe('virgolette mentre si scrive', () => {
  it('apre e chiude al livello giusto', () => {
    expect(typedQuote('', 'caporali')).toBe('«')
    expect(typedQuote('«Ciao', 'caporali')).toBe('»')
    expect(typedQuote('«Mi disse ', 'caporali')).toBe('“')
    expect(typedQuote('«Mi disse “vieni', 'caporali')).toBe('”')
    expect(typedQuote('«Mi disse “vieni” e', 'caporali')).toBe('»')
    expect(typedQuote('“Mi disse ', 'alte')).toBe('‘')
    expect(typedQuote('“Mi disse ‘vieni', 'alte')).toBe('’')
    expect(typedQuote('“Mi disse ‘vieni’ e', 'alte')).toBe('”')
    expect(typedQuote("«L'altro ", 'caporali')).toBe('“')
    expect(typedQuote('Ciao', 'dritte')).toBeNull()
  })
})
