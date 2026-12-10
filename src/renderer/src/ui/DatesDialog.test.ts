// @vitest-environment happy-dom
// La finestra che si apre rilasciando una scheda su un'era: chiede le due date del tipo e, se manca l'era, la aggiunge.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { vault } from '../store'
import { DatesDialog } from './DatesDialog'
import { datedNoteOf } from './TimelineView'
import { DialogProvider } from './dialogs'
import type { Calendar } from '@shared/calendar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const cal: Calendar = { ere: [{ numero: 4, nome: 'Era del Sale' }], mesi: [{ nome: 'Gero', giorni: 30 }] }
let host: HTMLDivElement
let root: ReturnType<typeof createRoot>

beforeAll(() => {
  ;(window as unknown as { lore: unknown }).lore = { platform: 'win32', readSetting: async () => null, create: async (rel: string) => rel }
  vault.load({
    root: 'C:/mondo',
    folders: ['Personaggi', 'Personaggi/Animali', 'Libri', 'Libri/Libro 1', 'Libri/Libro 2'],
    files: [
      { path: 'Personaggi/Lorna.md', text: '---\ntipo: personaggi\n---\nLadra.\n', mtime: 0 },
      { path: 'Libri/Libro 1/Libro 1.md', text: '---\nordine: 1\n---\n', mtime: 0 }
    ]
  } as Parameters<typeof vault.load>[0])
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

const type = (input: HTMLInputElement, value: string): void => {
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
  set.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('date di una scheda rilasciata sulla linea del tempo', () => {
  it('chiede Nascita e Morte e salva gli anni nell’era di rilascio', async () => {
    const save = vi.spyOn(vault, 'save').mockResolvedValue(undefined as never)
    const onClose = vi.fn()
    const onSaved = vi.fn()
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    const note = vault.notes.get('Personaggi/Lorna.md')!
    act(() =>
      root.render(createElement(DialogProvider, null, createElement(DatesDialog, { note, era: 4, cal, onClose, onSaved })))
    )
    expect(host.textContent).toContain('Nascita')
    expect(host.textContent).toContain('Morte')
    const [birth, death] = [...host.querySelectorAll<HTMLInputElement>('.dates-field input')]
    act(() => type(birth, '1441'))
    act(() => type(death, '3 Gero 1502'))
    expect(host.textContent).toContain('Era del Sale')
    await act(async () => {
      host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    expect(onClose).toHaveBeenCalled()
    const fm = save.mock.calls[0][1] as Record<string, unknown>
    expect(Object.values(fm)).toEqual(expect.arrayContaining(['1441, Era 4', '3 Gero 1502, Era 4']))
    expect(onSaved).toHaveBeenCalledWith('Personaggi/Lorna.md', expect.any(String))
  })

  it('una data non compresa blocca il salvataggio', () => {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
    const note = vault.notes.get('Personaggi/Lorna.md')!
    act(() =>
      root.render(createElement(DialogProvider, null, createElement(DatesDialog, { note, era: 4, cal, onClose: () => {}, onSaved: () => {} })))
    )
    const [birth] = [...host.querySelectorAll<HTMLInputElement>('.dates-field input')]
    act(() => type(birth, 'boh'))
    expect(host.textContent).toContain('data non compresa')
    expect(host.querySelector<HTMLButtonElement>('button.primary')!.disabled).toBe(true)
  })
})

describe('cosa entra nella linea del tempo trascinando dall’elenco', () => {
  it('un libro vale per la sua nota cartella, creata se manca', async () => {
    expect(await datedNoteOf({ path: 'Libri/Libro 1', kind: 'folder' })).toBe('Libri/Libro 1/Libro 1.md')
    const made = await datedNoteOf({ path: 'Libri/Libro 2', kind: 'folder' })
    expect(made).toBe('Libri/Libro 2/Libro 2.md')
    expect(vault.notes.get(made!)?.type?.id).toBe('capitoli')
  })
  it('le altre cartelle no, le schede sì', async () => {
    expect(await datedNoteOf({ path: 'Personaggi/Animali', kind: 'folder' })).toBeNull()
    expect(await datedNoteOf({ path: 'Personaggi/Lorna.md', kind: 'note' })).toBe('Personaggi/Lorna.md')
  })
})
