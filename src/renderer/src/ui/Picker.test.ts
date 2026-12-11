// @vitest-environment happy-dom
// Menu di scelta dell'app: con più scelte resta aperto a ogni spunta; la ricerca mette prima le parole che cominciano così.
import { act, createElement, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MultiPicker, filterOptions } from './Picker'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>
let last: string[] = []

beforeEach(() => {
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

function Prova(): React.JSX.Element {
  const [v, setV] = useState<string[]>([])
  last = v
  return createElement(MultiPicker, { values: v, options: ['casa', 'cane', 'pane', 'arcano'], onChange: setV, allowNew: true })
}
const click = (el: Element): void => act(() => (el as HTMLElement).click())
const pop = (): HTMLElement | null => document.querySelector('.picker-pop')

describe('MultiPicker', () => {
  it('si spunta più volte senza chiudersi, e si chiude solo con Fatto', () => {
    act(() => root.render(createElement(Prova)))
    click(host.querySelector('.picker-open')!)
    expect(pop()).toBeTruthy()
    const boxes = (): HTMLInputElement[] => [...pop()!.querySelectorAll<HTMLInputElement>('input[type=checkbox]')]
    click(boxes()[0])
    click(boxes()[2])
    expect(pop()).toBeTruthy()
    expect(last).toEqual(['casa', 'pane'])
    click(boxes()[0])
    expect(last).toEqual(['pane'])
    click([...pop()!.querySelectorAll('button')].find((b) => b.textContent === 'Fatto')!)
    expect(pop()).toBeNull()
    expect(host.querySelector('.picker-tag')!.textContent).toContain('pane')
  })
})

describe('filterOptions', () => {
  it('prima quelle che cominciano così, senza badare agli accenti', () => {
    expect(filterOptions(['arcano', 'cane', 'càrro'], 'ca')).toEqual(['cane', 'càrro', 'arcano'])
  })
})
