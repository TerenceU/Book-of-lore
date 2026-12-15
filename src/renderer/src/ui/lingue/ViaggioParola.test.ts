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
import { ViaggioParola, type ChiaveTappa } from './ViaggioParola'
import { italianeDi } from './ViaggioTradotto'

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
const disegna = (tappe: Tappa[], regole?: Ritocco[], pannello?: (k: ChiaveTappa) => React.ReactNode): void =>
  act(() => root.render(createElement(ViaggioParola, { tappe, regole, pannello })))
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

const fermate = (): HTMLButtonElement[] => [...host.querySelectorAll<HTMLButtonElement>('.vg-fermata')]
const nomi = (): string[] => tutti('.vg-fermata .vg-nome')
const apri = (nome: string): void => {
  const b = fermate().find((x) => x.querySelector('.vg-nome')?.textContent === nome)
  if (!b) throw new Error(`manca la fermata «${nome}»: ${nomi().join(' | ')}`)
  act(() => b.click())
}

describe('nascita disegnata', () => {
  const motore = creaMotore(fusionePredefinita(), SORGENTI)
  const [casa] = vocabolarioDiBase(voc, motore, []).filter((x) => x.it === 'casa')
  const T = viaggioVoce(casa, motore, [])

  it('in orizzontale: le parole di partenza con le lettere prese, le tappe, la parola del dizionario', () => {
    disegna(T)
    const { rami } = dividiViaggio(T)
    expect(rami.length).toBeGreaterThanOrEqual(2)
    expect(nomi()[0]).toBe('Parole di partenza')
    expect(nomi()).toContain('Unione')
    expect(nomi().at(-1)).toBe('Nel dizionario')
    // nella prima fermata, una riga per lingua: la sigla e la parola riscritta con le lettere prese in evidenza
    const prima = fermate()[0]
    expect(tutti('.vg-f-lingue .vg-sigla')).toEqual(rami.map((r) => r.partenza.lingua))
    expect(tutti('.vg-f-lingue .vg-preso')).toEqual(rami.map((r) => r.pezzo!.pezzo))
    expect(prima.querySelectorAll('.vg-partenza')[0].textContent).toContain(rami[0].pezzo!.parola)
    expect(host.querySelector('.vg-f-dizionario')!.textContent).toContain(casa.parola)
    // niente spiegazioni finché non si apre una tappa
    expect(host.querySelector('.vg-pannello')).toBeNull()
  })

  it('un clic apre il pannellino della tappa, un altro lo chiude', () => {
    disegna(T, undefined, (k) => (k === 'lingue' ? createElement('span', { className: 'prova-modifica' }, 'si cambia qui') : null))
    apri('Parole di partenza')
    const p = host.querySelector('.vg-pannello')!
    expect(p.querySelectorAll('.vg-ramo').length).toBe(dividiViaggio(T).rami.length)
    // i perché dei pezzi e le cose da cambiare
    expect(p.querySelectorAll('.vg-ramo .vg-nota').length).toBe(dividiViaggio(T).rami.length)
    expect(p.querySelector('.prova-modifica')?.textContent).toBe('si cambia qui')
    apri('Unione')
    expect(host.querySelectorAll('.vg-pannello').length).toBe(1)
    expect(host.querySelector('.vg-pannello strong')!.textContent).toBe('Unione')
    expect(host.querySelector('.prova-modifica')).toBeNull()
    apri('Unione')
    expect(host.querySelector('.vg-pannello')).toBeNull()
  })

  it('parola scritta a mano, poi la regola sulla parola finale con il suo nome', () => {
    const regole: Ritocco[] = [{ da: 'ss', a: 'sy', dove: 'fine', quando: 'sola' }]
    const v: Voce = { it: 'mano', parola: 'masy', grezza: 'mass', origine: 'inventata' }
    disegna(viaggioVoce(v, motore, regole), regole)
    expect(nomi()).toEqual(['Origine', 'Parola finale', 'Nel dizionario'])
    const finale = host.querySelector('.vg-f-parolaFinale')!
    expect(finale.querySelector('del')?.textContent).toBe('s')
    expect(finale.querySelector('ins')?.textContent).toBe('y')
    apri('Parola finale')
    expect(host.querySelector('.vg-pannello')!.textContent).toContain('ss → sy')
    apri('Origine')
    expect(host.querySelector('.vg-pannello')!.textContent).toContain('Scritta a mano')
    expect(host.querySelector('.vg-scritta')?.textContent).toBe('inventata')
  })

  it('nata con altre impostazioni: lo dice', () => {
    disegna([{ tipo: 'origine', testo: 'x + y', perche: 'cambiata' }, { tipo: 'dizionario', parola: 'kiintja' }])
    apri('Origine')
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
    expect(nomi()).toEqual(['Italiano', 'Dal dizionario', 'Parola speciale', 'Parola finale'])
    expect(host.querySelector('.vg-f-attacco ins')?.textContent).toBe('slaon')
    expect(host.querySelector('.vg-f-parolaFinale')!.textContent).toBe('hethaudsslaonParola finale')
    apri('Parola speciale')
    expect(host.querySelector('.vg-pannello')!.textContent).toContain('«senza» = «slaon», si attacca dietro')
    apri('Parola finale')
    expect(host.querySelector('.vg-pannello')!.textContent).toContain('dove si uniscono')
    expect(host.querySelector('.vg-pannello .vg-dopo')?.textContent).toBe('hethaudslaon')
  })

  it('legame: il viaggio dell’altra parola sta dentro, da aprire', () => {
    disegna(viaggio('casa è grande'), regole)
    apri('Parola speciale')
    const altra = host.querySelector('details.vg-altra')!
    expect(altra.querySelector('summary')?.textContent).toContain('altra parola')
    expect(altra.querySelector('.viaggio .vg-it')?.textContent).toBe('grande')
  })

  it('le parole italiane di un pezzo: anche quelle attaccate, nel loro ordine', () => {
    expect(italianeDi(t.daItaliano('casa è grande').pezzi[0])).toEqual([{ testo: 'casa' }, { testo: 'è', come: 'legame' }, { testo: 'grande' }])
    expect(italianeDi(t.daItaliano('senza testa').pezzi[0])).toEqual([{ testo: 'testa' }, { testo: 'senza', come: 'suffisso' }])
  })

  it('le parole che spariscono restano scritte (articoli tolti)', () => {
    const t2 = new Traduttore(voci, { ...g, togliArticoli: true })
    const r = t2.daItaliano('la casa e la testa')
    expect(r.pezzi.map((p) => p.testo)).toEqual(['dom', '[e]', 'hethauds'])
    expect(r.tolte).toEqual([
      { prima: 0, testo: 'la', perche: 'la lingua non ha articoli' },
      { prima: 2, testo: 'la', perche: 'la lingua non ha articoli' }
    ])
    expect(t.daItaliano('casa').tolte).toBeUndefined()
  })

  it('parola mancante: avvisa', () => {
    disegna(viaggio('boh'))
    apri('Italiano')
    expect(host.querySelector('.vg-attenzione')?.textContent).toContain('manca nel dizionario')
  })
})
