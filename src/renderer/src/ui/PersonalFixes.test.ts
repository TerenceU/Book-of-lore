// @vitest-environment happy-dom
// La finestra delle correzioni personali: si scrive nei campi come farebbe l'utente e si guarda cosa viene salvato.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getEditorPrefs, setEditorPrefs } from '../editorPrefs'
import { PersonalFixPicker, PersonalFixesEditor } from './PersonalFixes'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeEach(() => {
  setEditorPrefs({ personali: 'lorna → Lorna' })
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  document.body.innerHTML = ''
})

/** Scrive in un campo come la tastiera (React ascolta l'evento input). */
function type(input: HTMLInputElement, text: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const inputs = (): HTMLInputElement[] => [...host.querySelectorAll<HTMLInputElement>('.pfix-row input')]
const click = (el: Element): void => act(() => (el as HTMLElement).click())

describe('tasto destro › Aggiungi alle correzioni', () => {
  const pickerInput = (): HTMLInputElement => document.querySelector<HTMLInputElement>('.modal-input')!
  const options = (): string[] => [...document.querySelectorAll('.pfix-pick button')].map((b) => b.textContent!.trim())
  const key = (k: string): void => act(() => void pickerInput().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })))

  it('cerca una parola giusta che c’è già e ci mette sotto la sbagliata', () => {
    setEditorPrefs({ personali: 'pavonr → Pavonir\nlorna → Lorna' })
    let got: string | null | undefined
    act(() => root.render(createElement(PersonalFixPicker, { wrong: 'pavnoir', suggestions: ['pavone'], onDone: (r: string | null) => (got = r) })))
    // senza ricerca: quelle che ci sono, poi i suggerimenti del dizionario
    expect(options()).toEqual(['Pavonir ← pavonr', 'Lorna ← lorna', '+ Crea «pavone» dal dizionario'])
    type(pickerInput(), 'pav')
    expect(options()).toEqual(['+ Crea «pav»', 'Pavonir ← pavonr'])
    key('ArrowDown')
    key('Enter')
    expect(got).toBe('Pavonir')
    expect(getEditorPrefs().personali).toBe('pavonr → Pavonir\npavnoir → Pavonir\nlorna → Lorna')
  })

  it('o ne crea una nuova', () => {
    let got: string | null | undefined
    act(() => root.render(createElement(PersonalFixPicker, { wrong: 'finm', suggestions: [], onDone: (r: string | null) => (got = r) })))
    type(pickerInput(), 'Finn')
    key('Enter')
    expect(got).toBe('Finn')
    expect(getEditorPrefs().personali).toBe('lorna → Lorna\nfinm → Finn')
  })
})

describe('correzioni personali: una parola giusta, tanti modi sbagliati', () => {
  it('tasto destro su una parola giusta: in cima, col fuoco su un modo sbagliato nuovo', () => {
    act(() => root.render(createElement(PersonalFixesEditor, { start: { word: 'Pavonir', wrong: false } })))
    const [right, wrong] = inputs()
    expect(right.value).toBe('Pavonir')
    expect(document.activeElement).toBe(wrong)
    type(wrong, 'pavonr')
    click(host.querySelector('.pfix-add')!)
    type(inputs()[2], 'pavnoir')
    expect(getEditorPrefs().personali).toBe('pavonr → Pavonir\npavnoir → Pavonir\nlorna → Lorna')
  })

  it('tasto destro su una parola sbagliata: si scrive la giusta', () => {
    act(() => root.render(createElement(PersonalFixesEditor, { start: { word: 'finm', wrong: true } })))
    const [right, wrong] = inputs()
    expect(wrong.value).toBe('finm')
    expect(document.activeElement).toBe(right)
    type(right, 'Finn')
    expect(getEditorPrefs().personali).toBe('finm → Finn\nlorna → Lorna')
  })

  it('una sbagliata già salvata apre il suo gruppo; togli e nuova parola', () => {
    setEditorPrefs({ personali: 'pavonr → Pavonir\npavnoir → Pavonir' })
    act(() => root.render(createElement(PersonalFixesEditor, { start: { word: 'pavnoir', wrong: true } })))
    expect(inputs().map((i) => i.value)).toEqual(['Pavonir', 'pavonr', 'pavnoir'])
    click(host.querySelectorAll('.pfix-del')[0])
    expect(getEditorPrefs().personali).toBe('pavnoir → Pavonir')
    click([...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Nuova parola'))!)
    const [w, f] = inputs()
    type(w, 'Lorna')
    type(f, 'lorna')
    expect(getEditorPrefs().personali).toBe('lorna → Lorna\npavnoir → Pavonir')
    click(host.querySelector('.pfix-remove')!)
    expect(getEditorPrefs().personali).toBe('pavnoir → Pavonir')
  })
})
