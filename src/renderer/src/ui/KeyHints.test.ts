// @vitest-environment happy-dom
// L'aiuto delle scorciatoie: tenendo premuto Ctrl compaiono le etichette sui pulsanti.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HINT_DELAY, KeyHints } from './KeyHints'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = '<button data-shortcut="I">C</button><button data-shortcut="⇧8" data-shortcut-shift>•</button>'
  // happy-dom non impagina: ogni pulsante ha una sua casella
  for (const [i, b] of [...document.querySelectorAll('button')].entries())
    b.getBoundingClientRect = () => ({ left: i * 40, top: 0, right: i * 40 + 30, bottom: 30, width: 30, height: 30, x: i * 40, y: 0, toJSON: () => ({}) })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  act(() => root.render(createElement(KeyHints)))
})
afterEach(() => {
  act(() => root.unmount())
  vi.useRealTimers()
  document.body.innerHTML = ''
})

const key = (type: 'keydown' | 'keyup', k: string, mods: KeyboardEventInit = {}): void =>
  act(() => {
    window.dispatchEvent(new KeyboardEvent(type, { key: k, ...mods }))
  })
const badges = (): string[] => [...document.querySelectorAll('.key-badge')].map((b) => b.textContent ?? '')

describe('aiuto scorciatoie', () => {
  it('compare tenendo Ctrl e sparisce lasciandolo', () => {
    key('keydown', 'Control', { ctrlKey: true })
    expect(badges()).toEqual([])
    act(() => vi.advanceTimersByTime(HINT_DELAY + 10))
    expect(badges()).toEqual(['I', '⇧8'])
    expect(document.querySelector('.key-legend')).not.toBeNull()
    key('keyup', 'Control')
    expect(badges()).toEqual([])
  })

  it('una combinazione veloce (Ctrl+I) non lo fa comparire', () => {
    key('keydown', 'Control', { ctrlKey: true })
    key('keydown', 'i', { ctrlKey: true })
    act(() => vi.advanceTimersByTime(HINT_DELAY + 10))
    expect(badges()).toEqual([])
  })

  it('con Maiusc si mettono in risalto quelle con Maiusc', () => {
    key('keydown', 'Control', { ctrlKey: true })
    act(() => vi.advanceTimersByTime(HINT_DELAY + 10))
    key('keydown', 'Shift', { ctrlKey: true, shiftKey: true })
    const dim = [...document.querySelectorAll('.key-badge')].map((b) => b.classList.contains('dim'))
    expect(dim).toEqual([true, false])
  })
})
