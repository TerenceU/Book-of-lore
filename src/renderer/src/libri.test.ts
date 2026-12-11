// @vitest-environment happy-dom
// Mondo › Libri: libro, poi atto o capitolo, poi capitolo; più in basso solo appunti, che non toccano il manoscritto.
import { beforeAll, describe, expect, it } from 'vitest'
import { chainLevels, childLevels } from '@shared/libriLevels'
import { vault } from './store'
import { createInLibri, generateInManuscript, mondoLevelOf } from './libri'

describe('livelli di Mondo › Libri', () => {
  it('la regola senza `livello` scritto è quella di prima', () => {
    expect(chainLevels([{ hasChildren: true }, { hasChildren: false }])).toEqual(['libro', 'capitolo'])
    expect(chainLevels([{ hasChildren: true }, { hasChildren: true }, { hasChildren: true }, { hasChildren: false }])).toEqual([
      'libro',
      'atto',
      'capitolo',
      'appunti'
    ])
    // un capitolo scritto resta capitolo anche con figli
    expect(chainLevels([{ hasChildren: true }, { livello: 'capitolo', hasChildren: true }, { hasChildren: false }])).toEqual([
      'libro',
      'capitolo',
      'appunti'
    ])
    expect(childLevels(null)).toEqual(['libro'])
    expect(childLevels('libro')).toEqual(['atto', 'capitolo'])
    expect(childLevels('atto')).toEqual(['capitolo'])
    expect(childLevels('capitolo')).toEqual(['appunti'])
  })
})

describe('creare in Mondo › Libri', () => {
  const files: Record<string, string> = {}
  beforeAll(() => {
    ;(window as unknown as { lore: unknown }).lore = {
      platform: 'win32',
      write: async (p: string, t: string) => void (files[p] = t),
      create: async (p: string, t: string) => ((files[p] = t), p),
      mkdir: async () => {},
      rename: async () => {}
    }
    vault.load({ root: 'C:/mondo', folders: ['Libri', 'Manoscritto'], files: [] } as unknown as Parameters<typeof vault.load>[0])
  })

  it('libro › capitolo › appunti, e il manoscritto si ferma al capitolo', async () => {
    expect(mondoLevelOf('Libri')).toBeNull()
    const libro = await createInLibri('Libri', 'libro', 'Il Sale')
    expect(libro).toBe('Libri/Il Sale/Il Sale.md')
    expect(mondoLevelOf(libro)).toBe('libro')
    // il libro compare subito anche nel manoscritto
    expect(vault.notes.has('Manoscritto/Il Sale/Il Sale.md')).toBe(true)
    const cap = await createInLibri(libro, 'capitolo', 'Arrivo')
    expect(mondoLevelOf(cap)).toBe('capitolo')
    expect(vault.notes.get('Manoscritto/Il Sale/Arrivo/Arrivo.md')!.fm.livello).toBe('capitolo')
    const app = await createInLibri(cap, 'appunti', 'Idee')
    expect(app).toBe('Libri/Il Sale/Arrivo/Idee.md')
    // il capitolo ha figli ma resta un capitolo (livello scritto)
    expect(vault.notes.get(cap)!.fm.livello).toBe('capitolo')
    expect(mondoLevelOf(app)).toBe('appunti')

    const r = await generateInManuscript(app)
    expect(r?.path).toBe('Manoscritto/Il Sale/Arrivo')
    expect(vault.folders.has('Manoscritto/Il Sale/Arrivo/Idee')).toBe(false)
    expect(vault.notes.get('Manoscritto/Il Sale/Arrivo/Arrivo.md')!.fm.livello).toBe('capitolo')
  })

  it('libro › atto › capitolo', async () => {
    const libro = await createInLibri('Libri', 'libro', 'Secondo')
    const atto = await createInLibri(libro, 'atto', 'Atto primo')
    expect(vault.notes.get('Manoscritto/Secondo/Atto primo/Atto primo.md')!.fm.livello).toBe('atto')
    const cap = await createInLibri(atto, 'capitolo', 'Uno')
    expect([mondoLevelOf(atto), mondoLevelOf(cap)]).toEqual(['atto', 'capitolo'])
    expect(vault.folders.has('Manoscritto/Secondo/Atto primo/Uno')).toBe(true)
    // nessun doppione se si chiede di nuovo
    const r = await generateInManuscript(cap)
    expect(r).toEqual({ path: 'Manoscritto/Secondo/Atto primo/Uno', created: false })
    expect(vault.notes.get('Manoscritto/Secondo/Atto primo/Atto primo.md')!.fm.livello).toBe('atto')
  })
})
