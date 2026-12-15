// @vitest-environment happy-dom
// Le preferenze del mondo stanno in .bookoflore/preferenze.json: si scrivono lì, si rileggono,
// e quelle vecchie di localStorage si copiano dentro la prima volta.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { vault } from './store'
import { flushWorldPrefs, getPref, loadWorldPrefs, resetWorldPrefs, setPref } from './worldPrefs'
import { getEditorPrefs, setEditorPrefs } from './editorPrefs'
import { setWritingPrefs, useWritingPrefs } from './writingStore'
import { DialogProvider } from './ui/dialogs'
import { Sidebar } from './ui/Sidebar'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
;(globalThis as { __APP_VERSION__?: string }).__APP_VERSION__ = 'prova'

/** I file del mondo aperto, per mondo: come sul disco. */
let disks: Record<string, Record<string, string>> = {}
/** Il mondo che il processo principale ha aperto (dove finiscono le scritture). */
let open = ''
const FILE = '.bookoflore/preferenze.json'
const disk = (root = open): Record<string, string> => (disks[root] ??= {})
const onDisk = (root = open): Record<string, unknown> | null => (disk(root)[FILE] ? JSON.parse(disk(root)[FILE]) : null)

beforeEach(() => {
  disks = {}
  open = 'C:/mondo-a'
  localStorage.clear()
  resetWorldPrefs()
  ;(window as unknown as { lore: unknown }).lore = {
    readSetting: async (n: string) => {
      const t = disk()[`.bookoflore/${n}.json`]
      return t ? JSON.parse(t) : null
    },
    writeSetting: async (n: string, d: unknown) => void (disk()[`.bookoflore/${n}.json`] = JSON.stringify(d, null, 2) + '\n'),
    readAux: async (p: string) => disk()[p] ?? null,
    writeAux: async (p: string, t: string) => void (disk()[p] = t)
  }
})

/** Apre un mondo come fa l'app: prima il processo principale, poi le preferenze. */
async function apri(root: string): Promise<void> {
  open = root
  vault.load({ root, folders: [], files: [] } as unknown as Parameters<typeof vault.load>[0])
  await loadWorldPrefs(root)
}
/** L'app si chiude e si riapre: in memoria non resta niente. */
async function riapri(root: string): Promise<void> {
  await flushWorldPrefs()
  resetWorldPrefs()
  await apri(root)
}

describe('preferenze del mondo in .bookoflore', () => {
  it('si scrivono in .bookoflore/preferenze.json e si rileggono', async () => {
    await apri('C:/mondo-a')
    setPref('elenco', 'manoscritto')
    setPref('lineaTempoNascosti', ['battaglia'])
    setPref('autore', 'T. U.')
    expect(onDisk()).toBeNull() // la scrittura aspetta un attimo…
    await flushWorldPrefs()
    expect(onDisk()).toMatchObject({ elenco: 'manoscritto', lineaTempoNascosti: ['battaglia'], autore: 'T. U.' })
    await riapri('C:/mondo-a')
    expect(getPref('elenco')).toBe('manoscritto')
    expect(getPref('lineaTempoNascosti')).toEqual(['battaglia'])
    expect(getPref('autore')).toBe('T. U.')
  })

  it('ogni mondo ha le sue', async () => {
    await apri('C:/mondo-a')
    setPref('elencoSegue', true)
    await flushWorldPrefs()
    await apri('C:/mondo-b')
    expect(getPref('elencoSegue')).toBeUndefined()
    expect(onDisk('C:/mondo-b')).toBeNull()
    await apri('C:/mondo-a')
    expect(getPref('elencoSegue')).toBe(true)
  })

  it('cambiando mondo, quello che aspettava non finisce nel mondo nuovo', async () => {
    await apri('C:/mondo-a')
    setPref('autore', 'solo di A')
    await apri('C:/mondo-b')
    setPref('recapiti', 'di B')
    await flushWorldPrefs()
    expect(onDisk('C:/mondo-b')).toEqual({ recapiti: 'di B' })
  })

  it('le preferenze dell\'editor e di scrittura seguono il mondo', async () => {
    await apri('C:/mondo-a')
    setEditorPrefs({ ortografia: false })
    setWritingPrefs({ obiettivo: 1234 })
    await flushWorldPrefs()
    const file = onDisk()!
    expect((file.editor as { ortografia: boolean }).ortografia).toBe(false)
    expect((file.scrittura as { obiettivo: number }).obiettivo).toBe(1234)
    await apri('C:/mondo-b')
    expect(getEditorPrefs().ortografia).toBe(true) // il mondo B ha le sue (quelle di partenza)
    await riapri('C:/mondo-a')
    expect(getEditorPrefs().ortografia).toBe(false)
  })
})

describe('migrazione da localStorage', () => {
  it('la prima volta copia nel file i valori vecchi (del mondo e di tutto il computer)', async () => {
    localStorage.setItem('bol-tabs:C:/mondo-a', JSON.stringify({ main: ['a.md'], side: [], focus: 'main' }))
    localStorage.setItem('bol-tabs:C:/altro', JSON.stringify({ main: ['x.md'] }))
    localStorage.setItem('bol-expanded:C:/mondo-a', JSON.stringify(['Personaggi']))
    localStorage.setItem('bol-ms-chiusi:C:/mondo-a', JSON.stringify(['Libri/Uno']))
    localStorage.setItem('bol-libri-chiesto:C:/mondo-a', '1')
    localStorage.setItem('bol-editor-preferenze', JSON.stringify({ ortografia: false }))
    localStorage.setItem('bol-scrittura-preferenze', JSON.stringify({ x: 1 }))
    localStorage.setItem('bol-esporta', JSON.stringify({ format: 'pdf' }))
    localStorage.setItem('bol-autore', 'Autore')
    localStorage.setItem('bol-recapiti', 'mail')
    localStorage.setItem('bol-elenco', 'manoscritto')
    localStorage.setItem('bol-elenco-segue', '1')
    localStorage.setItem('bol-timeline-hidden', JSON.stringify(['nascita']))
    localStorage.setItem('bol-lingue-autogenera', '1')
    await apri('C:/mondo-a')
    // scritto subito, senza aspettare
    expect(onDisk()).toEqual({
      schede: { main: ['a.md'], side: [], focus: 'main' },
      elencoAperti: ['Personaggi'],
      manoscrittoChiusi: ['Libri/Uno'],
      libriChiesto: true,
      editor: { ortografia: false },
      scrittura: { x: 1 },
      esporta: { format: 'pdf' },
      autore: 'Autore',
      recapiti: 'mail',
      elenco: 'manoscritto',
      elencoSegue: true,
      lineaTempoNascosti: ['nascita'],
      lingueAutogenera: true
    })
    expect(getEditorPrefs().ortografia).toBe(false)
    // localStorage non si tocca
    expect(localStorage.getItem('bol-autore')).toBe('Autore')
  })

  it('non sovrascrive quello che il file ha già', async () => {
    disk('C:/mondo-a')[FILE] = JSON.stringify({ autore: 'dal file', elenco: 'mondo' })
    localStorage.setItem('bol-autore', 'vecchio')
    localStorage.setItem('bol-elenco', 'manoscritto')
    localStorage.setItem('bol-recapiti', 'mail vecchia')
    await apri('C:/mondo-a')
    expect(onDisk()).toEqual({ autore: 'dal file', elenco: 'mondo', recapiti: 'mail vecchia' })
  })

  it('senza valori vecchi non scrive niente', async () => {
    await apri('C:/mondo-a')
    expect(onDisk()).toBeNull()
  })

  it('un valore vecchio rovinato si salta', async () => {
    localStorage.setItem('bol-timeline-hidden', '{rotto')
    localStorage.setItem('bol-autore', 'Autore')
    await apri('C:/mondo-a')
    expect(onDisk()).toEqual({ autore: 'Autore' })
  })
})

describe("nell'interfaccia", () => {
  let host: HTMLDivElement
  let root: ReturnType<typeof createRoot>
  beforeEach(() => {
    host = document.createElement('div')
    document.body.appendChild(host)
    root = createRoot(host)
  })
  afterEach(() => {
    act(() => root.unmount())
    document.body.innerHTML = ''
  })
  const mostra = (): void =>
    act(() => root.render(createElement(DialogProvider, null, createElement(Sidebar, { activePath: null, onOpen: () => {}, onRenamed: () => {} }))))
  const tab = (t: string): HTMLButtonElement => [...host.querySelectorAll<HTMLButtonElement>('[role=tab]')].find((b) => b.textContent?.includes(t))!

  it("l'elenco ricorda Mondo/Manoscritto e «allineati» nel file del mondo", async () => {
    await apri('C:/mondo-a')
    mostra()
    expect(tab('Mondo').getAttribute('aria-selected')).toBe('true')
    act(() => tab('Manoscritto').click())
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Elenco ed editor allineati"]')!.click())
    await flushWorldPrefs()
    expect(onDisk()).toMatchObject({ elenco: 'manoscritto', elencoSegue: true })
    act(() => root.unmount())
    // l'app si riapre: l'elenco riparte da Manoscritto
    await riapri('C:/mondo-a')
    root = createRoot(host)
    mostra()
    expect(tab('Manoscritto').getAttribute('aria-selected')).toBe('true')
    expect(host.querySelector('[aria-label="Elenco ed editor allineati"]')!.getAttribute('aria-pressed')).toBe('true')
  })

  it('le preferenze di scrittura nella UI cambiano con il mondo', async () => {
    let seen: unknown = null
    const Spia = (): null => {
      seen = useWritingPrefs()
      return null
    }
    await apri('C:/mondo-a')
    act(() => root.render(createElement(Spia)))
    const prima = seen
    act(() => setWritingPrefs({ obiettivo: 777 }))
    expect(seen).not.toBe(prima)
    await flushWorldPrefs()
    await act(async () => apri('C:/mondo-b'))
    expect(JSON.stringify(seen)).not.toContain('777')
  })
})
