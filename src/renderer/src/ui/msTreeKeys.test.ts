// @vitest-environment happy-dom
// Le frecce nell'elenco del manoscritto: si muovono tra le righe invece di far scorrere l'elenco.
import { afterEach, describe, expect, it } from 'vitest'
import { msTreeKeys } from './ManuscriptView'

afterEach(() => {
  document.body.innerHTML = ''
})

/** Un libro aperto con un capitolo aperto con due scene, come lo disegna ManuscriptTree. */
function build(): HTMLElement {
  document.body.innerHTML = `
    <div class="mst">
      <button class="mst-overview">Panoramica</button>
      <ul class="mst-list">
        <li class="mst-group"><div class="mst-line"><button class="mst-row" id="libro" data-path="M/Libro" aria-expanded="true">Libro</button></div>
          <ul>
            <li class="mst-group"><div class="mst-line"><button class="mst-row" id="cap" data-path="M/Libro/Cap" aria-expanded="true">Cap</button></div>
              <ul>
                <li><button class="mst-row scene" id="s1">Scena 1</button></li>
                <li><button class="mst-row scene" id="s2">Scena 2</button></li>
              </ul>
            </li>
          </ul>
        </li>
      </ul>
    </div>`
  return document.querySelector<HTMLElement>('.mst')!
}

/** Preme un tasto sull'elenco; dice se lo scorrimento è stato fermato. */
function press(box: HTMLElement, key: string): boolean {
  let stopped = false
  msTreeKeys({ key, currentTarget: box, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false, preventDefault: () => (stopped = true) } as never)
  return stopped
}
const focused = (): string => (document.activeElement as HTMLElement).id || (document.activeElement as HTMLElement).className

describe('frecce nell\'elenco del manoscritto', () => {
  it('su e giù tra le righe, Home e Fine', () => {
    const box = build()
    document.getElementById('libro')!.focus()
    expect(press(box, 'ArrowDown')).toBe(true)
    expect(focused()).toBe('cap')
    press(box, 'ArrowDown')
    press(box, 'ArrowDown')
    expect(focused()).toBe('s2')
    press(box, 'ArrowUp')
    expect(focused()).toBe('s1')
    press(box, 'Home')
    expect(focused()).toBe('mst-overview')
    press(box, 'End')
    expect(focused()).toBe('s2')
  })

  it('sinistra da una scena torna al suo capitolo, destra su un gruppo aperto entra', () => {
    const box = build()
    document.getElementById('s2')!.focus()
    press(box, 'ArrowLeft')
    expect(focused()).toBe('cap')
    press(box, 'ArrowRight')
    expect(focused()).toBe('s1')
  })

  it('fuori dall\'elenco non fa niente', () => {
    const box = build()
    expect(press(box, 'ArrowDown')).toBe(false)
  })
})
