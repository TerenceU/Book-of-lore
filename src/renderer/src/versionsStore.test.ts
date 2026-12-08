// Versioni automatiche e a mano, con i file di servizio in memoria.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LoreApi } from '@shared/api'
import { versionDir } from '@shared/versions'

let aux: Map<string, string>

function fake(): Partial<LoreApi> {
  return {
    listAux: async (dir) => [...aux.keys()].filter((p) => p.startsWith(dir + '/')).map((p) => p.slice(dir.length + 1)),
    readAux: async (p) => aux.get(p) ?? null,
    writeAux: async (p, t) => void aux.set(p, t),
    deleteAux: async (p) => void aux.delete(p)
  }
}

describe('versioni della scena', () => {
  beforeEach(() => {
    aux = new Map()
    ;(globalThis as unknown as { window: { lore: Partial<LoreApi> } }).window = { lore: fake() }
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(Date.UTC(2026, 11, 8, 10))
    vi.resetModules()
  })
  afterEach(() => vi.useRealTimers())

  it('al primo salvataggio conserva il testo di prima, poi una ogni 10 minuti', async () => {
    const vs = await import('./versionsStore')
    vs.beginSession('s1')
    await vs.afterSave('s1', 'prima', 'prima e poi')
    let list = await vs.listVersions('s1')
    expect(list).toHaveLength(1)
    expect(await vs.readVersion('s1', list[0])).toBe('prima')
    // subito dopo: niente versione nuova
    vi.setSystemTime(Date.UTC(2026, 11, 8, 10, 5))
    await vs.afterSave('s1', 'prima', 'prima e poi ancora')
    expect(await vs.listVersions('s1')).toHaveLength(1)
    // dopo 10 minuti sì, con il testo di adesso
    vi.setSystemTime(Date.UTC(2026, 11, 8, 10, 11))
    await vs.afterSave('s1', 'prima', 'testo delle 10:11')
    list = await vs.listVersions('s1')
    expect(list).toHaveLength(2)
    expect(await vs.readVersion('s1', list[0])).toBe('testo delle 10:11')
  })

  it('riaprendo la scena non duplica la versione se il testo è uguale all’ultima', async () => {
    const vs = await import('./versionsStore')
    vs.beginSession('s2')
    await vs.afterSave('s2', 'A', 'B')
    vs.beginSession('s2')
    await vs.afterSave('s2', 'A', 'C')
    expect(await vs.listVersions('s2')).toHaveLength(1)
    // ma se il file era cambiato (es. dal telefono) quel testo si conserva
    vi.setSystemTime(Date.UTC(2026, 11, 8, 12))
    vs.beginSession('s2')
    await vs.afterSave('s2', 'D dal telefono', 'E')
    expect(await vs.listVersions('s2')).toHaveLength(2)
  })

  it('versione a mano con un nome; il testo senza frontmatter', async () => {
    const vs = await import('./versionsStore')
    const v = await vs.saveVersionNow('s3', '---\nid: s3\nstato: bozza\n---\n\nC’era una volta.\n', 'prima della revisione')
    expect(v.label).toBe('prima della revisione')
    expect([...aux.keys()][0]).toMatch(new RegExp(`^${versionDir('s3')}/.+ ~ prima della revisione\\.md$`))
    const list = await vs.listVersions('s3')
    expect(vs.versionBody((await vs.readVersion('s3', list[0]))!)).toBe('C’era una volta.\n')
  })

  it('un errore di scrittura non blocca il salvataggio', async () => {
    const vs = await import('./versionsStore')
    ;(window.lore as Partial<LoreApi>).writeAux = async () => {
      throw new TypeError('senza rete')
    }
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vs.beginSession('s4')
    await expect(vs.afterSave('s4', 'a', 'b')).resolves.toBeUndefined()
    warn.mockRestore()
  })
})
