import { describe, expect, it } from 'vitest'
import { indovinaMappa, leggiCsv, leggiTabella, righeInVoci, unisciVoci, vociInCsv } from './importa'
import { leggiLingua, nuovaLingua, scriviLingua } from './lingua'

describe('importazione', () => {
  it('CSV di Excel con punto e virgola e virgolette', () => {
    expect(leggiCsv('a;"b;c";"d ""e"""\r\n1;2;3', ';')).toEqual([
      ['a', 'b;c', 'd "e"'],
      ['1', '2', '3']
    ])
    const t = leggiTabella('parole.csv', '﻿italiano;parola;note\ncasa;dom;\nsole;aur;caldo\n')
    expect(t.colonne).toEqual(['italiano', 'parola', 'note'])
    const m = indovinaMappa(t.colonne)
    expect(m).toEqual({ it: 'italiano', parola: 'parola', origine: '', campo: '', note: 'note' })
    expect(righeInVoci(t.righe, m)).toEqual([
      { it: 'casa', parola: 'dom' },
      { it: 'sole', parola: 'aur', note: 'caldo' }
    ])
  })
  it('TSV senza titoli: prima colonna italiano, seconda la parola', () => {
    const t = leggiTabella('x.txt', 'casa\tdom\nsole\taur')
    expect(t.colonne).toEqual(['Colonna 1', 'Colonna 2'])
    expect(righeInVoci(t.righe, indovinaMappa(t.colonne))).toEqual([
      { it: 'casa', parola: 'dom' },
      { it: 'sole', parola: 'aur' }
    ])
  })
  it('file .js con un oggetto dentro (come il dizionario di un altro programma)', () => {
    const js = `// commento\nwindow.DIZ = {\n "aggiornato": "x",\n "voci": [\n {"it":"cuore","mg":"lebsen","origine":"radice ebr.","campo":"corpo","alt":[{"mg":"lebin","origine":"y"}],"fonti":{"he":"lêb","fi":""},"lex":"noun.body"}\n ]\n};\n`
    const t = leggiTabella('dizionario.js', js)
    const m = indovinaMappa(t.colonne)
    expect(m.parola).toBe('mg')
    expect(righeInVoci(t.righe, m)).toEqual([
      {
        it: 'cuore',
        parola: 'lebsen',
        origine: 'radice ebr.',
        campo: 'corpo',
        alt: [{ parola: 'lebin', origine: 'y' }],
        fonti: { he: 'lêb' },
        lex: 'noun.body'
      }
    ])
  })
  it('JSON: elenco, oggetto semplice, file di una lingua di Book Of Lore', () => {
    expect(
      righeInVoci(leggiTabella('a.json', '[{"word":"dom","italian":"casa"}]').righe, {
        it: 'italian',
        parola: 'word',
        origine: '',
        campo: '',
        note: ''
      })
    ).toEqual([{ it: 'casa', parola: 'dom' }])
    const s = leggiTabella('b.json', '{"casa":"dom"}')
    expect(righeInVoci(s.righe, indovinaMappa(s.colonne))).toEqual([{ it: 'casa', parola: 'dom' }])
    const l = nuovaLingua('manuale')
    l.voci.push({ it: 'sole', parola: 'aur', note: 'n' })
    const b = leggiTabella('lingua.json', scriviLingua(l))
    expect(righeInVoci(b.righe, indovinaMappa(b.colonne))).toEqual(l.voci)
    expect(() => leggiTabella('c.json', '{"a":1}')).toThrow()
  })
  it('unire: stessa parola italiana si aggiorna, le altre si aggiungono', () => {
    const r = unisciVoci(
      [
        { it: 'casa|case', parola: 'dom' },
        { it: 'sole', parola: 'aur' }
      ],
      [
        { it: 'Casa', parola: 'domus' },
        { it: 'luna', parola: 'lun' }
      ]
    )
    expect(r).toEqual({
      voci: [
        { it: 'Casa', parola: 'domus' },
        { it: 'sole', parola: 'aur' },
        { it: 'luna', parola: 'lun' }
      ],
      aggiunte: 1,
      aggiornate: 1
    })
    expect(unisciVoci([{ it: 'a', parola: 'b' }], [], true).voci).toEqual([])
  })
  it('CSV esportato si reimporta uguale', () => {
    const voci = [
      { it: 'io|me', parola: 'minek', origine: 'radice; finl. "minä"', campo: 'parole grammaticali', note: 'riga\ndue' },
      { it: 'casa', parola: 'husper', origine: '', campo: '', note: '' }
    ]
    const t = leggiTabella('x.csv', vociInCsv(voci))
    expect(righeInVoci(t.righe, indovinaMappa(t.colonne))).toEqual([voci[0], { it: 'casa', parola: 'husper' }])
    expect(leggiLingua('{}')?.voci).toEqual([])
  })
})
