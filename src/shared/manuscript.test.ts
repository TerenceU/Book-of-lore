import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STATS,
  addWords,
  buildManuscript,
  cleanStats,
  countText,
  isScene,
  scenesInOrder,
  splitManuscript,
  streakInfo,
  bookOf,
  wordsByBook,
  wordsInLast,
  cleanPrefs,
  DEFAULT_PREFS,
  normName,
  findCounterpart
} from './manuscript'

describe('manoscritto: conteggi', () => {
  it('conta parole e caratteri del testo, non della formattazione', () => {
    expect(countText("**Lorna** guardò [[Finn Ponter|Finn]] — l'uomo sorrise.\n\n## Titolo")).toEqual({
      words: 6,
      chars: 41
    })
    expect(countText('')).toEqual({ words: 0, chars: 0 })
  })
})

describe('manoscritto: albero', () => {
  const items = [
    { path: 'Manoscritto/Atto I/Capitolo 2/Scena b.md', title: 'Scena b', fm: { stato: 'finita' }, body: 'uno due tre' },
    { path: 'Manoscritto/Atto I/Capitolo 2/Scena a.md', title: 'Scena a', fm: { ordine: 1 }, body: 'uno' },
    { path: 'Manoscritto/Atto I/Capitolo 10/Capitolo 10.md', title: 'Capitolo 10', fm: { ordine: 1 }, body: 'sinossi lunga lunga' },
    { path: 'Manoscritto/Atto I/Capitolo 10/Apertura.md', title: 'Apertura', fm: { stato: 'rivista' }, body: 'a b' },
    { path: 'Personaggi/Lorna.md', title: 'Lorna', fm: {}, body: 'fuori' }
  ]
  const tree = buildManuscript(items, ['Manoscritto', 'Manoscritto/Atto I', 'Manoscritto/Atto II'])

  it('riconosce le scene', () => {
    expect(isScene('Manoscritto/Atto I/Capitolo 2/Scena a.md')).toBe(true)
    expect(isScene('Manoscritto/Atto I/Capitolo 10/Capitolo 10.md')).toBe(false)
    expect(isScene('Personaggi/Lorna.md')).toBe(false)
  })
  it('somma parole e stati per ramo, rispettando l\'ordine', () => {
    expect(tree.map((n) => n.name)).toEqual(['Atto I', 'Atto II'])
    const atto = tree[0]
    expect(atto.words).toBe(6)
    expect(atto.counts).toEqual({ bozza: 1, rivista: 1, finita: 1 })
    // Capitolo 10 ha ordine 1 nella nota cartella: viene prima
    expect(atto.children.map((n) => n.name)).toEqual(['Capitolo 10', 'Capitolo 2'])
    expect(atto.children[0].note).toBe('Manoscritto/Atto I/Capitolo 10/Capitolo 10.md')
    expect(scenesInOrder(tree).map((s) => s.name)).toEqual(['Apertura', 'Scena a', 'Scena b'])
  })
})

describe('manoscritto: copie di conflitto', () => {
  it('le copie (conflitto telefono) non sono versioni né scene', () => {
    const v = (title: string, passo: number, revisione?: number) => ({
      path: `Manoscritto/Libro/Cap/${title}.md`,
      title,
      fm: { id: 'x', scena: 's1', passo, stato: revisione ? 'rivista' : 'bozza', revisione },
      body: 'uno due'
    })
    const tree = buildManuscript(
      [v('Cap-bozza', 0), v('Cap-rev1', 1, 1), v('Cap-rev2', 2, 2), v('Cap-rev2 (conflitto telefono)', 2, 2), v('Cap-rev2 (conflitto telefono) 2', 2, 2)],
      ['Manoscritto', 'Manoscritto/Libro']
    )
    const scenes = scenesInOrder(tree)
    expect(scenes).toHaveLength(1)
    expect(scenes[0].versions!.map((x) => x.label)).toEqual(['Bozza', 'Revisione 1', 'Revisione 2'])
    expect(scenes[0].path).toBe('Manoscritto/Libro/Cap/Cap-rev2.md')
  })
})

describe('manoscritto: giorni di scrittura', () => {
  // martedì 8 dicembre 2026; la settimana va da lunedì 7 a domenica 13
  const today = new Date(2026, 11, 8, 15)
  const noRest = { soglia: 100, riposo: 0 }

  it('la serie conta i giorni di fila sopra la soglia; oggi non ancora scritto non la interrompe', () => {
    let s = addWords(DEFAULT_STATS, '2026-12-06', 150)
    s = addWords(s, '2026-12-07', 100)
    expect(streakInfo(s.giorni, noRest, today).current).toBe(2)
    s = addWords(s, '2026-12-08', 120)
    expect(streakInfo(s.giorni, noRest, today).current).toBe(3)
    s = addWords(s, '2026-12-08', -500)
    expect(s.giorni['2026-12-08']).toBe(0)
    expect(streakInfo(s.giorni, noRest, today).current).toBe(2)
    // sotto la soglia il giorno non conta
    expect(streakInfo({ '2026-12-07': 50 }, noRest, today).current).toBe(0)
  })

  it('i giorni di riposo (per settimana) non interrompono la serie', () => {
    const g = { '2026-12-01': 200, '2026-12-02': 200, '2026-12-04': 200, '2026-12-05': 200, '2026-12-06': 200 }
    // 3 dic saltato (riposo della settimana 30 nov), 7 dic saltato (riposo della settimana 7 dic)
    expect(streakInfo(g, { soglia: 100, riposo: 1 }, today)).toEqual({ current: 5, best: 5, restLeft: 0 })
    expect(streakInfo(g, { soglia: 100, riposo: 2 }, today)).toEqual({ current: 5, best: 5, restLeft: 1 })
    expect(streakInfo(g, noRest, today)).toEqual({ current: 0, best: 3, restLeft: 0 })
  })

  it('parole per libro e ultimi giorni', () => {
    let s = addWords(DEFAULT_STATS, '2026-12-08', 300, 'Lorna e Finn')
    s = addWords(s, '2026-12-01', 100, 'Il re dei ladri')
    s = addWords(s, '2026-10-01', 999, 'Vecchio')
    expect(bookOf('Manoscritto/Lorna e Finn/Capitolo 1/Scena 1.md')).toBe('Lorna e Finn')
    expect(wordsByBook(s, today, 30)).toEqual([
      ['Lorna e Finn', 300],
      ['Il re dei ladri', 100]
    ])
    expect(wordsInLast(s, today, 7)).toBe(300)
  })

  it('pulisce i dati letti dai file', () => {
    expect(cleanStats(null)).toEqual(DEFAULT_STATS)
    expect(cleanStats({ zoom: 9, carattere: 'x', giorni: { '2026-01-01': 4, ciao: 2 } })).toEqual({
      ...DEFAULT_STATS,
      zoom: 2,
      giorni: { '2026-01-01': 4 }
    })
    expect(cleanPrefs({ riposo: 12, soglia: 0, obiettivo: 'x' })).toEqual({ ...DEFAULT_PREFS, riposo: 6, soglia: 1 })
  })
})

describe('manoscritto: importazione', () => {
  it('Markdown: titolo del libro, capitoli, scene da titoli e da ***', () => {
    const md = [
      '---',
      'autore: io',
      '---',
      '# Polimorfeo',
      '',
      '## Capitolo 1 - Il villaggio',
      '',
      'Fertin, primavera.',
      '',
      '***',
      '',
      'La radura.',
      '',
      '## Capitolo 2',
      '',
      '### La piaga',
      '',
      'Testo *corsivo*.'
    ].join('\n')
    expect(splitManuscript(md, 'md', 'file')).toEqual([
      {
        title: 'Capitolo 1 - Il villaggio',
        scenes: [
          { title: 'Scena 1', body: 'Fertin, primavera.' },
          { title: 'Scena 2', body: 'La radura.' }
        ]
      },
      { title: 'Capitolo 2', scenes: [{ title: 'La piaga', body: 'Testo *corsivo*.' }] }
    ])
  })
  it('testo semplice: righe "Capitolo", paragrafi, prologo prima del primo capitolo', () => {
    const txt = 'Prima di tutto.\r\nCapitolo 1\r\nRiga uno.\r\n- trattino\r\n\r\n* * *\r\nDopo.\r\nCAPITOLO 2: Fine\r\nUltima.'
    expect(splitManuscript(txt, 'txt', 'Libro')).toEqual([
      { title: 'Inizio', scenes: [{ title: 'Scena 1', body: 'Prima di tutto.' }] },
      {
        title: 'Capitolo 1',
        scenes: [
          { title: 'Scena 1', body: 'Riga uno.\n\n\\- trattino' },
          { title: 'Scena 2', body: 'Dopo.' }
        ]
      },
      { title: 'CAPITOLO 2: Fine', scenes: [{ title: 'Scena 1', body: 'Ultima.' }] }
    ])
  })
  it('senza capitoli: uno solo col nome del file', () => {
    expect(splitManuscript('Solo testo.', 'txt', 'Bozza')).toEqual([{ title: 'Bozza', scenes: [{ title: 'Scena 1', body: 'Solo testo.' }] }])
  })
})

describe('manoscritto: importazione da Word', () => {
  it('capitoli in grassetto e *** con caratteri di escape (come escono da Word)', () => {
    const md = '**Capitolo 1**\n\nLorna corre.\n\n\*\*\*\n\nFinn parte.\n\n**Capitolo 2 - Il re**\n\nFine.'
    expect(splitManuscript(md, 'md', 'x')).toEqual([
      {
        title: 'Capitolo 1',
        scenes: [
          { title: 'Scena 1', body: 'Lorna corre.' },
          { title: 'Scena 2', body: 'Finn parte.' }
        ]
      },
      { title: 'Capitolo 2 - Il re', scenes: [{ title: 'Scena 1', body: 'Fine.' }] }
    ])
  })
})

describe('manoscritto: livelli', () => {
  it('libro in cima; atto se contiene gruppi o se lo dice la nota cartella; capitolo se contiene scene', () => {
    const tree = buildManuscript(
      [
        { path: 'Manoscritto/Libro A/Atto 1/Cap 1/S.md', title: 'S', fm: {}, body: '' },
        { path: 'Manoscritto/Libro B/Cap 1/S.md', title: 'S', fm: {}, body: '' },
        { path: 'Manoscritto/Libro B/Atto vuoto/Atto vuoto.md', title: 'Atto vuoto', fm: { livello: 'atto' }, body: '' }
      ],
      []
    )
    const [a, b] = tree
    expect([a.level, a.children[0].level, a.children[0].children[0].level]).toEqual(['libro', 'atto', 'capitolo'])
    expect(b.children.map((c) => [c.name, c.level])).toEqual([
      ['Atto vuoto', 'atto'],
      ['Cap 1', 'capitolo']
    ])
  })
})

describe('manoscritto: Mondo ↔ Manoscritto', () => {
  it('confronta i nomi senza badare a trattini, spazi e maiuscole', () => {
    expect(normName('Capitolo 1 – Il villaggio di Fertin')).toBe(normName('capitolo 1 -  il villaggio di Fertin'))
    expect(normName('L’incontro: parte 2')).toBe(normName("L'incontro꞉ parte 2"))
  })
  it('trova la corrispondente per nome, o per capitoli in comune', () => {
    const mondo = [
      { path: 'Libri/Libro 1 - Lorna e Finn', name: 'Libro 1 - Lorna e Finn', children: ['Capitolo 1 - Fertin', 'Capitolo 2 - La piaga'] },
      { path: 'Libri/Il re dei ladri', name: 'Il re dei ladri', children: ['Prologo'] }
    ]
    expect(findCounterpart('Il Re dei ladri', [], mondo)?.path).toBe('Libri/Il re dei ladri')
    expect(findCounterpart('Le cronache dei Tulifoglie', ['Capitolo 2 – La piaga', 'Capitolo 3'], mondo)?.path).toBe('Libri/Libro 1 - Lorna e Finn')
    expect(findCounterpart('Altro', ['Nulla'], mondo)).toBeUndefined()
  })
})
