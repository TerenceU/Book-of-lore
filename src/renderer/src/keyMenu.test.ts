// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { openMenuAtFocus } from './keyMenu'

afterEach(() => {
  document.body.innerHTML = ''
})

describe('Ctrl+. apre il menu del tasto destro', () => {
  it("lo manda all'elemento col fuoco, e sale ai contenitori come un tasto destro vero", () => {
    document.body.innerHTML = '<div id="row"><button id="b">Scena</button></div>'
    const got: string[] = []
    document.getElementById('row')!.addEventListener('contextmenu', (e) => {
      got.push((e.target as HTMLElement).id)
      e.preventDefault()
    })
    document.getElementById('b')!.focus()
    expect(openMenuAtFocus()).toBe(true)
    expect(got).toEqual(['b'])
  })

  it('niente se nessuno ha il fuoco o se si è già nel menu', () => {
    expect(openMenuAtFocus()).toBe(false)
    document.body.innerHTML = '<div class="context-menu"><button id="m">Voce</button></div>'
    document.getElementById('m')!.focus()
    expect(openMenuAtFocus()).toBe(false)
  })
})
