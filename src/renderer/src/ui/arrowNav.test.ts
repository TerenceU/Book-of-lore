// @vitest-environment happy-dom
// Le frecce nell'elenco a sinistra e nelle Opzioni, su una pagina finta disegnata come l'app.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { isTyping, settingsKeys, sideTabsKeys } from './arrowNav'
import { msTreeKeys } from './ManuscriptView'

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

/** happy-dom non impagina: ogni elemento finge di avere una casella. */
function layout(): void {
  for (const el of document.querySelectorAll<HTMLElement>('*')) el.getClientRects = () => [{}] as unknown as DOMRectList
}

/** Preme un tasto su `box` (come React: currentTarget è il contenitore col gestore). */
function press(handler: (e: React.KeyboardEvent<HTMLElement>) => void, box: HTMLElement, key: string): boolean {
  let stopped = false
  handler({ key, currentTarget: box, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, preventDefault: () => (stopped = true) } as never)
  return stopped
}
const focused = (): string => (document.activeElement as HTMLElement).id

/** L'elenco del manoscritto: linguette, Panoramica, un libro chiuso, pulsanti in fondo. */
function sidebar(): { tabs: HTMLElement; mst: HTMLElement; chosen: string[] } {
  document.body.innerHTML = `
    <nav class="sidebar">
      <div class="side-tabs" role="tablist">
        <button id="mondo" role="tab" aria-selected="false">Mondo</button>
        <button id="ms" role="tab" aria-selected="true">Manoscritto</button>
      </div>
      <div class="mst">
        <button class="mst-overview" id="pano">Panoramica</button>
        <ul class="mst-list"><li class="mst-group"><div class="mst-line"><button class="mst-row" id="libro" data-path="M/L" aria-expanded="false">Libro</button></div></li></ul>
        <div class="mst-foot"><button id="nuovo">+ Libro</button><button id="importa">Importa…</button></div>
      </div>
    </nav>`
  const chosen: string[] = []
  for (const t of document.querySelectorAll<HTMLElement>('[role=tab]')) t.addEventListener('click', () => chosen.push(t.id))
  return { tabs: document.querySelector('.side-tabs')!, mst: document.querySelector('.mst')!, chosen }
}

describe('elenco a sinistra', () => {
  it('sulle linguette: sinistra/destra cambiano Mondo e Manoscritto', () => {
    const { tabs, chosen } = sidebar()
    document.getElementById('ms')!.focus()
    press(sideTabsKeys, tabs, 'ArrowLeft')
    expect(focused()).toBe('mondo')
    expect(chosen).toEqual(['mondo'])
    // già in cima a sinistra: non succede niente
    press(sideTabsKeys, tabs, 'ArrowLeft')
    expect(chosen).toEqual(['mondo'])
    press(sideTabsKeys, tabs, 'ArrowRight')
    expect(focused()).toBe('ms')
  })

  it('giù o Invio portano nell\'elenco', () => {
    vi.useFakeTimers()
    const { tabs } = sidebar()
    document.getElementById('ms')!.focus()
    expect(press(sideTabsKeys, tabs, 'ArrowDown')).toBe(true)
    vi.runAllTimers()
    expect(focused()).toBe('pano')
    document.getElementById('ms')!.focus()
    press(sideTabsKeys, tabs, 'Enter')
    vi.runAllTimers()
    expect(focused()).toBe('pano')
  })

  it('su dalla prima riga torna alle linguette; giù dall\'ultima va a «+ Libro» e poi «Importa»', () => {
    const { mst } = sidebar()
    document.getElementById('pano')!.focus()
    press(msTreeKeys, mst, 'ArrowUp')
    expect(focused()).toBe('ms')
    document.getElementById('libro')!.focus()
    press(msTreeKeys, mst, 'ArrowDown')
    expect(focused()).toBe('nuovo')
    press(msTreeKeys, mst, 'ArrowRight')
    expect(focused()).toBe('importa')
    press(msTreeKeys, mst, 'ArrowLeft')
    expect(focused()).toBe('nuovo')
    press(msTreeKeys, mst, 'ArrowUp')
    expect(focused()).toBe('libro')
  })
})

/** La finestra Opzioni: sezioni a sinistra, campi a destra, «Chiudi» in fondo. */
function settings(): { box: HTMLElement; opened: string[] } {
  document.body.innerHTML = `
    <div class="settings-keys">
      <div class="settings">
        <nav class="settings-nav"><button id="info" class="active">Informazioni</button><button id="ms">Manoscritto</button></nav>
        <div class="settings-body"><input type="checkbox" id="spunta"><input type="text" id="testo"><button id="prova">Prova</button></div>
      </div>
      <div class="modal-buttons"><button id="chiudi">Chiudi</button></div>
    </div>`
  layout()
  const opened: string[] = []
  for (const b of document.querySelectorAll<HTMLElement>('.settings-nav button')) b.addEventListener('click', () => opened.push(b.id))
  return { box: document.querySelector('.settings-keys')!, opened }
}

describe('Opzioni', () => {
  it('su e giù tra le sezioni le apre; dall\'ultima si va a «Chiudi»', () => {
    const { box, opened } = settings()
    document.getElementById('info')!.focus()
    press(settingsKeys, box, 'ArrowDown')
    expect(focused()).toBe('ms')
    expect(opened).toEqual(['ms'])
    press(settingsKeys, box, 'ArrowDown')
    expect(focused()).toBe('chiudi')
  })

  it('destra entra nella sezione, su e giù tra i campi, sinistra torna alle sezioni', () => {
    vi.useFakeTimers()
    const { box } = settings()
    document.getElementById('info')!.focus()
    press(settingsKeys, box, 'ArrowRight')
    vi.runAllTimers()
    expect(focused()).toBe('spunta')
    press(settingsKeys, box, 'ArrowDown')
    expect(focused()).toBe('testo')
    press(settingsKeys, box, 'ArrowLeft')
    // nel campo di testo le frecce restano del campo
    expect(focused()).toBe('testo')
    document.getElementById('prova')!.focus()
    press(settingsKeys, box, 'ArrowDown')
    expect(focused()).toBe('chiudi')
    press(settingsKeys, box, 'ArrowUp')
    expect(focused()).toBe('prova')
    press(settingsKeys, box, 'ArrowLeft')
    expect(focused()).toBe('info')
  })

  it('Invio spunta una casella', () => {
    const { box } = settings()
    const cb = document.getElementById('spunta') as HTMLInputElement
    cb.focus()
    press(settingsKeys, box, 'Enter')
    expect(cb.checked).toBe(true)
  })

  it('cosa conta come campo dove si scrive', () => {
    const t = document.createElement('input')
    const c = document.createElement('input')
    c.type = 'checkbox'
    expect([isTyping(t), isTyping(c), isTyping(document.createElement('select')), isTyping(document.createElement('button'))]).toEqual([true, false, true, false])
  })
})
