import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { creaMotore } from './fusione'
import { leggiLingua, scriviLingua, type Lingua } from './lingua'
import { risolviSorgenti } from './sorgenti'
import { generaVoce, type Vocabolario } from './generatore'
import { CAMBI_SUONO, proponiLingua } from './proposta'
import { Traduttore, testoDi } from './traduttore'

const voc = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'renderer', 'src', 'lingue', 'vocabolario.json'), 'utf8')
) as Vocabolario

const codiciVeri = (l: Lingua): Set<string> =>
  new Set((l.fusione?.gruppiCampi ?? []).flatMap((g) => [...g.radice, ...g.mescola, ...(g.mezzo ?? [])]))
const parola = (l: Lingua, it: string, cerca: (id: string) => Lingua | null = () => null): string => {
  const m = creaMotore(l.fusione!, risolviSorgenti(l.sorgenti!, cerca))
  return generaVoce(voc, m, it, new Set())?.voce.parola ?? ''
}

describe('proposta per una lingua nuova', () => {
  it('stesso seme, stessa proposta; seme diverso, proposta diversa', () => {
    const a = proponiLingua({ seme: 7, altre: [] })
    expect(proponiLingua({ seme: 7, altre: [] })).toEqual(a)
    const altre = [1, 2, 3, 4, 5].map((n) => JSON.stringify(proponiLingua({ seme: n, altre: [] }).lingua))
    expect(new Set(altre).size).toBe(5)
  })

  it('si salva e si rilegge uguale, e genera parole', () => {
    const p = proponiLingua({ seme: 3, altre: [] })
    expect(leggiLingua(scriviLingua(p.lingua))).toEqual(p.lingua)
    for (const w of ['acqua', 'fuoco', 'madre', 'spada', 'luna']) expect(parola(p.lingua, w)).toMatch(/^\S{2,}$/)
    expect(p.spiegazione.map((r) => r.voce)).toEqual(['Lingue di partenza', 'Suoni', 'Come nascono le parole', 'Grammatica'])
  })

  it('evita le lingue di partenza già usate nel Mondo', () => {
    const prima = proponiLingua({ seme: 1, altre: [] })
    const seconda = proponiLingua({ seme: 2, altre: [{ nome: 'Prima', lingua: prima.lingua }] })
    const comuni = [...codiciVeri(seconda.lingua)].filter((c) => codiciVeri(prima.lingua).has(c))
    // otto lingue in tutto: al più quelle che non bastano
    expect(comuni.length).toBeLessThanOrEqual(Math.max(0, codiciVeri(prima.lingua).size + codiciVeri(seconda.lingua).size - 8))
    expect(seconda.lingua.fusione!.vocali + seconda.lingua.fusione!.lunghezza.ideale).not.toBe(
      prima.lingua.fusione!.vocali + prima.lingua.fusione!.lunghezza.ideale
    )
    expect(seconda.spiegazione.at(-1)).toMatchObject({ voce: 'Rispetto alle altre' })
  })

  it('le lingue di partenza scelte a mano', () => {
    const p = proponiLingua({ seme: 4, altre: [], partenza: ['ru', 'eg'] })
    expect([...codiciVeri(p.lingua)].sort()).toEqual(['eg', 'ru'])
    expect(p.lingua.sorgenti!.some((x) => x.codice === 'ru')).toBe(true)
    expect(p.spiegazione[0].testo).toMatch(/scelte da te/)
  })

  it('la grammatica proposta traduce', () => {
    for (let seme = 1; seme < 8; seme++) {
      const p = proponiLingua({ seme, altre: [] })
      const m = creaMotore(p.lingua.fusione!, p.lingua.sorgenti!)
      const voci = ['casa', 'guerriero', 'cantare', 'il', 'di'].flatMap((w) => generaVoce(voc, m, w, new Set())?.voce ?? [])
      const t = new Traduttore(voci, p.lingua.grammatica, m).daItaliano('il guerriero canta')
      expect(testoDi(t)).not.toContain('[')
    }
  })
})

describe('lingua figlia', () => {
  const madre = proponiLingua({ seme: 11, altre: [] }).lingua
  const m0 = creaMotore(madre.fusione!, madre.sorgenti!)
  madre.voci = ['acqua', 'fuoco', 'casa', 'notte', 're', 'cuore', 'mano', 'luna', 'spada', 'pietra', 'stella', 'terra'].flatMap(
    (w) => generaVoce(voc, m0, w, new Set())?.voce ?? []
  )
  const cerca = (id: string): Lingua | null => (id === 'madre' ? madre : null)

  it('prende le parole dalla madre con i cambi di suono', () => {
    const f = proponiLingua({ seme: 5, altre: [], madre: { id: 'madre', nome: 'Antico', lingua: madre } })
    const so = f.lingua.sorgenti!.find((x) => x.lingua === 'madre')!
    expect(so).toBeTruthy()
    expect(f.lingua.fusione!.derivata).toEqual({ codice: so.codice, modo: 'suono' })
    expect(so.passi.length).toBeGreaterThan(2)
    // ogni parola della figlia viene dalla parola della madre, e almeno qualcuna è cambiata
    let cambiate = 0
    for (const v of madre.voci) {
      const w = parola(f.lingua, v.it, cerca)
      expect(w).toBeTruthy()
      if (w !== v.parola) cambiate++
    }
    expect(cambiate).toBeGreaterThan(0)
    const m = creaMotore(f.lingua.fusione!, risolviSorgenti(f.lingua.sorgenti!, cerca))
    expect(generaVoce(voc, m, 'acqua', new Set())?.voce.origine).toMatch(/^da ant\. .* con i cambi di suono/)
    expect(f.spiegazione.map((r) => r.voce)).toEqual(['Deriva da', 'Cambi di suono', 'Grammatica', 'Parole che mancano'])
  })

  it('una parola che la madre non ha nasce dalle lingue vere', () => {
    const f = proponiLingua({ seme: 5, altre: [], madre: { id: 'madre', nome: 'Antico', lingua: madre } })
    expect(parola(f.lingua, 'cavallo', cerca)).toMatch(/^\S{2,}$/)
  })

  it('fusa: inizio dalla madre, fine da un’altra lingua', () => {
    const f = proponiLingua({ seme: 5, altre: [], madre: { id: 'madre', nome: 'Antico', lingua: madre }, modoFiglia: 'fusa' })
    const codice = f.lingua.fusione!.derivata!.codice
    expect(f.lingua.fusione!.gruppiCampi.every((g) => g.radice[0] === codice)).toBe(true)
    const m = creaMotore(f.lingua.fusione!, risolviSorgenti(f.lingua.sorgenti!, cerca))
    expect(generaVoce(voc, m, 'acqua', new Set())?.voce.origine).toMatch(/^radice ant\. /)
  })

  it('la grammatica è quella della madre con i cambi di suono', () => {
    const f = proponiLingua({ seme: 5, altre: [], madre: { id: 'madre', nome: 'Antico', lingua: madre } })
    expect(f.lingua.grammatica.speciali.length).toBe(madre.grammatica.speciali.length)
    expect(f.lingua.grammatica.coniugazioni?.length ?? 0).toBe(madre.grammatica.coniugazioni?.length ?? 0)
    expect(JSON.stringify(f.lingua.grammatica)).not.toBe(JSON.stringify(madre.grammatica))
  })

  it('le sorelle hanno cambi di suono diversi', () => {
    const a = proponiLingua({ seme: 5, altre: [], madre: { id: 'madre', nome: 'Antico', lingua: madre } })
    const b = proponiLingua({
      seme: 5,
      altre: [{ nome: 'Sorella', lingua: a.lingua }],
      madre: { id: 'madre', nome: 'Antico', lingua: madre }
    })
    expect(b.spiegazione[1].testo).not.toBe(a.spiegazione[1].testo)
  })

  it('i cambi di suono sono regole valide', () => {
    for (const c of CAMBI_SUONO) for (const p of c.passi) if (p.tipo === 'sostituisci') expect(() => new RegExp(p.da, 'g')).not.toThrow()
  })
})

describe('cambi di suono della figlia', () => {
  it('cambiano la maggior parte delle parole della madre', () => {
    const madre = proponiLingua({ seme: 11, altre: [] }).lingua
    const m0 = creaMotore(madre.fusione!, madre.sorgenti!)
    const usate = new Set<string>()
    madre.voci = ['acqua', 'fuoco', 'terra', 'luna', 'sole', 'madre', 're', 'spada', 'notte', 'cuore', 'stella', 'guerriero'].flatMap(
      (w) => {
        const v = generaVoce(voc, m0, w, usate)?.voce
        if (v) usate.add(v.parola)
        return v ?? []
      }
    )
    const cerca = (id: string): Lingua | null => (id === 'madre' ? madre : null)
    for (let seme = 1; seme <= 6; seme++) {
      const f = proponiLingua({ seme, altre: [], madre: { id: 'madre', nome: 'Antico', lingua: madre } })
      const diverse = madre.voci.filter((v) => parola(f.lingua, v.it.split('|')[0], cerca) !== v.parola).length
      expect(diverse / madre.voci.length).toBeGreaterThanOrEqual(0.7)
    }
  })
})
