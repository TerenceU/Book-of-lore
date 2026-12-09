import { describe, expect, it } from 'vitest'
import { closeTab, cycleTab, EMPTY_TABS, normalizeTabs, openBeside, openTab, remapTabs, showIn, toggleSplit, type Tabs } from './tabs'

const t0 = (over: Partial<Tabs> = {}): Tabs => ({ ...EMPTY_TABS, ...over })

describe('schede', () => {
  it('ogni apertura aggiunge una linguetta accanto a quella attiva', () => {
    let t = openTab(EMPTY_TABS, 'a.md')
    t = openTab(t, 'b.md')
    t = openTab(t, 'c.md')
    expect(t.list).toEqual(['a.md', 'b.md', 'c.md'])
    t = showIn(t, 'a.md')
    t = openTab(t, 'd.md')
    expect(t.list).toEqual(['a.md', 'd.md', 'b.md', 'c.md'])
    expect(t.active).toBe('d.md')
  })

  it('riaprire una scheda già aperta la mostra senza duplicarla', () => {
    const t = openTab(t0({ list: ['a.md', 'b.md'], active: 'b.md' }), 'a.md')
    expect(t.list).toEqual(['a.md', 'b.md'])
    expect(t.active).toBe('a.md')
  })

  it('legge anche il vecchio formato salvato', () => {
    const t = normalizeTabs({ list: ['a.md', 'x.md', 'b.md'], active: 'x.md' }, (p) => p !== 'x.md')
    expect(t).toEqual({ list: ['a.md', 'b.md'], active: 'a.md', split: false, side: null, focus: 'main' })
  })
})

describe('vista affiancata', () => {
  const base = t0({ list: ['a.md', 'b.md', 'c.md'], active: 'a.md' })

  it('accendendola a destra va la scheda dopo quella attiva', () => {
    const t = toggleSplit(base)
    expect(t).toMatchObject({ split: true, active: 'a.md', side: 'b.md', focus: 'side' })
    expect(toggleSplit(t)).toMatchObject({ split: false, side: null, focus: 'main' })
  })

  it('si apre nel riquadro attivo', () => {
    let t = toggleSplit(base)
    t = openTab(t, 'd.md')
    expect(t).toMatchObject({ active: 'a.md', side: 'd.md' })
    t = openTab({ ...t, focus: 'main' }, 'e.md')
    expect(t).toMatchObject({ active: 'e.md', side: 'd.md', focus: 'main' })
  })

  it('una scheda già nell’altro riquadro fa scambiare i due', () => {
    const t = showIn(toggleSplit(base), 'a.md', 'side')
    expect(t).toMatchObject({ active: 'b.md', side: 'a.md' })
  })

  it('«apri a destra» sulla scheda di sinistra la sposta e a sinistra ne resta un’altra', () => {
    const t = openBeside(base, 'a.md')
    expect(t).toMatchObject({ split: true, side: 'a.md', focus: 'side' })
    expect(t.active).not.toBe('a.md')
    expect(t.active).not.toBeNull()
  })

  it('chiudere la scheda di un riquadro non mostra la stessa nei due', () => {
    let t = toggleSplit(base) // a | b
    t = closeTab(t, 'a.md')
    expect(t.active).toBe('c.md')
    expect(t.side).toBe('b.md')
    t = closeTab(t, 'b.md')
    expect(t).toMatchObject({ active: 'c.md', side: null, list: ['c.md'] })
  })

  it('Ctrl+Tab gira nel riquadro attivo', () => {
    const t = cycleTab(toggleSplit(base), 1) // a | b, attivo destra
    expect(t).toMatchObject({ active: 'a.md', side: 'c.md' })
  })

  it('file rinominati e spariti', () => {
    const t = remapTabs(toggleSplit(base), (p) => (p === 'a.md' ? null : p === 'b.md' ? 'B.md' : p))
    expect(t.list).toEqual(['B.md', 'c.md'])
    expect(t.side).toBe('B.md')
    expect(t.active).toBe('c.md')
  })
})
