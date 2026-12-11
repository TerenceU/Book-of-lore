import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { Traduttore, testoDi } from './traduttore'
import { creaMotore, fusionePredefinita } from './fusione'
import { SORGENTI } from './sorgenti'
import { grammaticaVuota, type Grammatica, type Voce } from './lingua'
import { lemmi, numeroItaliano, formeVerbo } from './italiano'

// Frasi tradotte dal Traduttore Metowir originale, col suo dizionario.
const atteso = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'traduzioni-attese.json'), 'utf8')) as {
  voci: Voce[]
  casi: { it: string; mg: string; tipi: string[]; mancanti: string[]; indietro: string }[]
}

const GRAMMATICA: Grammatica = {
  togliArticoli: true,
  elisione: true,
  numeriComposti: true,
  speciali: [
    { tipo: 'prefisso', pezzo: 'le', parole: ['a'], cedeAlDizionario: true },
    { tipo: 'prefisso', pezzo: 'ya', parole: ['e', 'ed'], cedeAlDizionario: true },
    { tipo: 'prefisso', pezzo: 'de', parole: ['di', 'per'], cedeAlDizionario: true }
  ]
}

describe('traduttore', () => {
  const t = new Traduttore(atteso.voci, GRAMMATICA, creaMotore(fusionePredefinita(), SORGENTI))
  for (const c of atteso.casi)
    it(`come l'originale: ${c.it}`, () => {
      const r = t.daItaliano(c.it)
      expect(testoDi(r)).toBe(c.mg)
      expect(r.pezzi.map((p) => p.tipo)).toEqual(c.tipi)
      expect(r.mancanti).toEqual(c.mancanti)
      expect(testoDi(t.versoItaliano(c.mg.replace(/\[([^\]]*)\]/g, '$1')), true)).toBe(c.indietro)
    })

  it('lingua manuale senza grammatica: articoli e preposizioni restano parole', () => {
    const m = new Traduttore(
      [
        { it: 'casa', parola: 'dom' },
        { it: 'la', parola: 'ta' }
      ],
      grammaticaVuota()
    )
    const r = m.daItaliano('la casa di Marco')
    expect(testoDi(r)).toBe('ta dom [di] Marco')
    expect(r.mancanti).toEqual(['di'])
    expect(r.pezzi.map((p) => p.tipo)).toEqual(['ok', 'ok', 'ignoto', 'nome'])
  })
  it('senza elisione i prefissi si attaccano e basta', () => {
    const g: Grammatica = { ...grammaticaVuota(), speciali: [{ tipo: 'prefisso', pezzo: 'de', parole: ['di'] }] }
    const m = new Traduttore([{ it: 'amore', parola: 'amor' }], g)
    expect(testoDi(m.daItaliano('di amore'))).toBe('deamor')
    expect(testoDi(m.versoItaliano('deamor'), true)).toBe('di amore')
  })
  describe('parole speciali', () => {
    const voci: Voce[] = [
      { it: 'lui', parola: 'luy' },
      { it: 'lesto', parola: 'alest' },
      { it: 'casa', parola: 'domo' },
      { it: 'pane', parola: 'pan' },
      { it: 'cane', parola: 'cano' },
      { it: 'nero', parola: 'noro' },
      { it: 'correre', parola: 'kur' },
      { it: 'vedere', parola: 'vid' }
    ]
    const m = (speciali: Grammatica['speciali'], extra: Partial<Grammatica> = {}): Traduttore =>
      new Traduttore(voci, { ...grammaticaVuota(), speciali, ...extra })
    it('legame attaccato o col carattere scelto in mezzo', () => {
      expect(testoDi(m([{ tipo: 'legame', pezzo: 'ek', parole: ['era'], inMezzo: '-' }]).daItaliano('Lui era lesto'))).toBe('Luy-ek-alest')
      expect(testoDi(m([{ tipo: 'legame', pezzo: 'ek', parole: ['era'], inMezzo: '·' }]).daItaliano('Lui era lesto'))).toBe('Luy·ek·alest')
      expect(testoDi(m([{ tipo: 'legame', pezzo: 'ek', parole: ['era'] }]).daItaliano('Lui era lesto.'))).toBe('Luyekalest.')
    })
    it('suffisso alla parola prima', () => {
      expect(testoDi(m([{ tipo: 'suffisso', pezzo: 'ne', parole: ['non'] }]).daItaliano('vedere non'))).toBe('vidne')
    })
    it('«solo con»: prefisso solo vicino alle parole scelte', () => {
      const t = m([{ tipo: 'prefisso', pezzo: 'de', parole: ['di'], soloCon: ['casa'] }])
      expect(testoDi(t.daItaliano('di casa'))).toBe('dedomo')
      // con le altre parole «di» resta parola (qui manca nel dizionario)
      expect(testoDi(t.daItaliano('di pane'))).toBe('[di] pan')
    })
    it('prefissi e suffissi si attaccano alla parola scelta, prima o dopo', () => {
      // suffisso alla fine della parola dopo: insieme ad un ladro → ... lohursedad
      const s = m([{ tipo: 'suffisso', pezzo: 'sed', parole: ['ad'], lato: 'dopo' }])
      expect(testoDi(s.daItaliano('vedere ad casa'))).toBe('vid domosed')
      // prefisso all'inizio della parola prima
      const p = m([{ tipo: 'prefisso', pezzo: 'ka', parole: ['di'], lato: 'prima' }])
      expect(testoDi(p.daItaliano('Pane di casa'))).toBe('Kapan domo')
      // «solo con» guarda la parola a cui si attacca
      const c = m([{ tipo: 'suffisso', pezzo: 'ne', parole: ['non'], soloCon: ['casa'], lato: 'dopo' }])
      expect(testoDi(c.daItaliano('vedere non casa'))).toBe('vid domone')
      expect(testoDi(c.daItaliano('vedere non pane'))).toBe('vid [non] pan')
    })
    it('«solo con» accetta anche i gruppi di significato', () => {
      const conLex = new Traduttore(
        [
          { it: 'casa', parola: 'domo', lex: 'noun.artifact' },
          { it: 'lupo', parola: 'vulf', lex: 'noun.animal' },
          { it: 'pane', parola: 'pan', lex: 'noun.food' }
        ],
        { ...grammaticaVuota(), speciali: [{ tipo: 'prefisso', pezzo: 'de', parole: ['di'], soloCon: ['pane'], soloConGruppi: ['noun.animal'] }] }
      )
      expect(testoDi(conLex.daItaliano('di lupo'))).toBe('devulf')
      expect(testoDi(conLex.daItaliano('di pane'))).toBe('depan')
      expect(testoDi(conLex.daItaliano('di casa'))).toBe('[di] domo')
    })
    it('quando la regola vale, la parola speciale vince sul dizionario; altrimenti resta la parola del dizionario', () => {
      const t = new Traduttore(
        [
          { it: 'senza', parola: 'withan', lex: 'grammatica' },
          { it: 'testa', parola: 'roshet', lex: 'noun.body' },
          { it: 'spada', parola: 'gladh', lex: 'noun.artifact' }
        ],
        { ...grammaticaVuota(), speciali: [{ tipo: 'suffisso', pezzo: 'slaon', parole: ['senza'], lato: 'dopo', soloConGruppi: ['noun.body', 'noun.animal'] }] }
      )
      expect(testoDi(t.daItaliano('senza testa'))).toBe('roshetslaon')
      expect(testoDi(t.daItaliano('senza spada'))).toBe('withan gladh')
    })
    it('articolo: a sé, davanti o dietro, con cambi di lettere e accordo', () => {
      const cambi = [{ dove: 'fine' as const, da: 'o', a: 'en' }]
      expect(testoDi(m([{ tipo: 'articolo', pezzo: 'ka', parole: ['i'], posizione: 'separato', cambi, portata: 2 }]).daItaliano('i cani neri corrono'))).toBe(
        'ka canen noren kur'
      )
      expect(testoDi(m([{ tipo: 'articolo', pezzo: 'ka', parole: ['il'], posizione: 'prima', cambi: [], portata: 1 }]).daItaliano('il cane'))).toBe('kacano')
      expect(testoDi(m([{ tipo: 'articolo', pezzo: 'ka', parole: ['il'], posizione: 'dopo', cambi: [{ dove: 'inizio', da: 'c', a: 'g' }], portata: 1 }]).daItaliano('Il cane'))).toBe(
        'Ganoka'
      )
      // la punteggiatura ferma l'accordo
      expect(testoDi(m([{ tipo: 'articolo', pezzo: '', parole: ['i'], posizione: 'separato', cambi, portata: 3 }]).daItaliano('i cani, neri'))).toBe('canen, noro')
    })
    it('gli articoli fra le parole speciali non spariscono con «togli articoli»', () => {
      const t = m([{ tipo: 'articolo', pezzo: 'ka', parole: ['il'], posizione: 'separato', cambi: [], portata: 1 }], { togliArticoli: true })
      expect(testoDi(t.daItaliano('il cane e la casa'))).toBe('ka cano [e] domo')
    })
  })
  it('forme coniugate e plurali', () => {
    const m = new Traduttore(
      [
        { it: 'mangiare', parola: 'syo' },
        { it: 'stella', parola: 'tehtar' }
      ],
      grammaticaVuota()
    )
    expect(testoDi(m.daItaliano('mangerò stelle'))).toBe('syo tehtar')
  })
})

describe('italiano', () => {
  it('numeri in lettere', () => {
    expect(numeroItaliano('centotto')).toBe(108)
    expect(numeroItaliano('duemilaventisei')).toBe(2026)
    expect(numeroItaliano('tre')).toBeNull()
  })
  it('lemmi', () => {
    const noti = new Set(['dovere', 'stella', 'sconfiggere'])
    expect(lemmi('devo', (l) => noti.has(l))).toEqual([['dovere', 'v']])
    expect(lemmi('stelle', (l) => noti.has(l))[0][0]).toBe('stella')
    expect(lemmi('sconfisse', (l) => noti.has(l))[0][0]).toBe('sconfiggere')
  })
  it('forme dei verbi', () => {
    expect(formeVerbo('finire')).toContain('finisco')
    expect(formeVerbo('cercare')).toContain('cerchiamo')
  })
})
