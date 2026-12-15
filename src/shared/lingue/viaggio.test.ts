import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { creaMotore, fusionePredefinita, NASCITA_BASE, type Fusione } from './fusione'
import { SORGENTI } from './sorgenti'
import { vocabolarioDiBase, type Vocabolario } from './generatore'
import { allineaDizionario, grammaticaVuota, leggiLingua, nuovaLingua, scriviLingua, type Grammatica, type Voce } from './lingua'
import { parolaDopo, sceltaDaViaggio, viaggioVoce, type Tappa } from './viaggio'
import { Traduttore } from './traduttore'
import type { Ritocco } from './ritocchi'

const voc = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'src', 'lingue', 'vocabolario.json'), 'utf8')
) as Vocabolario

/** Il filo del viaggio: ogni tappa parte dalla parola dove era arrivata la precedente. */
function controllaFilo(T: Tappa[]): void {
  let ultima: string | null = null
  for (const t of T) {
    const prima = 'prima' in t && typeof t.prima === 'string' ? t.prima : null
    if (prima !== null && ultima !== null) expect(prima, JSON.stringify(t)).toBe(ultima)
    const d = parolaDopo(t)
    if (d !== null && t.tipo !== 'riscrittura' && t.tipo !== 'pezzo') ultima = d
  }
}

const IMPOSTAZIONI: [string, Partial<Fusione>][] = [
  ['predefinite', {}],
  ['sillabe scelte, inversione e taglio in fondo', { nascita: { ...NASCITA_BASE, sillabeRadice: 2, sillabeMescola: 1, inversione: 'anche' }, taglio: 'fine' }],
  ['pezzi per lingua, mischiati', { pezzi: { he: { da: 1, a: 3, mischia: true }, fi: { da: 2, a: 4 }, fr: { da: 1, a: 2, mischia: true } } }],
  ['finale morbido e separatore', { finaleMorbido: true, separatore: "'" }],
  ['lingua figlia del francese', { derivata: { codice: 'fr', modo: 'misto' } }]
]

describe('viaggio della nascita', () => {
  for (const [nome, extra] of IMPOSTAZIONI)
    it(`arriva sempre alla parola del motore: ${nome}`, () => {
      const motore = creaMotore({ ...fusionePredefinita(), ...extra }, SORGENTI)
      const voci = vocabolarioDiBase(voc, motore, []).slice(0, 400)
      expect(voci.length).toBe(400)
      let ricostruite = 0
      for (const v of voci) {
        const T = viaggioVoce(v, motore, [])
        expect(T[T.length - 1]).toEqual({ tipo: 'dizionario', parola: v.parola })
        if (T[0].tipo === 'origine') continue
        ricostruite++
        expect(T[0].tipo).toBe('partenza')
        // l'ultima parola prima del dizionario è proprio quella nata
        const parole = T.slice(0, -1).map(parolaDopo).filter((x): x is string => x !== null)
        expect(parole[parole.length - 1], `${v.it}: ${JSON.stringify(T)}`).toBe(v.parola)
        controllaFilo(T)
        // i pezzi stanno davvero nella parola riscritta, nella posizione detta
        for (const t of T)
          if (t.tipo === 'pezzo') {
            expect(t.da, JSON.stringify(t)).toBeGreaterThan(0)
            expect(t.parola).toContain(t.pezzo)
          }
      }
      // tutte si ricostruiscono (le parole allungate col suffisso comprese)
      expect(ricostruite).toBe(voci.length)
    })

  it('le tappe raccontano cosa succede', () => {
    const motore = creaMotore(fusionePredefinita(), SORGENTI)
    const [v] = vocabolarioDiBase(voc, motore, []).filter((x) => x.it === 'casa')
    const T = viaggioVoce(v, motore, [])
    const tipi = T.map((t) => t.tipo)
    expect(tipi[0]).toBe('partenza')
    expect(tipi).toContain('riscrittura')
    expect(tipi.filter((t) => t === 'pezzo').length).toBeGreaterThanOrEqual(2)
    expect(tipi).toContain('unione')
    const part = T[0] as Extract<Tappa, { tipo: 'partenza' }>
    expect(part.lingue.map((l) => l.ruolo)).toContain('inizio')
    expect(part.lingue.map((l) => l.ruolo)).toContain('fine')
  })

  it('parola scritta a mano o nata con altre impostazioni: resta l’origine; poi le regole sulla parola finale', () => {
    const motore = creaMotore(fusionePredefinita(), SORGENTI)
    const regole: Ritocco[] = [{ da: 'ss', a: 'sy', dove: 'fine', quando: 'sola' }]
    const l = allineaDizionario({ ...nuovaLingua('manuale'), grammatica: { ...grammaticaVuota(), ritocchi: regole }, voci: [{ it: 'mano', parola: 'mass' }] }, [])
    expect(viaggioVoce(l.voci[0], null, regole)).toEqual([
      { tipo: 'origine', testo: '', perche: 'aMano' },
      { tipo: 'parolaFinale', prima: 'mass', dopo: 'masy', regole: [{ indice: 0, prima: 'mass', dopo: 'masy' }] },
      { tipo: 'dizionario', parola: 'masy' }
    ])
    const cambiata: Voce = { it: 'casa', parola: 'zzzz', fonti: { it: 'casa', en: 'house', fr: 'maison' }, origine: 'vecchia' }
    expect(viaggioVoce(cambiata, motore, [])[0]).toEqual({ tipo: 'origine', testo: 'vecchia', perche: 'cambiata' })
  })
})

describe('viaggio della traduzione', () => {
  const voci: Voce[] = [
    { it: 'testa', parola: 'hethauds' },
    { it: 'casa', parola: 'dom' },
    { it: 'andare', parola: 'vad' },
    { it: 'grande', parola: 'mag' },
    { it: 'amore', parola: 'amor' }
  ]
  const g: Grammatica = {
    ...grammaticaVuota(),
    elisione: true,
    speciali: [
      { tipo: 'suffisso', pezzo: 'slaon', parole: ['senza'], lato: 'dopo' },
      { tipo: 'prefisso', pezzo: 'de', parole: ['di'] },
      { tipo: 'legame', pezzo: 'ek', parole: ['è'], inMezzo: '-' },
      { tipo: 'articolo', pezzo: 'el', parole: ['la'], posizione: 'dopo', cambi: [{ dove: 'fine', da: 'm', a: 'mu' }] }
    ],
    coniugazioni: [{ tempo: 'presente', persone: [{ inizio: '', fine: 'o' }, { inizio: '', fine: 'i' }, { inizio: '', fine: 'a' }, { inizio: '', fine: 'amo' }, { inizio: '', fine: 'ate' }, { inizio: '', fine: 'ano' }] }],
    ritocchi: [{ da: 'ss', a: 's', dove: 'unione', quando: 'sempre' }]
  }
  const t = new Traduttore(voci, g)
  const viaggi = (testo: string): Tappa[][] => t.daItaliano(testo).pezzi.map((p) => p.viaggio ?? [])

  it('suffisso attaccato e regola sull’unione', () => {
    const [v] = viaggi('senza testa')
    expect(v.map((x) => x.tipo)).toEqual(['italiano', 'voce', 'attacco', 'parolaFinale'])
    expect(v[2]).toMatchObject({ speciale: 'suffisso', italiano: 'senza', prima: 'hethauds', dopo: 'hethaudsslaon' })
    expect(v[3]).toMatchObject({ prima: 'hethaudsslaon', dopo: 'hethaudslaon' })
    controllaFilo(v)
  })

  it('prefisso con elisione, articolo che cambia le lettere, legame con il viaggio dell’altra parola', () => {
    const [di] = viaggi('di amore')
    expect(di[2]).toMatchObject({ tipo: 'attacco', speciale: 'prefisso', elisione: true, prima: 'amor', dopo: "d'amor" })
    const [art] = viaggi('la casa')
    expect(art[2]).toMatchObject({ tipo: 'articolo', prima: 'dom', dopo: 'domuel' })
    const [leg] = viaggi('casa è grande')
    const l = leg.find((x) => x.tipo === 'attacco')!
    expect(l).toMatchObject({ speciale: 'legame', italiano: 'è', prima: 'dom', dopo: 'dom-ek-mag' })
    expect((l as Extract<Tappa, { tipo: 'attacco' }>).altra?.[0]).toMatchObject({ tipo: 'italiano', testo: 'grande' })
  })

  it('come è riconosciuta la parola: forma coniugata con le desinenze, nome proprio, mancante', () => {
    const [vado, lorna, boh] = viaggi('vado Lorna boh')
    expect(vado[0]).toMatchObject({ tipo: 'italiano', forma: 'forma' })
    expect(vado.find((x) => x.tipo === 'coniugazione')).toMatchObject({ prima: 'vad', dopo: 'vado', fine: 'o' })
    expect(lorna).toEqual([{ tipo: 'italiano', testo: 'Lorna', forma: 'nome', spiega: 'nome proprio: resta com’è' }])
    expect(boh[0]).toMatchObject({ forma: 'mancante' })
  })
})

describe('parola fatta a mano dal suo viaggio', () => {
  it('le scelte lette dal viaggio rifanno la stessa parola', () => {
    for (const [nome, extra] of IMPOSTAZIONI.filter(([n]) => !n.includes('mischiati'))) {
      const motore = creaMotore({ ...fusionePredefinita(), ...extra }, SORGENTI)
      const voci = vocabolarioDiBase(voc, motore, []).slice(0, 300)
      let provate = 0
      for (const v of voci) {
        const T = viaggioVoce(v, motore, [])
        if (T[0].tipo === 'origine' || T.some((t) => t.tipo === 'allungata')) continue
        const s = sceltaDaViaggio(T, motore.lettere)!
        const r = motore.componi(v.fonti!, s)
        expect(r?.parola, `${nome} · ${v.it}: ${JSON.stringify(s)}`).toBe(v.parola)
        provate++
      }
      expect(provate).toBeGreaterThan(250)
    }
  })

  it('lettere scelte, unione semplice, taglio: il viaggio segue la scelta salvata', () => {
    const motore = creaMotore(fusionePredefinita(), SORGENTI)
    const fonti = { it: 'casa', fi: 'talo', fr: 'maison' }
    const r = motore.componi(fonti, { pezzi: [{ codice: 'fi', da: 1, a: 2 }, { codice: 'fr', da: 4, a: 6 }], unione: 'semplice' })!
    expect(r.parola).toBe('ta' + motore.pezzoDa(motore.trascrivi('fr', 'maison'), { da: 4, a: 6 }))
    expect(r.origine).toContain('(fatta a mano)')
    expect(r.tappe.find((t) => t.tipo === 'unione')).toMatchObject({ cambi: ['attaccati così come sono'] })
    const tagliata = motore.componi(fonti, { pezzi: [{ codice: 'fi', da: 1, a: 4 }], taglio: { da: 3, a: 3 } })!
    expect(tagliata.parola).toBe('tao')
    expect(tagliata.tappe.at(-1)).toMatchObject({ tipo: 'taglio', prima: 'talo', dopo: 'tao', come: 'mano' })
    // la voce con la scelta: il viaggio è quello della scelta
    const v: Voce = { it: 'casa', parola: 'tao', fonti, scelta: { pezzi: [{ codice: 'fi', da: 1, a: 4 }], taglio: { da: 3, a: 3 } } }
    const T = viaggioVoce(v, motore, [])
    expect(T.map((t) => t.tipo)).toEqual(['partenza', 'riscrittura', 'pezzo', 'taglio', 'dizionario'])
    // salvata e riletta
    const l = leggiLingua(scriviLingua({ ...nuovaLingua('automatica'), voci: [v] }))!
    expect(l.voci[0].scelta).toEqual(v.scelta)
    // se la parola non è più quella della scelta, resta l'origine
    expect(viaggioVoce({ ...v, parola: 'altro' }, motore, [])[0]).toMatchObject({ tipo: 'origine', perche: 'cambiata' })
  })
})
