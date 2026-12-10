// @vitest-environment happy-dom
// I pulsanti a schermo si premono con la loro scorciatoia.
import { afterEach, describe, expect, it } from 'vitest'
import { BUTTON_SHORTCUTS, EDITOR_SHORTCUTS, APP_SHORTCUTS, buttonAttrs, comboText, matches, pressShortcutButton } from './shortcuts'

afterEach(() => {
  document.body.innerHTML = ''
})

/** Un pulsante visibile segnato con la scorciatoia `s`; conta i clic. */
function button(s: (typeof BUTTON_SHORTCUTS)[keyof typeof BUTTON_SHORTCUTS], parent: HTMLElement = document.body): { el: HTMLButtonElement; clicks: () => number } {
  const el = document.createElement('button')
  for (const [k, v] of Object.entries(buttonAttrs(s))) el.setAttribute(k, v)
  el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 40, bottom: 20, width: 40, height: 20, x: 0, y: 0, toJSON: () => ({}) })
  let n = 0
  el.addEventListener('click', () => n++)
  parent.appendChild(el)
  return { el, clicks: () => n }
}
const key = (key: string, mods: KeyboardEventInit = {}): KeyboardEvent => new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true, ...mods })

describe('pulsanti con scorciatoia', () => {
  it('Ctrl+N preme «+ Libro»', () => {
    const b = button(BUTTON_SHORTCUTS.newBook)
    const e = key('n')
    expect(pressShortcutButton(e)).toBe(true)
    expect(b.clicks()).toBe(1)
    expect(e.defaultPrevented).toBe(true)
  })

  it('Ctrl+Maiusc+O (Colemak: la O sta sul tasto ; ) preme Obiettivo', () => {
    const goal = button(BUTTON_SHORTCUTS.goal)
    pressShortcutButton(key('O', { code: 'Semicolon', shiftKey: true }))
    expect(goal.clicks()).toBe(1)
  })

  it('niente pulsante a schermo: il tasto passa oltre', () => {
    const e = key('n')
    expect(pressShortcutButton(e)).toBe(false)
    expect(e.defaultPrevented).toBe(false)
  })

  it('pulsante disattivato o nascosto: non si preme', () => {
    const b = button(BUTTON_SHORTCUTS.newBook)
    b.el.disabled = true
    expect(pressShortcutButton(key('n'))).toBe(false)
    b.el.disabled = false
    b.el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) })
    expect(pressShortcutButton(key('n'))).toBe(false)
  })

  it('con una finestra aperta valgono solo i suoi pulsanti', () => {
    const fuori = button(BUTTON_SHORTCUTS.options)
    const modal = document.createElement('div')
    modal.className = 'modal-back'
    document.body.appendChild(modal)
    expect(pressShortcutButton(key(','))).toBe(false)
    const dentro = button(BUTTON_SHORTCUTS.options, modal)
    pressShortcutButton(key(','))
    expect([fuori.clicks(), dentro.clicks()]).toEqual([0, 1])
  })

  it('un campo riceve il cursore', () => {
    const input = document.createElement('select')
    for (const [k, v] of Object.entries(buttonAttrs(BUTTON_SHORTCUTS.status))) input.setAttribute(k, v)
    input.getBoundingClientRect = () => ({ left: 0, top: 0, right: 40, bottom: 20, width: 40, height: 20, x: 0, y: 0, toJSON: () => ({}) })
    document.body.appendChild(input)
    pressShortcutButton(key('E', { shiftKey: true }))
    expect(document.activeElement).toBe(input)
  })
})

describe('tabella delle scorciatoie', () => {
  it('nessuna combinazione usata due volte', () => {
    const all = [...Object.values(EDITOR_SHORTCUTS), ...Object.values(APP_SHORTCUTS), ...Object.values(BUTTON_SHORTCUTS)].map((s) => comboText(s.combo))
    expect(all.filter((x, i) => all.indexOf(x) !== i)).toEqual([])
  })

  it('Ctrl+Alt (AltGr) non è Ctrl', () => {
    expect(matches(key('€', { code: 'KeyE', altKey: true }), BUTTON_SHORTCUTS.toggleList.combo)).toBe(false)
  })
})

describe('ogni tastiera', () => {
  const ctrl = (key: string, code: string, mods: KeyboardEventInit = {}): KeyboardEvent => new KeyboardEvent('keydown', { key, code, ctrlKey: true, ...mods })
  const italic = EDITOR_SHORTCUTS.italic.combo

  it('lettere: conta la lettera scritta (italiana, Colemak, AZERTY)', () => {
    expect(matches(ctrl('i', 'KeyI'), italic)).toBe(true) // italiana
    expect(matches(ctrl('i', 'KeyL'), italic)).toBe(true) // Colemak
    expect(matches(ctrl('u', 'KeyI'), italic)).toBe(false) // Colemak: lì c'è la U
    expect(matches(ctrl('q', 'KeyA'), BUTTON_SHORTCUTS.closeWorld.combo)).toBe(false) // AZERTY senza Maiusc
    expect(matches(ctrl('Q', 'KeyA', { shiftKey: true }), BUTTON_SHORTCUTS.closeWorld.combo)).toBe(true)
  })

  it('tastiera russa o greca: conta la posizione', () => {
    expect(matches(ctrl('ш', 'KeyI'), italic)).toBe(true)
    expect(matches(ctrl('ι', 'KeyI'), italic)).toBe(true)
  })

  it('un simbolo al posto di una lettera non fa scattare la lettera', () => {
    // Colemak: il tasto P scrive «;»
    expect(matches(ctrl(';', 'KeyP'), BUTTON_SHORTCUTS.timer.combo)).toBe(false)
    // italiana: Ctrl+ì (tasto «=») non è Ctrl++
    expect(matches(ctrl('ì', 'Equal'), BUTTON_SHORTCUTS.zoomIn.combo)).toBe(false)
  })

  it('numeri: conta la posizione (AZERTY scrive «&» sul tasto 1)', () => {
    expect(matches(ctrl('&', 'Digit1'), EDITOR_SHORTCUTS.h1.combo)).toBe(true)
    expect(matches(ctrl('(', 'Digit8', { shiftKey: true }), EDITOR_SHORTCUTS.bulletList.combo)).toBe(true)
  })

  it('simboli: il carattere scritto, dove sta sta', () => {
    expect(matches(ctrl(',', 'KeyM'), BUTTON_SHORTCUTS.options.combo)).toBe(true) // AZERTY
    expect(matches(ctrl('+', 'BracketRight'), BUTTON_SHORTCUTS.zoomIn.combo)).toBe(true) // italiana
    expect(matches(ctrl('=', 'Equal'), BUTTON_SHORTCUTS.zoomIn.combo)).toBe(true) // Colemak/US
  })

  it('nessuna combinazione Ctrl+Maiusc+numero sui pulsanti (Windows le usa per cambiare tastiera)', () => {
    const bad = Object.values(BUTTON_SHORTCUTS).filter((s) => s.combo.shift && s.combo.code.startsWith('Digit'))
    expect(bad).toEqual([])
  })
})
