import { describe, expect, it } from 'vitest'
import { GIUNTO, ritocca, ritoccaParola, type Ritocco } from './ritocchi'
import { Traduttore, testoDi } from './traduttore'
import { allineaDizionario, grammaticaVuota, leggiLingua, nuovaLingua, scriviLingua, type Grammatica, type Voce } from './lingua'

const REGOLE: Ritocco[] = [
  { da: 'ss', a: 's', dove: 'unione', quando: 'sempre' },
  { da: 'ss', a: 'sy', dove: 'fine', quando: 'sola' },
  { da: "t't", a: "t'e", dove: 'unione', quando: 'sempre' }
]

describe('ritocchi sulla parola finale', () => {
  it('ss nel punto di unione diventa s, ss in fondo a una parola sola diventa sy', () => {
    expect(ritocca(`hethauds${GIUNTO}slaon`, REGOLE)).toBe('hethaudslaon')
    expect(ritocca('hethauss', REGOLE)).toBe('hethausy')
    // la ss lontana dal punto di unione resta
    expect(ritocca(`kassa${GIUNTO}mor`, REGOLE)).toBe('kassamor')
    // in una parola unita la regola «solo parole sole» non vale
    expect(ritocca(`ka${GIUNTO}moss`, REGOLE)).toBe('kamoss')
  })

  it("t't nel punto di unione diventa t'e", () => {
    expect(ritocca(`t'${GIUNTO}tal`, REGOLE)).toBe("t'eal")
    expect(ritocca(`at't${GIUNTO}`, REGOLE)).toBe("at't")
  })

  it('maiuscola, più parole, inizio e ovunque, ordine delle regole', () => {
    expect(ritocca(`Hethauds${GIUNTO}slaon e kass`, REGOLE)).toBe('Hethaudslaon e kasy')
    expect(ritoccaParola('kraka', [{ da: 'k', a: 'c', dove: 'inizio', quando: 'sempre' }])).toBe('craka')
    expect(ritoccaParola('Kraka', [{ da: 'k', a: 'c', dove: 'ovunque', quando: 'sempre' }])).toBe('Craca')
    // la seconda regola lavora sul risultato della prima
    expect(
      ritoccaParola('aa', [
        { da: 'a', a: 'b', dove: 'ovunque', quando: 'sempre' },
        { da: 'bb', a: 'c', dove: 'ovunque', quando: 'sempre' }
      ])
    ).toBe('c')
  })

  it('nel traduttore: suffisso attaccato (senza testa → hethaudslaon) e parola da sola', () => {
    const voci: Voce[] = [
      { it: 'testa', parola: 'hethauds' },
      { it: 'mano', parola: 'mass' }
    ]
    const g: Grammatica = {
      ...grammaticaVuota(),
      speciali: [{ tipo: 'suffisso', pezzo: 'slaon', parole: ['senza'], lato: 'dopo' }]
    }
    const senza = new Traduttore(voci, g)
    expect(testoDi(senza.daItaliano('senza testa'))).toBe('hethaudsslaon')
    // come nell app: il dizionario è già allineato alle regole
    const con = allineaDizionario({ ...nuovaLingua('manuale'), grammatica: { ...g, ritocchi: REGOLE }, voci }, [])
    expect(con.voci[1]).toEqual({ it: 'mano', parola: 'masy', grezza: 'mass' })
    const t = new Traduttore(con.voci, con.grammatica)
    expect(testoDi(t.daItaliano('senza testa'))).toBe('hethaudslaon')
    expect(testoDi(t.daItaliano('Mano'))).toBe('Masy')
    // nessun segno di unione rimasto nel testo
    expect(t.daItaliano('senza testa').pezzi.every((p) => !p.testo.includes(GIUNTO))).toBe(true)
    // all'indietro la parola cambiata si riconosce ancora
    expect(testoDi(t.versoItaliano('masy'), true)).toBe('mano')
  })

  it('le regole si salvano e si rileggono', () => {
    const l = nuovaLingua('manuale')
    l.grammatica.ritocchi = REGOLE
    expect(leggiLingua(scriviLingua(l))?.grammatica.ritocchi).toEqual(REGOLE)
  })
})

describe('dizionario allineato alle regole', () => {
  const lingua = (voci: Voce[], ritocchi: Ritocco[] = []): ReturnType<typeof nuovaLingua> => ({
    ...nuovaLingua('manuale'),
    grammatica: { ...grammaticaVuota(), ritocchi },
    voci
  })
  const SY: Ritocco[] = [{ da: 'ss', a: 'sy', dove: 'fine', quando: 'sola' }]

  it('la regola cambia le parole e tiene quella di prima; togliendola tornano', () => {
    const l0 = lingua([{ it: 'mano', parola: 'mass' }, { it: 'casa', parola: 'dom' }])
    const l1 = allineaDizionario({ ...l0, grammatica: { ...l0.grammatica, ritocchi: SY } }, [])
    expect(l1.voci).toEqual([{ it: 'mano', parola: 'masy', grezza: 'mass' }, { it: 'casa', parola: 'dom' }])
    // la regola cambia mentre la si scrive: si riparte sempre dalla parola di prima
    const l2 = allineaDizionario({ ...l1, grammatica: { ...l1.grammatica, ritocchi: [{ ...SY[0], a: 'sk' }] } }, SY)
    expect(l2.voci[0]).toEqual({ it: 'mano', parola: 'mask', grezza: 'mass' })
    const l3 = allineaDizionario({ ...l2, grammatica: { ...l2.grammatica, ritocchi: [] } }, l2.grammatica.ritocchi)
    expect(l3.voci[0]).toEqual({ it: 'mano', parola: 'mass' })
  })

  it('le regole solo per le unioni non toccano il dizionario; una parola cambiata a mano riparte da lì', () => {
    const unione: Ritocco[] = [{ da: 'ss', a: 's', dove: 'unione', quando: 'sempre' }]
    const l = lingua([{ it: 'mano', parola: 'mass' }], unione)
    expect(allineaDizionario(l, unione)).toBe(l)
    const l1 = allineaDizionario(lingua([{ it: 'mano', parola: 'mass' }], SY), [])
    // un'alternativa scelta (cambia solo la parola): la nuova parola segue le regole
    const l2 = allineaDizionario({ ...l1, voci: [{ ...l1.voci[0], parola: 'koss' }] }, SY)
    expect(l2.voci[0]).toEqual({ it: 'mano', parola: 'kosy', grezza: 'koss' })
  })

  it('il traduttore parte dalla parola di prima: niente regole applicate due volte', () => {
    const doppia: Ritocco[] = [{ da: 'a', a: 'aa', dove: 'ovunque', quando: 'sempre' }]
    const l = allineaDizionario(lingua([{ it: 'casa', parola: 'dam' }], doppia), [])
    expect(l.voci[0].parola).toBe('daam')
    const t = new Traduttore(l.voci, l.grammatica)
    expect(testoDi(t.daItaliano('casa'))).toBe('daam')
    expect(testoDi(t.versoItaliano('daam'), true)).toBe('casa')
    expect(testoDi(t.versoItaliano('dam'), true)).toBe('casa')
  })
})
