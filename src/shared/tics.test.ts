import { describe, expect, it } from 'vitest'
import { tokenize } from './proofing'
import { DEFAULT_TIC_SETTINGS, FreqList, TicMatcher, cleanTicSettings, countTics, findTics, markdownParagraphs, parseTicList, type TicSettings } from './tics'

const hits = (m: TicMatcher, text: string): string[] => m.match(text, tokenize(text)).map((h) => text.slice(h.from, h.to))

describe('lista personale', () => {
  it('legge una riga per tic, salta vuote e commenti', () => {
    const l = parseTicList('annuì\n\n# commento\nscosse la testa\nsospir*\n...\nannuì')
    expect(l.map((t) => t.label)).toEqual(['annuì', 'scosse la testa', 'sospir*', '...'])
    expect(l[3].punct).toBe('…')
  })

  it('trova parole, espressioni, radici e punteggiatura', () => {
    const m = new TicMatcher(parseTicList('annuì\nscosse la testa\nsospir*\n…\nl’ombra'))
    expect(hits(m, 'Lui annuì e scosse la testa… Poi sospirò, sospirando.')).toEqual(['annuì', 'scosse la testa', '…', 'sospirò', 'sospirando'])
    expect(hits(m, 'Annuì. Dall’ombra uscì l’ombra.')).toEqual(['Annuì', 'l’ombra'])
  })

  it('un’espressione non scavalca la punteggiatura', () => {
    const m = new TicMatcher(parseTicList('scosse la testa'))
    expect(hits(m, 'Scosse la, testa')).toEqual([])
  })

  it('conta le volte', () => {
    const [t] = countTics(parseTicList('annuì'), ['Annuì.', 'Lei annuì, poi annuì ancora.'], tokenize)
    expect(t.count).toBe(3)
  })

  it('in modalità lista la ricerca automatica non c’è', () => {
    const s: TicSettings = { ...DEFAULT_TIC_SETTINGS, modo: 'lista', lista: 'annuì' }
    const out = findTics(Array(50).fill('Poi annuì. Poi sospirò… Poi scosse la testa!'), tokenize, { settings: s, freq: null })
    expect(out.map((t) => t.id)).toEqual(['lista:annuì'])
  })
})

describe('ricerca automatica', () => {
  const freq = new FreqList('#totale 1000000\ne 50000\nla 40000\npoi 3000\nguardò 2\nlocanda 5\ncasa 900\nsospirò 1\n')
  const book = Array.from({ length: 60 }, (_, i) =>
    i % 2
      ? `Poi guardò la casa ${i}. Poi si avvicinò alla porta e sospirò… Lui scosse la testa.`
      : `Mentre la locanda dormiva, Ugo guardò fuori. Poi si avvicinò al fuoco e annuì.`
  )
  const all = findTics(book, tokenize, { settings: DEFAULT_TIC_SETTINGS, freq })
  const ids = all.map((t) => t.id)

  it('trova gesti, parole, espressioni, inizi di frase e punteggiatura', () => {
    expect(ids).toContain('gesti:sospir*')
    expect(ids).toContain('gesti:scosse la testa')
    expect(ids).toContain('parole:guardò')
    expect(ids).toContain('espressioni:si avvicinò')
    expect(ids).toContain('inizi:poi')
    expect(ids).toContain('punteggiatura:…')
  })

  it('salta nomi propri, nomi di cose e parole che l’italiano non conosce', () => {
    expect(ids).not.toContain('parole:ugo')
    expect(ids).not.toContain('parole:locanda')
  })

  it('le categorie filtrano', () => {
    const s = { ...DEFAULT_TIC_SETTINGS, categorie: { ...DEFAULT_TIC_SETTINGS.categorie, gesti: false, punteggiatura: false } }
    const ids2 = findTics(book, tokenize, { settings: s, freq }).map((t) => t.kind)
    expect(ids2).not.toContain('gesti')
    expect(ids2).not.toContain('punteggiatura')
    expect(ids2).toContain('parole')
  })

  it('senza confronto con l’italiano niente parole; senza i propri testi niente espressioni', () => {
    const a = findTics(book, tokenize, { settings: { ...DEFAULT_TIC_SETTINGS, italiano: false }, freq }).map((t) => t.kind)
    expect(a).not.toContain('parole')
    expect(a).toContain('espressioni')
    const b = findTics(book, tokenize, { settings: { ...DEFAULT_TIC_SETTINGS, testi: false }, freq }).map((t) => t.kind)
    expect(b).not.toContain('espressioni')
    expect(b).toContain('parole')
  })

  it('l’inizio di frase si segna solo a inizio frase', () => {
    const m = new TicMatcher(all.filter((t) => t.id === 'inizi:poi'))
    expect(hits(m, 'Poi venne. E poi andò. «Poi?»')).toEqual(['Poi', 'Poi'])
  })
})

describe('preferenze e testo', () => {
  it('ripulisce le preferenze', () => {
    expect(cleanTicSettings({ modo: 'x', sensibilita: 'alta', categorie: { gesti: false } })).toMatchObject({ modo: 'automatica', sensibilita: 'alta', categorie: { gesti: false, parole: true } })
  })

  it('paragrafi dal markdown come li vede l’editor', () => {
    expect(markdownParagraphs('# Titolo\n\nUno **due** [[Ugo|lui]] tre.\nriga\n\n- voce')).toEqual(['Titolo', 'Uno due ￼ tre. riga', 'voce'])
  })
})
