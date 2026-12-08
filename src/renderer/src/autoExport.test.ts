// Esportazione automatica con un mondo e una cartella di uscita in memoria.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LoreApi } from '@shared/api'
import { PRESETS } from '@shared/exportCommon'
import { vault } from './store'

let out: Map<string, number>
let settings: Map<string, unknown>
let busy: boolean

function load(files: Record<string, string>): void {
  const lore: Partial<LoreApi> = {
    write: async () => 1,
    readSetting: async (n) => settings.get(n) ?? null,
    writeSetting: async (n, d) => void settings.set(n, JSON.parse(JSON.stringify(d))),
    writeExport: async (dir, name, data) => {
      if (busy) throw new Error(`${name} è aperto in un altro programma (Word?)`)
      const p = `${dir ?? 'Esportazioni'}/${name}`
      out.set(p, (out.get(p) ?? 0) + 1)
      expect(new Uint8Array(data).slice(0, 2)).toEqual(new Uint8Array([0x50, 0x4b]))
      return p
    }
  }
  ;(globalThis as unknown as { window: { lore: Partial<LoreApi> } }).window = Object.assign(globalThis.window ?? {}, {
    lore: lore,
    setTimeout: globalThis.setTimeout.bind(globalThis),
    clearTimeout: globalThis.clearTimeout.bind(globalThis)
  })
  const folders = new Set<string>()
  for (const p of Object.keys(files)) {
    const parts = p.split('/')
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'))
  }
  vault.load({ root: 'mondo', files: Object.entries(files).map(([path, text]) => ({ path, text, mtime: 0 })), folders: [...folders] })
}

const opzioni = { titlePage: true, author: 'T', sceneTitles: false, layout: PRESETS.editor.layout }

describe('esportazione automatica', () => {
  beforeEach(() => {
    out = new Map()
    settings = new Map()
    busy = false
    vi.useFakeTimers()
    load({
      'Manoscritto/Lorna/Capitolo 1/Taverna.md': '---\nid: a\nordine: 1\n---\n\nLorna gioca.\n',
      'Manoscritto/Lorna/Capitolo 1/Radura.md': '---\nid: b\nordine: 2\n---\n\nSi tengono per mano.\n'
    })
  })
  afterEach(async () => {
    ;(await import('./autoExport')).stopAutoExport()
    vi.useRealTimers()
  })

  it('accesa: esporta subito, poi solo quando il testo cambia, dopo mezzo minuto di quiete', async () => {
    const ae = await import('./autoExport')
    await ae.startAutoExport('mondo')
    await ae.setAutoBook('Lorna', { formati: ['docx'], opzioni })
    expect(out.get('Esportazioni/Lorna.docx')).toBe(1)
    expect(ae.autoStatus('Lorna')?.state).toBe('ok')
    expect((settings.get('esportazione-auto') as { libri: Record<string, { firma?: string }> }).libri.Lorna.firma).toBeTruthy()

    // nessuna modifica: anche passato il tempo non riscrive
    await vi.advanceTimersByTimeAsync(60_000)
    expect(out.get('Esportazioni/Lorna.docx')).toBe(1)

    // una modifica: dopo 10 secondi non ancora, dopo 30 sì
    await vault.save('Manoscritto/Lorna/Capitolo 1/Radura.md', { id: 'b', ordine: 2 }, 'Si tengono per mano. Fine.\n')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(out.get('Esportazioni/Lorna.docx')).toBe(1)
    await vi.advanceTimersByTimeAsync(25_000)
    expect(out.get('Esportazioni/Lorna.docx')).toBe(2)
  })

  it('al riavvio recupera le modifiche fatte mentre era chiusa (es. dal telefono)', async () => {
    const ae = await import('./autoExport')
    await ae.startAutoExport('mondo')
    await ae.setAutoBook('Lorna', { formati: ['docx'], cartella: 'C:/Libri', opzioni })
    expect(out.get('C:/Libri/Lorna.docx')).toBe(1)
    ae.stopAutoExport()
    // il testo cambia «da fuori» e l'app si riapre
    vault.apply({ kind: 'change', path: 'Manoscritto/Lorna/Capitolo 1/Taverna.md', text: '---\nid: a\nordine: 1\n---\n\nLorna vince.\n', mtime: 5 })
    await ae.startAutoExport('mondo')
    await vi.advanceTimersByTimeAsync(6_000)
    expect(out.get('C:/Libri/Lorna.docx')).toBe(2)
    // riaperta senza cambi: niente
    ae.stopAutoExport()
    await ae.startAutoExport('mondo')
    await vi.advanceTimersByTimeAsync(6_000)
    expect(out.get('C:/Libri/Lorna.docx')).toBe(2)
  })

  it('file aperto in Word: segnala e riprova tra un minuto', async () => {
    const ae = await import('./autoExport')
    await ae.startAutoExport('mondo')
    busy = true
    await ae.setAutoBook('Lorna', { formati: ['docx'], opzioni })
    expect(ae.autoStatus('Lorna')).toMatchObject({ state: 'error' })
    expect(ae.autoStatus('Lorna')?.message).toContain('aperto in un altro programma')
    busy = false
    await vi.advanceTimersByTimeAsync(61_000)
    expect(out.get('Esportazioni/Lorna.docx')).toBe(1)
    expect(ae.autoStatus('Lorna')?.state).toBe('ok')
  })

  it('spenta: non esporta più', async () => {
    const ae = await import('./autoExport')
    await ae.startAutoExport('mondo')
    await ae.setAutoBook('Lorna', { formati: ['docx'], opzioni })
    await ae.setAutoBook('Lorna', null)
    await vault.save('Manoscritto/Lorna/Capitolo 1/Radura.md', { id: 'b', ordine: 2 }, 'Altro.\n')
    await vi.advanceTimersByTimeAsync(120_000)
    expect(out.get('Esportazioni/Lorna.docx')).toBe(1)
    expect(ae.getAutoBook('Lorna')).toBeUndefined()
  })
})
