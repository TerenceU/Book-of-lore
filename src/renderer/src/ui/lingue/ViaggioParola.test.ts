// @vitest-environment happy-dom
// Il disegno del viaggio: rami delle lingue con le lettere prese, tappe in fila, regole, legami, forma compatta.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { creaMotore, fusionePredefinita } from '@shared/lingue/fusione'
import { SORGENTI } from '@shared/lingue/sorgenti'
import { vocabolarioDiBase, type Vocabolario } from '@shared/lingue/generatore'
import { grammaticaVuota, type Grammatica, type Voce } from '@shared/lingue/lingua'
import { differenza, dividiViaggio, spezzaPezzo, viaggioVoce, type Tappa } from '@shared/lingue/viaggio'
import { Traduttore } from '@shared/lingue/traduttore'
import type { Ritocco } from '@shared/lingue/ritocchi'
import { ViaggioParola } from './ViaggioParola'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const voc = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'lingue', 'vocabolario.json'), 'utf8')) as Vocabolario

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})
const disegna = (tappe: Tappa[], regole?: Ritocco[], compatto?: boolean): void =>
  act(() => root.render(createElement(ViaggioParola, { tappe, regole, compatto })))
const tutti = (sel: string): string[] => [...host.querySelectorAll(sel)].map((x) => x.textContent ?? '')

describe('aiuti del disegno', () => {
  it('spezzaPezzo: lettere prima, prese, dopo (la fine si cerca dal fondo)', () => {
    expect(spezzaPezzo('kalaka', 'ka', 'inizio')).toEqual({ avanti: '', preso: 'ka', dietro: 'laka' })
    expect(spezzaPezzo('kalaka', 'ka', 'fine')).toEqual({ avanti: 'kala', preso: 'ka', dietro: '' })
    expect(spezzaPezzo('kalaka', 'la', 'mezzo')).toEqual({ avanti: 'ka', preso: 'la', dietro: 'ka' })
    expect(spezzaPezzo('abc', 'zz', 'inizio')).toEqual({ avanti: '', preso: 'abc', dietro: '' })
  })

  it('differenza: parte uguale, lettere tolte e nuove', () => {
    expect(differenza('hethaudsslaon', 'hethaudslaon')).toEqual({ inizio: 'hethauds', via: 's', nuovo: '', fine: 'laon' })
    expect(differenza('dom', 'domuel')).toEqual({ inizio: 'dom', via: '', nuovo: 'uel', fine: '' })
    expect(differenza('mass', 'masy')).toEqual({ inizio: 'mas', via: 's', nuovo: 'y', fine: '' })
    expect(differenza('uguale', 'uguale')).toEqual({ inizio: 'uguale', via: '', nuovo: '', fine: '' })
  })
})

describe('nascita disegnata', () => {
  const motore = creaMotore(fusionePredefinita(), SORGENTI)
  const [casa] = vocabolarioDiBase(voc, motore, []).filter((x) => x.it === 'casa')
  const T = viaggioVoce(casa, motore, [])

  it('un ramo per lingua, con le lettere prese, che converge nel tronco fino al dizionario', () => {
    disegna(T)
    const { rami, tronco } = dividiViaggio(T)
    expect(host.querySelectorAll('.vg-ramo').length).toBe(rami.length)
    expect(rami.length).toBeGreaterThanOrEqual(2)
    expect(host.querySelector('.vg-convergono')).not.toBeNull()
    // ogni ramo: la lingua, la parola vera, il pezzo preso in evidenza
    rami.forEach((r, i) => {
      const ramo = host.querySelectorAll('.vg-ramo')[i]
      expect(ramo.querySelector('.vg-sigla')?.textContent).toBe(r.partenza.lingua)
      expect(ramo.querySelector('.vg-vera b')?.textContent).toBe(r.partenza.parola)
      expect(ramo.querySelector('.vg-preso')?.textContent).toBe(r.pezzo!.pezzo)
      // prese + scartate = la parola riscritta
      expect(ramo.querySelector('.vg-lettere')?.textContent).toBe(r.pezzo!.parola)
    })
    // nel tronco niente partenza, riscritture e pezzi già nei rami
    expect(tronco.some((t) => t.tipo === 'partenza' || t.tipo === 'pezzo')).toBe(false)
    expect(tutti('.vg-titolo')).toContain('Unione')
    expect(tutti('.vg-titolo').at(-1)).toBe('Nel dizionario')
    expect(host.querySelector('.vg-finale')?.textContent).toBe(casa.parola)
    // i perché dei pezzi si vedono
    expect(host.querySelectorAll('.vg-ramo .vg-nota').length).toBe(rami.length)
  })

  it('compatto: senza i passi della riscrittura e i perché dei pezzi', () => {
    disegna(T, undefined, true)
    expect(host.querySelector('.viaggio-compatto')).not.toBeNull()
    expect(host.querySelectorAll('.vg-passi').length).toBe(0)
    expect(host.querySelectorAll('.vg-ramo .vg-nota').length).toBe(0)
    expect(host.querySelector('.vg-finale')?.textContent).toBe(casa.parola)
  })

  it('parola scritta a mano, poi la regola sulla parola finale con il suo nome', () => {
    const regole: Ritocco[] = [{ da: 'ss', a: 'sy', dove: 'fine', quando: 'sola' }]
    const v: Voce = { it: 'mano', parola: 'masy', grezza: 'mass', origine: 'inventata' }
    disegna(viaggioVoce(v, motore, regole), regole)
    expect(host.querySelectorAll('.vg-ramo').length).toBe(0)
    expect(host.textContent).toContain('Scritta a mano')
    expect(host.querySelector('.vg-scritta')?.textContent).toBe('inventata')
    const finale = host.querySelector('.vg-parolaFinale')!
    expect(finale.textContent).toContain('ss → sy')
    expect(finale.querySelector('del')?.textContent).toBe('s')
    expect(finale.querySelector('ins')?.textContent).toBe('y')
  })

  it('nata con altre impostazioni: lo dice', () => {
    disegna([{ tipo: 'origine', testo: 'x + y', perche: 'cambiata' }, { tipo: 'dizionario', parola: 'kiintja' }])
    expect(host.textContent).toContain('non nascerebbe più così')
  })
})

describe('traduzione disegnata', () => {
  const voci: Voce[] = [
    { it: 'testa', parola: 'hethauds' },
    { it: 'casa', parola: 'dom' },
    { it: 'grande', parola: 'mag' }
  ]
  const regole: Ritocco[] = [{ da: 'ss', a: 's', dove: 'unione', quando: 'sempre' }]
  const g: Grammatica = {
    ...grammaticaVuota(),
    speciali: [
      { tipo: 'suffisso', pezzo: 'slaon', parole: ['senza'], lato: 'dopo' },
      { tipo: 'legame', pezzo: 'ek', parole: ['è'], inMezzo: '-' }
    ],
    ritocchi: regole
  }
  const t = new Traduttore(voci, g)
  const viaggio = (testo: string): Tappa[] => t.daItaliano(testo).pezzi[0].viaggio ?? []

  it('suffisso attaccato e la regola che toglie la s doppia', () => {
    disegna(viaggio('senza testa'), regole)
    expect(tutti('.vg-titolo')).toEqual(['Italiano', 'Dal dizionario', 'Parola speciale', 'Parola finale'])
    expect(host.querySelector('.vg-attacco ins')?.textContent).toBe('slaon')
    expect(host.querySelector('.vg-attacco')?.textContent).toContain('«senza» = «slaon», si attacca dietro')
    expect(host.querySelector('.vg-parolaFinale')?.textContent).toContain('dove si uniscono')
    expect(host.querySelector('.vg-parolaFinale .vg-dopo')?.textContent).toBe('hethaudslaon')
  })

  it('legame: il viaggio dell’altra parola sta dentro, da aprire', () => {
    disegna(viaggio('casa è grande'), regole)
    const altra = host.querySelector('details.vg-altra')!
    expect(altra.querySelector('summary')?.textContent).toContain('altra parola')
    expect(altra.querySelector('.viaggio-compatto .vg-it')?.textContent).toBe('grande')
  })

  it('parola mancante: avvisa', () => {
    disegna(viaggio('boh'))
    expect(host.querySelector('.vg-attenzione')?.textContent).toContain('manca nel dizionario')
  })
})
