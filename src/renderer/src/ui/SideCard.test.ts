// @vitest-environment happy-dom
// La scheda accanto all'elenco: compare fermandosi col mouse su una riga, cambia passando a un'altra, si chiude uscendo.
import { act, createElement, createRef } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { vault } from '../store'
import { SideCard } from './SideCard'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let nav: HTMLElement
const opened: string[] = []

beforeAll(() => {
  ;(window as unknown as { lore: unknown }).lore = { platform: 'win32', readSetting: async () => null }
  vault.load({
    root: 'C:/mondo',
    folders: ['Luoghi', 'Personaggi'],
    files: [
      { path: 'Luoghi/Harrowgate.md', text: '---\ntipo: luoghi\ntags: [città]\n---\n## Storia\n\nCittà mercantile cinta da mura.\n', mtime: 0 },
      { path: 'Personaggi/Lorna.md', text: '---\ntipo: personaggi\n---\nLadra.\n', mtime: 0 }
    ]
  } as Parameters<typeof vault.load>[0])
})

beforeEach(() => {
  vi.useFakeTimers()
  host = document.createElement('div')
  document.body.appendChild(host)
  nav = document.createElement('nav')
  nav.innerHTML = '<div class="tree-row" data-note="Luoghi/Harrowgate.md">Harrowgate</div><div class="tree-row" data-note="Personaggi/Lorna.md">Lorna</div><div class="tree-row">Cartella</div>'
  document.body.appendChild(nav)
  root = createRoot(host)
  const ref = createRef<HTMLElement>()
  ;(ref as { current: HTMLElement }).current = nav
  act(() => root.render(createElement(SideCard, { container: ref, onOpen: (p: string) => void opened.push(p) })))
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
  vi.useRealTimers()
})

const rows = (): HTMLElement[] => [...nav.querySelectorAll<HTMLElement>('.tree-row')]
const over = (el: Element): void => act(() => void el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
const wait = (ms: number): void => act(() => void vi.advanceTimersByTime(ms))
const card = (): HTMLElement | null => document.querySelector('.hover-card')

describe("scheda accanto all'elenco", () => {
  it('compare dopo un attimo col mouse fermo, con anteprima e pulsante Apri', () => {
    over(rows()[0])
    expect(card()).toBeNull()
    wait(400)
    expect(card()?.querySelector('.hc-title')?.textContent).toBe('Harrowgate')
    expect(card()?.querySelector('.hc-text')?.textContent).toBe('Città mercantile cinta da mura.')
    expect(card()?.querySelector('.hc-tags')?.textContent).toBe('#città')
    act(() => card()!.querySelector<HTMLButtonElement>('.hc-actions button')!.click())
    expect(opened).toEqual(['Luoghi/Harrowgate.md'])
    expect(card()).toBeNull()
  })

  it('passa a un\u2019altra riga e si chiude su una riga senza scheda', () => {
    over(rows()[0])
    wait(400)
    over(rows()[1])
    wait(200)
    expect(card()?.querySelector('.hc-title')?.textContent).toBe('Lorna')
    over(rows()[2])
    wait(300)
    expect(card()).toBeNull()
  })

  it('resta aperta se il mouse va sulla scheda', () => {
    over(rows()[0])
    wait(400)
    act(() => void nav.dispatchEvent(new MouseEvent('mouseleave')))
    act(() => void card()!.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    wait(500)
    expect(card()).not.toBeNull()
  })
})
