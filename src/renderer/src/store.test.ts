// Prove di rinomina e spostamento con un file system finto in memoria.
import { beforeEach, describe, expect, it } from 'vitest'
import type { LoreApi } from '@shared/api'
import { vault } from './store'

let disk: Map<string, string>

function fakeLore(): LoreApi {
  const moveTree = (from: string, to: string): void => {
    for (const [p, t] of [...disk]) {
      if (p === from) {
        disk.delete(p)
        disk.set(to, t)
      } else if (p.startsWith(from + '/')) {
        disk.delete(p)
        disk.set(to + p.slice(from.length), t)
      }
    }
  }
  return {
    current: async () => null,
    choose: async () => null,
    open: async () => ({ root: 'x', files: [], folders: [] }),
    recent: async () => [],
    write: async (p, t) => {
      disk.set(p, t)
      return 1
    },
    create: async (p, t) => {
      disk.set(p, t)
      return p
    },
    mkdir: async () => {},
    move: async (a, b) => moveTree(a, b),
    trash: async (p) => moveTree(p, '.trash/' + p),
    reveal: async () => {},
    importFa: async () => null,
    saveExport: async () => null,
    listAux: async () => [],
    readAux: async () => null,
    writeAux: async () => {},
    deleteAux: async () => {},
    readSetting: async () => null,
    writeSetting: async () => {},
    onEvent: () => () => {}
  }
}

function load(files: Record<string, string>): void {
  disk = new Map(Object.entries(files))
  ;(globalThis as unknown as { window: { lore: LoreApi } }).window = { lore: fakeLore() }
  const folders = new Set<string>()
  for (const p of disk.keys()) {
    const parts = p.split('/')
    for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join('/'))
  }
  vault.load({ root: 'x', files: [...disk].map(([path, text]) => ({ path, text, mtime: 0 })), folders: [...folders] })
}

describe('rinomina e spostamento', () => {
  beforeEach(() =>
    load({
      'Personaggi/Lorna.md': '---\ntipo: personaggi\ngenitori:\n  - "[[Fiona]]"\n---\n\nFiglia di [[Fiona|sua madre]].\n',
      'Personaggi/Fiona.md': '---\ntipo: personaggi\n---\n\nMadre di [[Lorna]].\n',
      'Luoghi/Fertin.md': 'Villaggio di [[Lorna]] e [[Fiona]].\n',
      'Luoghi/Regno/Regno.md': 'Contiene [[Fertin]].\n',
      'Luoghi/Regno/Capitale.md': 'Nel [[Regno]].\n'
    })
  )

  it('rinomina una scheda e aggiorna testo e campi', async () => {
    const np = await vault.renameNote('Personaggi/Fiona.md', 'Fiona Follen')
    expect(np).toBe('Personaggi/Fiona Follen.md')
    expect(disk.has('Personaggi/Fiona.md')).toBe(false)
    expect(disk.get('Personaggi/Lorna.md')).toContain('"[[Fiona Follen]]"')
    expect(disk.get('Personaggi/Lorna.md')).toContain('[[Fiona Follen|sua madre]]')
    expect(disk.get('Luoghi/Fertin.md')).toBe('Villaggio di [[Lorna]] e [[Fiona Follen]].\n')
  })

  it('un nome con caratteri vietati finisce in "titolo"', async () => {
    const np = await vault.renameNote('Luoghi/Fertin.md', 'Fertin: il villaggio?')
    expect(np).toBe('Luoghi/Fertin꞉ il villaggio.md')
    expect(disk.get(np)).toContain('titolo: "Fertin: il villaggio?"')
    expect(disk.get('Luoghi/Regno/Regno.md')).toContain('[[Fertin꞉ il villaggio]]')
  })

  it('rinominare una nota cartella rinomina la cartella', async () => {
    const np = await vault.renameNote('Luoghi/Regno/Regno.md', 'Impero')
    expect(np).toBe('Luoghi/Impero/Impero.md')
    expect(disk.has('Luoghi/Impero/Capitale.md')).toBe(true)
    expect(disk.get('Luoghi/Impero/Capitale.md')).toBe('Nel [[Impero]].\n')
  })

  it('sposta una scheda: i collegamenti per nome restano validi', async () => {
    const np = await vault.move('Luoghi/Fertin.md', 'note', 'Luoghi/Regno')
    expect(np).toBe('Luoghi/Regno/Fertin.md')
    expect(disk.get('Luoghi/Regno/Regno.md')).toBe('Contiene [[Fertin]].\n')
    expect(vault.resolve('Fertin')?.path).toBe('Luoghi/Regno/Fertin.md')
  })

  it('sposta una cartella intera', async () => {
    const nd = await vault.move('Luoghi/Regno', 'folder', 'Personaggi')
    expect(nd).toBe('Personaggi/Regno')
    expect(disk.has('Personaggi/Regno/Capitale.md')).toBe(true)
    expect(vault.currentPath('Luoghi/Regno/Capitale.md')).toBe('Personaggi/Regno/Capitale.md')
  })

  it('rifiuta di spostare una cartella dentro sé stessa e i doppioni', async () => {
    await expect(vault.move('Luoghi', 'folder', 'Luoghi/Regno')).rejects.toThrow()
    load({ 'A/X.md': '', 'B/X.md': '' })
    await expect(vault.move('A/X.md', 'note', 'B')).rejects.toThrow(/esiste già/)
  })

  it('con due schede omonime il collegamento usa il percorso', async () => {
    load({ 'A/Lara.md': '', 'B/Altro.md': 'Vedi [[Lara]].\n', 'C/Lara2.md': '' })
    await vault.renameNote('C/Lara2.md', 'Lara')
    // [[Lara]] puntava ad A/Lara: resta com'è
    expect(disk.get('B/Altro.md')).toBe('Vedi [[Lara]].\n')
    expect(vault.resolve('Lara')?.path).toBe('A/Lara.md')
  })

  it('citazioni con frase di contesto', () => {
    const m = vault.mentions('Luoghi/Fertin.md', 'Personaggi/Fiona.md')
    expect(m).toHaveLength(1)
    expect(m[0].filter((s) => s.mark).map((s) => s.text)).toEqual(['Fiona'])
  })
})
