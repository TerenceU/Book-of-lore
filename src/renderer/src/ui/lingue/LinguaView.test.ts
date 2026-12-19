// @vitest-environment happy-dom
// La scheda di una lingua aperta davvero: scelta del tipo, Traduci, Forgia, Dizionario, Come funziona.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DialogProvider } from '../dialogs'
import { LinguaPanel } from '../LinguaPanel'
import { LinguaView } from './LinguaView'
import { LinguaModo } from './LinguaModo'
import { nuovaLingua, scriviLingua, leggiLingua, type Voce } from '@shared/lingue/lingua'
import { vault } from '../../store'
import { creaMotore, type GruppoCampi } from '@shared/lingue/fusione'
import { SORGENTI } from '@shared/lingue/sorgenti'
import { vocabolarioDiBase, type Vocabolario } from '@shared/lingue/generatore'
import { provaFrase } from './ComeSiTraduce'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const vocabolario = fs.readFileSync(path.join(__dirname, '..', '..', 'lingue', 'vocabolario.json'), 'utf8')
let files: Record<string, string> = {}
let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let mondo = 0

beforeEach(() => {
  files = {}
  ;(window as unknown as { lore: unknown }).lore = {
    readAux: async (p: string) => files[p] ?? null,
    writeAux: async (p: string, t: string) => void (files[p] = t)
  }
  globalThis.fetch = vi.fn(async () => new Response(vocabolario)) as unknown as typeof fetch
  // un mondo nuovo per ogni prova: niente lingue rimaste in memoria
  vault.load({ root: `C:/mondo${++mondo}`, folders: [], files: [] } as unknown as Parameters<typeof vault.load>[0])
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

const aspetta = async (ms = 30): Promise<void> => {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms))
  })
}
const pulsante = (testo: string): HTMLButtonElement => {
  const b = [...host.querySelectorAll('button')].find((x) => x.textContent?.includes(testo))
  if (!b) throw new Error(`manca il pulsante «${testo}»: ${[...host.querySelectorAll('button')].map((x) => x.textContent).join(' | ')}`)
  return b
}
const clic = (testo: string): void => act(() => pulsante(testo).click())
function scrivi(el: HTMLInputElement | HTMLTextAreaElement, valore: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  act(() => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, valore)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const render = (id: string): void =>
  act(() =>
    root.render(
      createElement(
        DialogProvider,
        null,
        createElement(LinguaModo, { id }),
        createElement(LinguaView, {
          id,
          nome: 'Elfico',
          scheda: createElement('div', { className: 'testo-nota' }, createElement(LinguaPanel, { id }))
        })
      )
    )
  )

describe('scheda di una lingua', () => {
  it('lingua nuova: si sceglie manuale, si salva il file', async () => {
    render('l1')
    await aspetta()
    expect(host.textContent).toContain('Come vuoi costruire questa lingua?')
    clic('Manuale')
    await aspetta(500)
    // le schede sono in cima; si parte dalla scheda con il testo
    expect(pulsante('Scheda').getAttribute('aria-selected')).toBe('true')
    await aspetta(500)
    expect(leggiLingua(files['.bookoflore/lingue/l1.json'])?.modo).toBe('manuale')
    expect(host.textContent).toContain('Lingua manuale')
    expect(host.textContent).not.toContain('Forgia')
    // dizionario a mano, poi la traduzione lo usa
    clic('Dizionario')
    clic('Nuova voce')
    const [it, parola] = [...host.querySelectorAll<HTMLInputElement>('tbody input:not([type=checkbox])')]
    scrivi(it, 'casa')
    scrivi(parola, 'dom')
    clic('Traduci')
    scrivi(host.querySelector('textarea')!, 'la casa di Lorna')
    expect(host.querySelector('.lingua-uscita')!.textContent).toBe('[la] dom [di] Lorna')
    expect(pulsante('+ la')).toBeTruthy()
    clic('Come funziona')
    // tornando su Traduci la frase c'è ancora
    clic('Traduci')
    expect(host.querySelector('textarea')!.value).toBe('la casa di Lorna')
    clic('Come funziona')
    // lingua manuale: solo i due passi del traduttore
    expect([...host.querySelectorAll('.lingua-percorso button')].map((b) => b.textContent)).toEqual(['1Parola finale', '2Traduttore'])
    clic('Traduttore')
    expect(host.textContent).toContain('Parole speciali')
    expect(host.textContent).not.toContain('Da dove vengono le parole')
    // in cima, la frase di prova → come diventa; il viaggio a richiesta
    scrivi(host.querySelector<HTMLInputElement>('.lingua-barra input')!, 'la casa')
    expect(host.querySelector('.lingua-barra-esito')!.textContent).toBe('[la] dom')
    clic('Tutto il viaggio')
    expect(host.querySelector('.lingua-barra-viaggio .vf-frase')!.textContent).toContain('dom')
    // Parola finale: una regola e la prova dal vivo
    clic('Parola finale')
    clic('+ Regola')
    const [da, a] = [...host.querySelectorAll<HTMLInputElement>('.ritocco-row input')]
    scrivi(da, 'om')
    scrivi(a, 'omm')
    const dove = host.querySelector<HTMLSelectElement>('.ritocco-row select[aria-label="Dove"]')!
    act(() => {
      dove.value = 'fine'
      dove.dispatchEvent(new Event('change', { bubbles: true }))
    })
    scrivi(host.querySelector<HTMLInputElement>('.ritocco-prova')!, 'casa')
    expect(host.querySelector('.ritocco-esito')!.textContent).toBe('dom → domm')
    await aspetta(500)
    expect(leggiLingua(files['.bookoflore/lingue/l1.json'])?.grammatica.ritocchi).toEqual([{ da: 'om', a: 'omm', dove: 'fine', quando: 'sempre' }])
    // anche il dizionario segue la regola
    clic('Dizionario')
    expect(host.querySelector<HTMLInputElement>('input[data-campo="parola"]')!.value).toBe('domm')
    expect(host.textContent).toContain('da dom')
    clic('Come funziona')
    clic('Traduttore')
    // dal menu in alto: passa all'automatica, con conferma
    const tipo = host.querySelector<HTMLSelectElement>('select[aria-label="Tipo di lingua"]')!
    expect(tipo.value).toBe('manuale')
    act(() => {
      tipo.value = 'automatica'
      tipo.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await aspetta()
    clic('Passa all’automatica')
    await aspetta(500)
    expect(leggiLingua(files['.bookoflore/lingue/l1.json'])).toMatchObject({ modo: 'automatica', voci: [{ it: 'casa', parola: 'domm', grezza: 'dom' }] })
    expect(host.textContent).toContain('Forgia')
  })

  it('lingua automatica: traduce, genera, forgia', { timeout: 20000 }, async () => {
    const l = nuovaLingua('automatica')
    l.grammatica = { togliArticoli: true, elisione: true, numeriComposti: true, speciali: [{ tipo: 'prefisso', pezzo: 'de', parole: ['di'] }] }
    l.voci.push({ it: 'cuore', parola: 'lebsen' })
    files['.bookoflore/lingue/l2.json'] = scriviLingua(l)
    render('l2')
    await aspetta(200)
    clic('Traduci')
    expect((host.querySelector('.testo-nota')!.parentElement as HTMLElement).hidden).toBe(true)
    expect(host.textContent).toContain('Lingua automatica')
    scrivi(host.querySelector('textarea')!, 'il cuore di spada')
    expect(host.querySelector('.lingua-uscita')!.textContent).toBe('lebsen de-[spada]')
    clic('Genera tutte')
    await aspetta()
    expect(host.querySelector('.lingua-uscita')!.textContent).not.toContain('[')
    // inverti: dalla lingua all'italiano
    clic('Inverti')
    expect(host.querySelector('.lingua-uscita')!.textContent).toBe('cuore di spada')
    // Forgia
    clic('Forgia')
    const cerca = host.querySelector<HTMLInputElement>('.lingua-forgia .lingua-cerca')!
    scrivi(cerca, 'montagne')
    act(() => cerca.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })))
    expect(cerca.value).toBe('montagna')
    const proposta = host.querySelector<HTMLInputElement>('.lingua-proposta input')!
    expect(proposta.value.length).toBeGreaterThan(1)
    clic('Aggiungi al dizionario')
    await aspetta(500)
    const salvata = leggiLingua(files['.bookoflore/lingue/l2.json'])!
    expect(salvata.voci[0]).toMatchObject({ it: 'montagna', parola: proposta.value, campo: 'forgiata a mano' })
    // Dizionario e Come funziona
    clic('Dizionario')
    expect(host.querySelectorAll('tbody tr').length).toBe(salvata.voci.length)
    // selezione multipla: tutte, poi rigenera con le stesse regole (le parole restano)
    act(() => host.querySelector<HTMLInputElement>('thead input[type=checkbox]')!.click())
    expect(host.textContent).toContain(`${salvata.voci.length} selezionate`)
    clic('Rigenera')
    await aspetta(500)
    expect(leggiLingua(files['.bookoflore/lingue/l2.json'])!.voci.map((v) => v.parola)).toEqual(salvata.voci.map((v) => v.parola))
    // una sola, con la casella della riga
    act(() => host.querySelectorAll<HTMLInputElement>('tbody input[type=checkbox]')[1].click())
    expect(host.textContent).toContain(`${salvata.voci.length - 1} selezionate`)
    clic('Come funziona')
    // sette passi, come le tappe del viaggio; si parte da dove vengono le parole
    expect(host.querySelectorAll('.lingua-percorso button').length).toBe(7)
    expect(host.querySelector('.lingua-passo h3')!.textContent).toBe('1. Da dove vengono le parole')
    // le lingue a card: le sette di partenza sono scelte, le altre pronte no
    const carta = (nome: string): HTMLElement =>
      [...host.querySelectorAll<HTMLElement>('.passo-origine > .lc-griglia > .lc-carta')].find((c) => c.querySelector('.lc-nome')?.textContent === nome)!
    expect(host.querySelectorAll('.passo-origine > .lc-griglia > .lc-carta.scelta').length).toBe(7)
    expect(carta('Russo').classList.contains('scelta')).toBe(false)
    const ruolo = (nome: string, r: string): HTMLButtonElement => [...carta(nome).querySelectorAll<HTMLButtonElement>('.lc-ruoli button')].find((x) => x.textContent === r)!
    expect(ruolo('Islandese', 'Inizio').getAttribute('aria-pressed')).toBe('true')
    expect(ruolo('Islandese', 'Fine').getAttribute('aria-pressed')).toBe('false')
    const lingua = (): ReturnType<typeof leggiLingua> => leggiLingua(files['.bookoflore/lingue/l2.json'])
    const base = (): GruppoCampi => lingua()!.fusione!.gruppiCampi.find((g) => g.nome === lingua()!.fusione!.gruppoPredefinito)!
    // un clic sceglie il russo: si colora e sopra compaiono i ruoli
    act(() => carta('Russo').querySelector<HTMLButtonElement>('.lc-corpo')!.click())
    await aspetta(500)
    expect(carta('Russo').classList.contains('scelta')).toBe(true)
    expect(lingua()!.sorgenti!.some((x) => x.codice === 'ru')).toBe(true)
    act(() => ruolo('Russo', 'Inizio').click())
    await aspetta(500)
    // quattro lingue per l'inizio: la percentuale compare, in parti uguali
    expect(base().radice).toEqual(['is', 'fi', 'he', 'ru'])
    expect(base().pesi?.radice).toEqual({ is: 25, fi: 25, he: 25, ru: 25 })
    expect(carta('Russo').querySelector<HTMLInputElement>('.lc-peso input')!.value).toBe('25')
    scrivi(carta('Russo').querySelector<HTMLInputElement>('.lc-peso input')!, '40')
    await aspetta(500)
    expect(base().pesi?.radice?.ru).toBe(40)
    expect(host.textContent).toContain('non fanno 100')
    // di nuovo clic: il russo si toglie, anche dall'inizio
    act(() => carta('Russo').querySelector<HTMLButtonElement>('.lc-corpo')!.click())
    await aspetta(500)
    expect(lingua()!.sorgenti!.some((x) => x.codice === 'ru')).toBe(false)
    expect(base().radice).toEqual(['is', 'fi', 'he'])
    // i gruppi di parole: si cercano con una parola qualsiasi
    scrivi(host.querySelector<HTMLInputElement>('input[aria-label="Cerca un gruppo di parole"]')!, 'spada')
    const trovato = host.querySelector<HTMLButtonElement>('.lg-trovato')!
    expect(trovato.textContent).toContain('«spada» è qui')
    const quanti = lingua()!.fusione!.gruppiCampi.length
    act(() => trovato.click())
    clic('Crea il gruppo (1)')
    await aspetta(500)
    const gruppi = lingua()!.fusione!.gruppiCampi
    expect(gruppi.length).toBe(quanti + 1)
    const nuovo = gruppi[gruppi.length - 1]
    expect(nuovo.campi).toEqual(['noun.artifact'])
    expect(gruppi.filter((g) => g.campi.includes('noun.artifact')).length).toBe(1)
    // la card del gruppo: le sue parole e le card delle lingue scelte, con i ruoli solo per lui
    const carteGruppo = [...host.querySelectorAll('.lg-gruppo')].pop()!
    expect(carteGruppo.querySelector('.lg-parola')!.textContent).toContain('oggetti')
    expect(carteGruppo.querySelectorAll('.lc-carta').length).toBe(7)
    act(() => [...carteGruppo.querySelectorAll<HTMLButtonElement>('.lc-carta')[0].querySelectorAll<HTMLButtonElement>('.lc-ruoli button')].find((x) => x.textContent === 'Metà')!.click())
    await aspetta(500)
    expect(lingua()!.fusione!.gruppiCampi.at(-1)!.mezzo).toEqual([lingua()!.sorgenti![0].codice])
    expect(base().mezzo).toBeUndefined()
    // cercandolo di nuovo, il gruppo è già preso
    scrivi(host.querySelector<HTMLInputElement>('input[aria-label="Cerca un gruppo di parole"]')!, 'spada')
    expect(host.querySelector<HTMLButtonElement>('.lg-trovato')!.disabled).toBe(true)
    // in cima: la parola di prova → come nasce adesso; la freccia porta al passo dopo
    expect(host.querySelector<HTMLInputElement>('.lingua-barra input')!.value).toBe('casa')
    expect(host.querySelector('.lingua-barra-esito')!.textContent!.length).toBeGreaterThan(1)
    // passo per passo: al passo 1 prima c'è l'italiano, dopo le parole vere delle lingue
    expect(host.querySelector('.lingua-barra-prima')!.textContent).toBe('Italianocasa')
    expect(host.querySelectorAll('.lingua-barra-esito .bp-lingua').length).toBeGreaterThan(0)
    const dopo1 = host.querySelector('.lingua-barra-esito')!.textContent
    act(() => host.querySelector<HTMLButtonElement>('.lingua-barra-freccia')!.click())
    // al passo 2 il risultato del passo 1 è passato a sinistra
    expect(host.querySelector('.lingua-barra-prima .bp-parziali')!.textContent).toBe(dopo1)
    expect(host.querySelector('.lingua-barra-riga')!.classList.contains('avanti')).toBe(true)
    expect(host.querySelector('.lingua-barra-dopo .bp-nome')!.textContent).toBe('dopo «Riscrittura»')
    expect(host.querySelector('.lingua-passo h3')!.textContent).toBe('2. Come si riscrivono')
    // passo 2: le card delle sole lingue scelte; aprendone una, una finestra con le sue impostazioni
    expect(host.querySelectorAll('.lc-apri').length).toBe(7)
    act(() => [...host.querySelectorAll<HTMLButtonElement>('.lc-apri')].find((c) => c.textContent?.includes('Ebraico'))!.click())
    const finestra = host.ownerDocument.querySelector('[role=dialog][aria-label="Ebraico"]')!
    expect(finestra.classList.contains('da-card')).toBe(true)
    expect(finestra.querySelectorAll('.lingua-regola').length).toBeGreaterThan(10)
    const ebraico = [...finestra.querySelectorAll<HTMLInputElement>('.lingua-lettere')].map((i) => i.value)
    expect(ebraico).toContain('ch')
    expect(finestra.querySelector('.lingua-prove')!.textContent).toContain('bayith')
    clic('Fatto')
    expect(host.ownerDocument.querySelector('[role=dialog][aria-label="Ebraico"]')).toBeNull()
    // passo 3: una card per lingua; per ogni ruolo da dove prendere, quanto e da dove partire
    clic('Pezzi')
    const cartaPezzi = (nome: string): HTMLElement => [...host.querySelectorAll<HTMLElement>('.pp-carta')].find((c) => c.querySelector('.lc-nome')?.textContent === nome)!
    expect(host.querySelectorAll('.pp-carta').length).toBe(7)
    const ebr = (): HTMLElement => cartaPezzi('Ebraico')
    expect([...ebr().querySelectorAll('.pp-ruolo-testa strong')].map((x) => x.textContent)).toEqual(['Inizio', 'Metà'])
    const scelta = (aria: string, nome: string): HTMLButtonElement =>
      [...ebr().querySelectorAll<HTMLButtonElement>(`[aria-label="${aria}"] button`)].find((b) => b.textContent === nome)!
    expect(scelta('Inizio: quante sillabe', 'da sole').getAttribute('aria-checked')).toBe('true')
    act(() => scelta('Inizio: lettere o sillabe', 'lettere').click())
    await aspetta(500)
    expect(lingua()!.fusione!.prese!.he.inizio).toEqual({ da: 'inizio', unita: 'lettere', quante: 3 })
    scrivi(ebr().querySelector<HTMLInputElement>('input[aria-label="Inizio: da quale lettera partire"]')!, '2')
    await aspetta(500)
    expect(lingua()!.fusione!.prese!.he.inizio).toEqual({ da: 'inizio', unita: 'lettere', quante: 3, parti: 2 })
    expect(ebr().querySelector('.pp-ruolo-testa .muted')!.textContent).toBe('3 lettere dalla 2ª')
    // l'anteprima: «casa» in ebraico, con le tre lettere prese in evidenza
    expect(ebr().querySelector('.pp-preso')!.textContent!.length).toBeGreaterThan(0)
    act(() => scelta('Inizio: da dove', 'centro').click())
    await aspetta(500)
    expect(lingua()!.fusione!.prese!.he.inizio).toEqual({ da: 'centro', unita: 'lettere', quante: 3 })
    expect(ebr().querySelector('input[aria-label="Inizio: da quale lettera partire"]')).toBeNull()
    act(() => ebr().querySelector<HTMLInputElement>('.pp-mischia input')!.click())
    await aspetta(500)
    expect(lingua()!.fusione!.prese!.he.mischia).toBe(true)
    // ↺: torna come sceglie il motore
    act(() => ebr().querySelector<HTMLButtonElement>('.pp-ruolo-testa button')!.click())
    await aspetta(500)
    expect(lingua()!.fusione!.prese!.he).toEqual({ mischia: true })
    // passo 5: una lunghezza massima più corta cambia subito la parola di prova
    clic('Lunghezza')
    const primaProva = host.querySelector('.lingua-barra-esito')!.textContent
    scrivi(host.querySelector<HTMLInputElement>('input[aria-label="Lunghezza massima"]')!, '3')
    expect(host.querySelector('.lingua-barra-esito')!.textContent).not.toBe(primaProva)
    expect(host.querySelector('.lingua-barra-esito')!.textContent!.length).toBeLessThanOrEqual(3)
    // le coniugazioni stanno nel passo del traduttore: un tempo aggiunto mostra le sei persone
    clic('Traduttore')
    clic('+ Passato remoto')
    expect(host.querySelectorAll('.cg-table tbody tr').length).toBe(6)
    // fonti e licenze: un collegamento
    clic('Fonti e licenze')
    expect(host.ownerDocument.querySelector('[role=dialog][aria-label="Fonti e licenze"]')).not.toBeNull()
    clic('Chiudi')
  })

  it('traduci: clic su una parola tradotta mostra il suo viaggio; anche tutta la frase', async () => {
    const l = nuovaLingua('automatica')
    l.grammatica = { togliArticoli: true, elisione: true, numeriComposti: true, speciali: [{ tipo: 'prefisso', pezzo: 'de', parole: ['di'] }] }
    l.voci.push({ it: 'cuore', parola: 'lebsen', origine: 'scritta a mano' }, { it: 'spada', parola: 'kar' })
    files['.bookoflore/lingue/l7.json'] = scriviLingua(l)
    render('l7')
    await aspetta(200)
    clic('Traduci')
    scrivi(host.querySelector('textarea')!, 'il cuore di spada')
    expect(host.querySelector('.lingua-uscita')!.textContent).toBe('lebsen dekar')
    expect(host.querySelector('.lingua-viaggio-frase')).toBeNull()
    const parola = (t: string): HTMLElement => [...host.querySelectorAll<HTMLElement>('.lingua-uscita .cliccabile')].find((x) => x.textContent === t)!
    act(() => parola('lebsen').click())
    expect(parola('lebsen').classList.contains('scelta')).toBe(true)
    const box = host.querySelector('.lingua-viaggio-frase')!
    expect(box.textContent).toContain('«cuore» → «lebsen»')
    // la tappa «voce»: come è nata la parola del dizionario
    act(() => box.querySelector<HTMLButtonElement>('.vg-f-voce')!.click())
    clic('Come è nata «lebsen»')
    expect(box.querySelectorAll('.viaggio').length).toBe(2)
    expect(box.textContent).toContain('a mano')
    // la parola con il prefisso: «di» si attacca davanti
    act(() => parola('dekar').click())
    expect(host.querySelector('.lingua-viaggio-frase')!.textContent).toContain('«spada» → «dekar»')
    expect(host.querySelector('.lingua-viaggio-frase .vg-f-attacco')).not.toBeNull()
    // di nuovo clic: si chiude
    act(() => parola('dekar').click())
    expect(host.querySelector('.lingua-viaggio-frase')).toBeNull()
    // tutta la frase, parola per parola
    clic('Viaggio di tutta la frase')
    // un solo riquadro: una colonna per parola, anche l'articolo che sparisce e «di» attaccato a «spada»
    const frase = host.querySelector('.vf-frase')!
    const colonne = [...frase.querySelectorAll('.vf-colonna')]
    expect(colonne.length).toBe(3)
    expect(colonne[0].classList.contains('vf-tolta')).toBe(true)
    expect(colonne[0].textContent).toContain('il')
    expect(colonne[0].textContent).toContain('la lingua non ha articoli')
    expect(colonne[1].querySelector('.vf-it')!.textContent).toBe('cuore')
    expect(colonne[1].querySelector('.vf-finale .vf-parola')!.textContent).toBe('lebsen')
    expect([...colonne[2].querySelectorAll('.vf-it > span')].map((x) => x.textContent)).toEqual(['di', 'spada'])
    expect(colonne[2].querySelector('.vf-attaccata')!.textContent).toBe('di')
    expect([...colonne[2].querySelectorAll('.vf-parola')].map((x) => x.textContent)).toEqual(['kar', 'dekar'])
    // clic su una colonna: il suo viaggio per intero, nello stesso riquadro
    act(() => (colonne[2] as HTMLButtonElement).click())
    expect(host.querySelector('.lingua-viaggio-frase .lingua-viaggio-parola')!.textContent).toContain('«spada» → «dekar»')
    clic('Nascondi il viaggio della frase')
    expect(host.querySelector('.lingua-viaggio-frase')).toBeNull()
    // cambiando il testo la scelta si azzera
    act(() => parola('lebsen').click())
    scrivi(host.querySelector('textarea')!, 'il cuore')
    expect(host.querySelector('.lingua-viaggio-frase')).toBeNull()
    // dal viaggio si apre la voce nel dizionario
    act(() => parola('lebsen').click())
    act(() => host.querySelector<HTMLButtonElement>('.lingua-viaggio-frase .vg-f-voce')!.click())
    clic('Apri nel dizionario')
    expect(host.querySelector('.lingua-tabella')).not.toBeNull()
  })

  it('come si traduce: le prove non salvano; le parole nate dal generatore si rifanno', async () => {
    const l = nuovaLingua('automatica')
    const motore = creaMotore(l.fusione!, SORGENTI)
    const voc = JSON.parse(vocabolario) as Vocabolario
    const [casa] = vocabolarioDiBase(voc, motore, []).filter((v) => v.it === 'casa')
    l.voci.push(casa, { it: 'cuore', parola: 'lebsen' }, { it: 'mare', parola: 'olu' })
    // la parola massima più corta: la casa si rifà, il cuore (fatto a mano) no
    const bozza = { ...l, fusione: { ...l.fusione!, lunghezza: { ideale: 3, max: 3 } } }
    const p = provaFrase(l, bozza, 'casa e cuore', voc)
    expect(p.impostazioni).toEqual(['come nasce una parola'])
    expect(p.prima.pezzi.map((x) => x.testo)).toEqual([casa.parola, '[e]', 'lebsen'])
    const nuova = p.allineata.voci[0].parola
    expect(nuova).not.toBe(casa.parola)
    expect(p.cambiate).toEqual([{ i: 0, it: 'casa', da: casa.parola, a: nuova, nellaFrase: true }])
    expect(p.aMano).toEqual(['lebsen'])
    expect(p.dopo.pezzi[0].testo).toBe(nuova)
    // le parole fuori dalla frase restano
    expect(p.daSalvare.voci[2]).toBe(l.voci[2])
    // una regola sulla parola finale cambia anche le parole fuori dalla frase
    const r = provaFrase(l, { ...l, grammatica: { ...l.grammatica, ritocchi: [{ da: 'u', a: 'ù', dove: 'fine' }] } }, 'casa', voc)
    expect(r.cambiate.find((c) => c.it === 'mare')).toMatchObject({ da: 'olu', a: 'olù', nellaFrase: false })
  })

  it('come si traduce: la finestra fra i due riquadri, «Applica» salva dopo l’anteprima', async () => {
    const l = nuovaLingua('automatica')
    l.grammatica = { togliArticoli: true, elisione: false, numeriComposti: true, speciali: [{ tipo: 'prefisso', pezzo: 'de', parole: ['di'] }] }
    l.voci.push({ it: 'cuore', parola: 'lebsen' }, { it: 'spada', parola: 'kar' })
    files['.bookoflore/lingue/l8.json'] = scriviLingua(l)
    render('l8')
    await aspetta(200)
    clic('Traduci')
    const ponte = host.querySelector<HTMLButtonElement>('.lingua-ponte')!
    expect(ponte.disabled).toBe(true)
    scrivi(host.querySelector('textarea')!, 'il cuore di spada')
    act(() => ponte.click())
    const finestra = (): HTMLElement => host.ownerDocument.querySelector<HTMLElement>('[role=dialog][aria-label="Come si traduce"]')!
    expect(finestra().querySelector('.ct-frase')!.textContent).toContain('lebsen dekar')
    expect(finestra().querySelectorAll('.vf-frase .vf-colonna').length).toBe(3)
    expect(pulsante('Applica…').disabled).toBe(true)
    // le parole speciali si cambiano nella copia: la frase nuova si vede subito, il file non cambia
    act(() => [...finestra().querySelectorAll<HTMLButtonElement>('.lingua-percorso button')].find((b) => b.textContent?.includes('Traduttore'))!.click())
    expect(finestra().querySelector('.lingua-prova-accanto')).toBeNull()
    const pezzo = [...finestra().querySelectorAll<HTMLInputElement>('input')].find((i) => i.value === 'de')!
    scrivi(pezzo, 'ra')
    expect(finestra().querySelector('.ct-nuova')!.textContent).toContain('lebsen rakar')
    await aspetta(500)
    expect(leggiLingua(files['.bookoflore/lingue/l8.json'])!.grammatica.speciali[0].pezzo).toBe('de')
    // Applica: prima l'anteprima, poi si salva
    clic('Applica…')
    expect(finestra().textContent).toContain('Cambiano le impostazioni: grammatica')
    clic('Indietro')
    clic('Applica…')
    clic('Salva')
    await aspetta(500)
    expect(host.ownerDocument.querySelector('[aria-label="Come si traduce"][role=dialog]')).toBeNull()
    expect(leggiLingua(files['.bookoflore/lingue/l8.json'])!.grammatica.speciali[0].pezzo).toBe('ra')
    expect(host.querySelector('.lingua-uscita')!.textContent).toBe('lebsen rakar')
    // Annulla: niente cambia
    act(() => ponte.click())
    clic('Annulla')
    expect(host.ownerDocument.querySelector('[aria-label="Come si traduce"][role=dialog]')).toBeNull()
  })

  it('dizionario: la freccetta apre il viaggio della parola; dalle tappe si cambia quella parola sola', async () => {
    const l = nuovaLingua('automatica')
    const motore = creaMotore(l.fusione!, SORGENTI)
    const [casa] = vocabolarioDiBase(JSON.parse(vocabolario) as Vocabolario, motore, []).filter((v) => v.it === 'casa')
    expect(casa.alt?.length).toBeGreaterThan(0)
    l.voci.push(casa, { it: 'cuore', parola: 'lebsen' })
    files['.bookoflore/lingue/l9.json'] = scriviLingua(l)
    render('l9')
    await aspetta(200)
    clic('Dizionario')
    expect(host.querySelectorAll('.lingua-viaggio').length).toBe(0)
    const freccia = (n: number): HTMLButtonElement => host.querySelectorAll<HTMLButtonElement>('.lingua-freccia')[n]
    expect(freccia(0).getAttribute('aria-label')).toBe(`Come è nata «${casa.parola}»`)
    act(() => freccia(0).click())
    expect(freccia(0).textContent).toBe('▾')
    const salvata = (): Voce => leggiLingua(files['.bookoflore/lingue/l9.json'])!.voci[0]
    const viaggio = (): Element => host.querySelector('.lingua-viaggio')!
    const fermata = (nome: string): HTMLButtonElement =>
      [...viaggio().querySelectorAll<HTMLButtonElement>('.vg-fermata')].find((x) => x.querySelector('.vg-nome')?.textContent === nome)!
    // in orizzontale, dalle parole di partenza alla parola del dizionario
    expect(viaggio().querySelector('.vg-f-lingue .vg-partenza')).not.toBeNull()
    expect(viaggio().querySelector('.vg-f-dizionario')!.textContent).toContain(casa.parola)
    // le parole di partenza: per ogni lingua le lettere da prendere
    act(() => fermata('Parole di partenza').click())
    const righe = (): Element[] => [...viaggio().querySelectorAll('.vg-modifica .vg-scelta-riga')]
    expect(righe().length).toBeGreaterThanOrEqual(2)
    // all'inizio solo la prima lettera: due clic sulla stessa tessera
    const tessera = (riga: number, k: number): HTMLButtonElement => righe()[riga].querySelectorAll<HTMLButtonElement>('.vg-tessera')[k]
    act(() => tessera(0, 0).click())
    await aspetta(300)
    act(() => tessera(0, 0).click())
    await aspetta(500)
    let v = salvata()
    expect(v.scelta!.pezzi[0]).toMatchObject({ da: 1, a: 1 })
    expect(v.origine).toContain('(fatta a mano)')
    expect(v.parola).toBe(motore.componi(casa.fonti!, v.scelta!)!.parola)
    expect(viaggio().querySelector('.vg-f-dizionario')!.textContent).toContain(v.parola)
    expect(host.textContent).toContain('fatta a mano')
    // unione così come sono, poi tolta l'ultima lettera
    act(() => fermata('Unione').click())
    const semplice = [...viaggio().querySelectorAll('.vg-opzione')].find((x) => x.textContent?.includes('Attaccati'))!
    act(() => semplice.querySelector('input')!.click())
    await aspetta(500)
    v = salvata()
    expect(v.scelta!.unione).toBe('semplice')
    const piena = v.parola
    const tessereTaglio = (): HTMLButtonElement[] => [...viaggio().querySelectorAll<HTMLButtonElement>('[aria-label^="Lettere da togliere"] .vg-tessera')]
    const ultima = tessereTaglio().length - 1
    act(() => tessereTaglio()[ultima].click())
    await aspetta(300)
    act(() => tessereTaglio()[ultima].click())
    await aspetta(500)
    v = salvata()
    expect(v.parola).toBe(piena.slice(0, -1))
    expect(viaggio().querySelector('.vg-f-taglio')).not.toBeNull()
    // torna automatica: la parola di prima, senza le scelte
    clic('Torna automatica')
    await aspetta(500)
    v = salvata()
    expect(v.parola).toBe(casa.parola)
    expect(v.scelta).toBeUndefined()
    // un'alternativa: diventa la parola, la vecchia va fra le alternative
    const alt = viaggio().querySelector<HTMLButtonElement>('.lingua-alternative button:not([disabled])')!
    const nuova = alt.textContent!
    act(() => alt.click())
    await aspetta(500)
    expect(salvata().parola).toBe(nuova)
    expect(salvata().alt!.map((a) => a.parola)).toContain(casa.parola)
    // rifai: con le stesse regole torna la prima fusione
    clic('Rifai')
    await aspetta(500)
    expect(salvata().parola).toBe(casa.parola)
    // una parola scritta a mano: niente da cambiare, lo dice
    act(() => freccia(1).click())
    const seconda = host.querySelectorAll('.lingua-viaggio')[1]
    act(() => seconda.querySelector<HTMLButtonElement>('.vg-fermata')!.click())
    expect(seconda.textContent).toContain('Scritta a mano')
    expect(seconda.querySelector('.vg-modifica')).toBeNull()
    act(() => freccia(0).click())
    expect(host.querySelectorAll('.lingua-viaggio').length).toBe(1)
  })

  it('lingua nuova automatica: anteprima della proposta, poi si crea', async () => {
    render('l3')
    await aspetta()
    clic('Automatica')
    await aspetta(300)
    expect(host.textContent).toContain('Lingue di partenza')
    expect(host.textContent).toContain('Suoni')
    expect(host.querySelectorAll('.lingua-nuova-esempi li').length).toBeGreaterThan(5)
    const prima = host.querySelector('.lingua-nuova-spiega')!.textContent
    clic('Altra proposta')
    await aspetta(100)
    expect(host.querySelector('.lingua-nuova-spiega')!.textContent).not.toBe(prima)
    // finché non si crea, nessun file
    expect(files['.bookoflore/lingue/l3.json']).toBeUndefined()
    clic('Crea la lingua')
    await aspetta(500)
    const l = leggiLingua(files['.bookoflore/lingue/l3.json'])!
    expect(l.modo).toBe('automatica')
    expect(l.fusione!.nascita).toBeTruthy()
    expect(host.textContent).toContain('Forgia')
  })

  it('lingua figlia: la madre dal campo «Lingue da cui deriva», le parole nascono prima nella madre', async () => {
    const madre = nuovaLingua('automatica')
    madre.voci.push({ it: 'cuore', parola: 'lebsen' })
    files['.bookoflore/lingue/m1.json'] = scriviLingua(madre)
    vault.load({
      root: `C:/mondo${++mondo}`,
      folders: ['Lingue'],
      files: [
        { path: 'Lingue/Antico.md', text: '---\nid: m1\ntipo: lingue\n---\n', mtime: 1 },
        { path: 'Lingue/Nuovo.md', text: '---\nid: f1\ntipo: lingue\npredecessori:\n  - "[[Antico]]"\n---\n', mtime: 1 }
      ]
    } as unknown as Parameters<typeof vault.load>[0])
    render('f1')
    await aspetta()
    clic('Automatica')
    await aspetta(300)
    expect(host.querySelector<HTMLSelectElement>('.lingua-nuova select')!.value).toBe('m1')
    expect(host.textContent).toContain('Cambi di suono')
    expect(host.textContent).toContain('Madre + cambi di suono')
    clic('Crea la lingua')
    await aspetta(500)
    const f = leggiLingua(files['.bookoflore/lingue/f1.json'])!
    expect(f.fusione!.derivata?.modo).toBe('suono')
    expect(f.sorgenti!.find((x) => x.codice === f.fusione!.derivata!.codice)?.lingua).toBe('m1')
    // tradurre «acqua»: la parola nasce prima nella madre, poi nella figlia
    clic('Traduci')
    scrivi(host.querySelector('textarea')!, 'cuore acqua')
    clic('Genera tutte')
    await aspetta(600)
    expect(host.querySelector('.lingua-uscita')!.textContent).not.toContain('[')
    expect(leggiLingua(files['.bookoflore/lingue/m1.json'])!.voci.some((v) => v.it.split('|').includes('acqua'))).toBe(true)
    const figlia = leggiLingua(files['.bookoflore/lingue/f1.json'])!
    expect(figlia.voci.find((v) => v.it === 'cuore')?.origine).toMatch(/lebsen con i cambi di suono/)
  })
})
