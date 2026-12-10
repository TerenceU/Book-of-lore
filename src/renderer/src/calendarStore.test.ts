// @vitest-environment happy-dom
// Il calendario non si scrive mai prima di averlo letto dal disco: era così che nomi e anni delle ere si
// azzeravano (modulo ricaricato col calendario vuoto, e la prima modifica lo salvava sopra quello vero).
import { beforeAll, describe, expect, it } from 'vitest'
import { vault } from './store'
import { loadCalendar, saveCalendar } from './calendarStore'

const disk = {
  ere: [
    { numero: 1, nome: 'Era del Sale', inizio: 0, fine: 900, pagina: 'a' },
    { numero: 2, nome: 'Era del Ferro', pagina: 'b' }
  ],
  mesi: []
}
const settings: unknown[] = []
const writes: Record<string, string> = {}
let release: () => void = () => {}

beforeAll(() => {
  ;(window as unknown as { lore: unknown }).lore = {
    platform: 'win32',
    readSetting: () => new Promise((ok) => (release = () => ok(disk))),
    writeSetting: async (_k: string, v: unknown) => void settings.push(JSON.parse(JSON.stringify(v))),
    write: async (p: string, t: string) => void (writes[p] = t),
    create: async (p: string, t: string) => ((writes[p] = t), p)
  }
  vault.load({
    root: 'C:/mondo',
    folders: ['Eventi', 'Eventi/Ere'],
    files: [
      { path: 'Eventi/Ere/Era del Sale.md', text: '---\nid: a\nera: 1\ntipo: eventi\ninizio: Anno 0, Era 1\nfine: Anno 900, Era 1\n---\n', mtime: 0 },
      { path: 'Eventi/Ere/Era del Ferro.md', text: '---\nid: b\nera: 2\ntipo: eventi\n---\n', mtime: 0 }
    ]
  } as Parameters<typeof vault.load>[0])
})

describe('calendario e schede delle ere', () => {
  it('prima di leggerlo non si salva, poi un mondo già allineato resta com’è', async () => {
    const loading = loadCalendar('C:/mondo')
    await expect(saveCalendar({ ere: [], mesi: [] })).rejects.toThrow(/non è ancora stato letto/)
    // una modifica a una scheda mentre si legge non tocca il calendario
    await vault.save('Eventi/Ere/Era del Ferro.md', { id: 'b', era: 2, tipo: 'eventi' }, '')
    release()
    await loading
    expect(settings).toEqual([])
    expect(writes).toEqual({})
  })

  it('cambiare il numero in una scheda riordina le ere nel calendario', async () => {
    const n = vault.notes.get('Eventi/Ere/Era del Ferro.md')!
    await vault.save(n.path, { ...n.fm, era: 3 }, n.body)
    expect(settings.at(-1)).toMatchObject({ ere: [{ numero: 1, nome: 'Era del Sale' }, { numero: 3, nome: 'Era del Ferro', pagina: 'b' }] })
  })
})
