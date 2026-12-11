// @vitest-environment happy-dom
// Revisioni delle scene: bozza → rev1 → rev2 → fin, un file per versione; nel manoscritto ne resta una (l'ultima).
import { beforeAll, describe, expect, it } from 'vitest'
import { nextRev, statusChoices, baseSceneName } from '@shared/revisions'
import { scenesInOrder } from '@shared/manuscript'
import { vault } from './store'
import { msTree } from './libri'
import { pickedWords, toExport } from './exportTree'
import { changeSceneStatus, moveScene, renameScene, trashScene, versionsOf } from './revisionsStore'

describe('regole', () => {
  it('passaggi e nomi', () => {
    expect(nextRev({ stato: 'bozza' }, 'rivista')).toEqual({ stato: 'rivista', n: 1 })
    expect(nextRev({ stato: 'rivista', n: 1 }, 'nuovaRevisione')).toEqual({ stato: 'rivista', n: 2 })
    expect(nextRev({ stato: 'rivista', n: 2 }, 'finita')).toEqual({ stato: 'finita' })
    expect(nextRev({ stato: 'finita' }, 'nuovaRevisione', 2)).toEqual({ stato: 'rivista', n: 3 })
    expect(nextRev({ stato: 'rivista', n: 1 }, 'rivista')).toBeNull()
    expect(nextRev({ stato: 'rivista', n: 1 }, 'bozza')).toBeNull()
    expect(statusChoices({ stato: 'rivista', n: 1 }).map((c) => c.label)).toEqual(['Revisione 1', 'Revisione 2', 'Finita'])
    expect(baseSceneName('Arrivo-rev12')).toBe('Arrivo')
    expect(baseSceneName('Arrivo-bozza')).toBe('Arrivo')
    expect(baseSceneName('Fin')).toBe('Fin')
  })
})

describe('sul disco', () => {
  const files: Record<string, string> = {}
  beforeAll(() => {
    ;(window as unknown as { lore: unknown }).lore = {
      platform: 'win32',
      write: async (p: string, t: string) => void (files[p] = t),
      create: async (p: string, t: string) => ((files[p] = t), p),
      mkdir: async () => {},
      rename: async () => {},
      move: async () => {},
      trash: async () => {}
    }
    vault.load({
      root: 'C:/mondo',
      folders: ['Manoscritto', 'Manoscritto/Libro', 'Manoscritto/Libro/Cap', 'Manoscritto/Libro/Cap2'],
      files: [
        { path: 'Manoscritto/Libro/Cap/Arrivo.md', text: '---\nid: s1\nordine: 1\nstato: bozza\n---\nTesto della bozza.\n', mtime: 0 },
        { path: 'Manoscritto/Libro/Cap/Altra.md', text: '---\nid: s2\nordine: 2\nstato: bozza\n---\nAltro.\n', mtime: 0 }
      ]
    } as unknown as Parameters<typeof vault.load>[0])
  })

  it('bozza → revisione 1 → revisione 2 → finita', async () => {
    const r1 = await changeSceneStatus('Manoscritto/Libro/Cap/Arrivo.md', 'rivista')
    expect(r1.archived).toBe('Manoscritto/Libro/Cap/Arrivo-bozza.md')
    expect(r1.path).toBe('Manoscritto/Libro/Cap/Arrivo-rev1.md')
    expect(vault.notes.get(r1.path)!.body.trim()).toBe('Testo della bozza.')
    expect(vault.notes.get(r1.path)!.fm).toMatchObject({ scena: 's1', passo: 1, stato: 'rivista', revisione: 1, ordine: 1 })

    const r2 = await changeSceneStatus(r1.path, 'nuovaRevisione')
    expect(r2.path).toBe('Manoscritto/Libro/Cap/Arrivo-rev2.md')
    expect(r2.renamed).toBeUndefined()
    const fin = await changeSceneStatus(r2.path, 'finita')
    expect(fin.path).toBe('Manoscritto/Libro/Cap/Arrivo-fin.md')

    expect(versionsOf(fin.path).map((v) => v.title)).toEqual(['Arrivo-bozza', 'Arrivo-rev1', 'Arrivo-rev2', 'Arrivo-fin'])
    // nel manoscritto c'è una scena sola, l'ultima, col nome senza versione
    const scenes = scenesInOrder(msTree())
    expect(scenes.map((s) => [s.name, s.path])).toEqual([
      ['Arrivo', 'Manoscritto/Libro/Cap/Arrivo-fin.md'],
      ['Altra', 'Manoscritto/Libro/Cap/Altra.md']
    ])
    expect(scenes[0].rev).toBe('Finita')
    expect(scenes[0].versions!.map((v) => v.label)).toEqual(['Bozza', 'Revisione 1', 'Revisione 2', 'Finita'])
    // l'esportazione prende l'ultima versione, o quella scelta; le parti tolte restano fuori
    const libro = msTree()[0]
    const testi = (n: ReturnType<typeof toExport>): string[] => (n.kind === 'scene' ? [n.body!.trim()] : n.children.flatMap(testi))
    await vault.save(fin.path, vault.notes.get(fin.path)!.fm, 'Testo finito, più lungo.')
    expect(testi(toExport(libro))).toEqual(['Testo finito, più lungo.', 'Altro.'])
    const pick = { skip: new Set(['Manoscritto/Libro/Cap/Altra.md']), version: new Map([[fin.path, 'Manoscritto/Libro/Cap/Arrivo-bozza.md']]) }
    expect(testi(toExport(libro, pick))).toEqual(['Testo della bozza.'])
    expect(pickedWords(msTree()[0], pick)).toBe(3)
    // riaprire dopo finita: revisione 3
    const r3 = await changeSceneStatus(fin.path, 'nuovaRevisione')
    expect(r3.path).toBe('Manoscritto/Libro/Cap/Arrivo-rev3.md')
  })

  it('rinominare, spostare ed eliminare agiscono su tutte le versioni', async () => {
    const live = 'Manoscritto/Libro/Cap/Arrivo-rev3.md'
    await renameScene(live, 'Partenza')
    expect(versionsOf('Manoscritto/Libro/Cap/Partenza-rev3.md').map((v) => v.title)).toEqual([
      'Partenza-bozza',
      'Partenza-rev1',
      'Partenza-rev2',
      'Partenza-fin',
      'Partenza-rev3'
    ])
    const moved = await moveScene('Manoscritto/Libro/Cap/Partenza-rev3.md', 'Manoscritto/Libro/Cap2')
    expect(moved).toBe('Manoscritto/Libro/Cap2/Partenza-rev3.md')
    expect(versionsOf(moved)).toHaveLength(5)
    await trashScene(moved)
    expect([...vault.notes.keys()].filter((p) => p.includes('Partenza'))).toEqual([])
    expect(vault.notes.has('Manoscritto/Libro/Cap/Altra.md')).toBe(true)
  })
})
