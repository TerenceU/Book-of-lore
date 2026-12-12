import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { creaMotore, fusionePredefinita, type Fonti } from './fusione'
import { SORGENTI } from './sorgenti'
import { trascrivi, erroreNeiPassi } from './trascrivi'

// Risultati del motore originale del Traduttore Metowir (1.135 parole costruite una dopo l'altra).
interface Caso {
  fonti: Record<string, string | [string, string, string]>
  lex: string
  en: string
  corto: boolean
  mg: string | null
  origine: string | null
  alt: { mg: string; origine: string }[]
}
const atteso = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'fusione-attesa.json'), 'utf8')) as {
  iniziali: string[]
  casi: Caso[]
  trascr: Record<string, Record<string, string>>
}

// il metowir originale scartava le parole troppo lunghe e usava le lingue solo nei loro ruoli: per confrontarlo si fa uguale
const motore = creaMotore({ ...fusionePredefinita(), taglio: 'scarta', ruoliRigidi: true }, SORGENTI)
const fontiDa = (f: Caso['fonti']): Fonti =>
  Object.fromEntries(Object.entries(f).map(([k, v]) => [k, Array.isArray(v) ? { parola: v[0], glossa: v[2] } : v]))

describe('trascrizioni', () => {
  for (const [codice, parole] of Object.entries(atteso.trascr)) {
    it(`come l'originale: ${codice}`, () => {
      const passi = SORGENTI.find((s) => s.codice === codice)!.passi
      const diverse = Object.entries(parole).filter(([p, t]) => trascrivi(p, passi) !== t)
      expect(diverse.map(([p, t]) => `${p}: ${trascrivi(p, passi)} invece di ${t}`)).toEqual([])
    })
  }
  it('esempi', () => {
    const t = (c: string, w: string): string => motore.trascrivi(c, w)
    expect(t('eg', 'sḏm')).toBe('sedjem')
    expect(t('is', 'eldur')).toBe('eld')
    expect(t('fr', 'oiseau')).toBe('waso')
    expect(t('it', 'scienza')).toBe('shenza')
    expect(t('en', 'phone')).toBe('fon')
  })
  it('un modello sbagliato si segnala e non blocca', () => {
    expect(erroreNeiPassi([{ tipo: 'sostituisci', da: '(', a: '' }])).toMatch(/Passo 1/)
    expect(trascrivi('casa', [{ tipo: 'sostituisci', da: '(', a: '' }])).toBe('casa')
  })
})

describe('fusione', () => {
  it("costruisce lo stesso dizionario dell'originale", () => {
    const usate = new Set(atteso.iniziali)
    const diverse: string[] = []
    for (const c of atteso.casi) {
      const r = motore.genera(fontiDa(c.fonti), c.lex, usate, c.en, c.corto)
      const got = r ? [r.parola, r.origine, ...r.alt.flatMap((a) => [a.parola, a.origine])] : []
      const exp = c.mg ? [c.mg, c.origine, ...c.alt.flatMap((a) => [a.mg, a.origine])] : []
      if (JSON.stringify(got) !== JSON.stringify(exp)) diverse.push(`${c.en}: ${got.join(',')} ≠ ${exp.join(',')}`)
      if (r) usate.add(r.parola)
    }
    expect(diverse.slice(0, 10)).toEqual([])
    expect(atteso.casi.length).toBeGreaterThan(1000)
  })
  it('esempi delle regole', () => {
    expect(motore.fondi('kun', 'ren')).toBe('kunren')
    expect(motore.fondi('vesi', 'o')).toBe("vesi'o")
    expect(motore.inizio('kuningas')).toBe('kun')
  })
  it('senza separatore le vocali si toccano', () => {
    const m = creaMotore({ ...fusionePredefinita(), separatore: '' }, SORGENTI)
    expect(m.fondi('vesi', 'o')).toBe('vesio')
  })
  it('italiano e inglese si possono fondere', () => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['it'], mescola: ['en'] }]
    const m = creaMotore(f, SORGENTI)
    const r = m.genera({ it: 'montagna', en: 'mountain' }, 'noun.object', new Set())
    expect(r?.parola).toBeTruthy()
    expect(r?.origine).toMatch(/^radice it\. montagna .* \+ ingl\. mountain/)
  })
  it('parole tutte prese: aggiunge un suffisso', () => {
    const fonti = { fi: 'tuli', eg: 'sḏ.t' }
    const tutte = new Set(motore.candidati(fonti, 'noun.object').map((c) => c.w))
    const r = motore.genera(fonti, 'noun.object', tutte)
    expect(r?.parola).toBe(motore.candidati(fonti, 'noun.object')[0].w + 'a')
  })
})

describe('lingua aggiunta a mano', () => {
  it('prende le parole dal suo elenco col significato italiano', () => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['la'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    const latino = { codice: 'la', nome: 'Latino', abbr: 'lat.', passi: [{ tipo: 'minuscole' as const }], parole: { casa: 'domus' } }
    const m = creaMotore(f, [...SORGENTI, latino])
    const r = m.genera({ it: 'casa', fr: 'maison' }, 'noun.artifact', new Set())
    expect(r?.origine).toMatch(/lat\. domus/)
    expect(m.genera({ it: 'cane', fr: 'chien' }, 'noun.animal', new Set())?.origine ?? '').not.toMatch(/lat\./)
  })
})
