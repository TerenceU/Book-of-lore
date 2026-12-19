// Il passo 1 come dati: ruoli, percentuali, lingue tolte, gruppi di parole e la loro ricerca.
import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { nuovaLingua } from '@shared/lingue/lingua'
import type { GruppoCampi } from '@shared/lingue/fusione'
import type { Vocabolario } from '@shared/lingue/generatore'
import { cambiaPeso, cambiaRuolo, cercaGruppi, codiceNuovo, creaGruppo, gruppoDelCampo, indiceBase, parti, pesoDi, togliGruppo, togliLingua } from './origine'

const g0: GruppoCampi = { nome: 'Tutto', campi: [], radice: ['he'], mescola: ['fr'] }

describe('passo 1: lingue, ruoli e gruppi', () => {
  it('parti uguali che fanno 100', () => {
    expect(parti(1)).toEqual([100])
    expect(parti(3)).toEqual([34, 33, 33])
    expect(parti(4)).toEqual([25, 25, 25, 25])
  })

  it('un ruolo con più lingue ha le percentuali; con una sola no', () => {
    const a = cambiaRuolo(g0, 'fi', 'radice', true)
    expect(a.radice).toEqual(['he', 'fi'])
    expect(a.pesi).toEqual({ radice: { he: 50, fi: 50 } })
    expect(pesoDi(a, 'radice', 'fi')).toBe(50)
    expect(pesoDi(a, 'mescola', 'fr')).toBeNull()
    const b = cambiaRuolo(a, 'he', 'radice', false)
    expect(b.radice).toEqual(['fi'])
    expect(b.pesi).toBeUndefined()
    // la metà: senza lingue non resta nemmeno l'elenco vuoto
    const m = cambiaRuolo(cambiaRuolo(g0, 'is', 'mezzo', true), 'is', 'mezzo', false)
    expect(m).toEqual(g0)
  })

  it('senza percentuali vale l’ordine; cambiandone una, le altre si dividono il resto', () => {
    const vecchio: GruppoCampi = { ...g0, radice: ['he', 'fi', 'is'] }
    expect(pesoDi(vecchio, 'radice', 'fi')).toBe('')
    const n = cambiaPeso(vecchio, 'radice', 'fi', 60)
    expect(n.pesi?.radice).toEqual({ he: 20, is: 20, fi: 60 })
  })

  it('togliere una lingua la toglie anche da tutti i ruoli e dalle lettere scelte', () => {
    const l = nuovaLingua('automatica')
    l.fusione!.pezzi = { he: { da: 1, a: 2 }, fr: { da: 1, a: 3 } }
    const n = togliLingua(l, 'he')
    expect(n.sorgenti!.some((s) => s.codice === 'he')).toBe(false)
    expect(n.fusione!.gruppiCampi.every((g) => !g.radice.includes('he') && !g.mescola.includes('he'))).toBe(true)
    expect(n.fusione!.pezzi).toEqual({ fr: { da: 1, a: 3 } })
  })

  it('un gruppo nuovo prende i tipi di parole dagli altri e parte con le lingue di tutte le parole', () => {
    const f = nuovaLingua('automatica').fusione!
    const base = f.gruppiCampi[indiceBase(f)]
    expect(base.nome).toBe(f.gruppoPredefinito)
    const n = creaGruppo(f, ['noun.animal', 'noun.artifact'])
    const nuovo = n.gruppiCampi.at(-1)!
    expect(nuovo).toMatchObject({ nome: 'Animali, oggetti', campi: ['noun.animal', 'noun.artifact'], radice: base.radice, mescola: base.mescola })
    expect(n.gruppiCampi.filter((g) => g.campi.includes('noun.animal')).length).toBe(1)
    expect(gruppoDelCampo(n, 'noun.animal')).toBe('Animali, oggetti')
    // togliendolo le sue parole tornano a seguire le lingue di tutte le parole; quello di base non si toglie
    expect(togliGruppo(n, n.gruppiCampi.length - 1).gruppiCampi.length).toBe(f.gruppiCampi.length)
    expect(togliGruppo(n, indiceBase(n))).toBe(n)
  })

  it('la ricerca trova il gruppo di una parola qualsiasi, e i gruppi per nome', () => {
    const voc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'lingue', 'vocabolario.json'), 'utf8')) as Vocabolario
    expect(cercaGruppi('spada', voc)[0]).toEqual({ campo: 'noun.artifact', nome: 'oggetti (cose)', perche: '«spada» è qui' })
    expect(cercaGruppi('animali', voc).map((x) => x.campo)).toContain('noun.animal')
    expect(cercaGruppi('', voc)).toEqual([])
  })

  it('codici nuovi liberi', () => {
    expect(codiceNuovo('Latino', [])).toBe('la')
    expect(codiceNuovo('Latino', [{ codice: 'la', nome: '', abbr: '', passi: [] }])).toBe('l2')
  })
})
