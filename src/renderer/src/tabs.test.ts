import { describe, expect, it } from 'vitest'
import { closeOthers, closeTab, cycleTab, moveToOther, openSplit, EMPTY_TABS, normalizeTabs, openBeside, openTab, remapTabs, showIn, toggleSplit, type Tabs } from './tabs'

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
    expect(t).toEqual({ list: ['a.md', 'b.md'], active: 'a.md', split: false, sideList: [], side: null, focus: 'main' })
  })
})

describe('vista affiancata: ogni riquadro con le sue linguette', () => {
  const base = t0({ list: ['a.md', 'b.md', 'c.md'], active: 'a.md' })

  it('accendendola, la scheda dopo quella attiva passa nelle linguette di destra', () => {
    const t = toggleSplit(base)
    expect(t).toMatchObject({ split: true, list: ['a.md', 'c.md'], active: 'a.md', sideList: ['b.md'], side: 'b.md', focus: 'side' })
    expect(toggleSplit(t)).toMatchObject({ split: false, list: ['a.md', 'c.md', 'b.md'], sideList: [], side: null, focus: 'main' })
  })

  it('con una scheda sola il riquadro di destra si accende vuoto e resta acceso', () => {
    let t = toggleSplit(t0({ list: ['a.md'], active: 'a.md' }))
    expect(t).toMatchObject({ split: true, sideList: [], side: null })
    t = openTab({ ...t, focus: 'main' }, 'b.md')
    expect(t).toMatchObject({ split: true, list: ['a.md', 'b.md'], active: 'b.md' })
    t = openTab({ ...t, focus: 'side' }, 'c.md')
    expect(t).toMatchObject({ sideList: ['c.md'], side: 'c.md' })
  })

  it('una scheda nuova si apre tra le linguette del riquadro attivo', () => {
    let t = toggleSplit(base)
    t = openTab(t, 'd.md')
    expect(t).toMatchObject({ list: ['a.md', 'c.md'], sideList: ['b.md', 'd.md'], side: 'd.md' })
    t = openTab({ ...t, focus: 'main' }, 'e.md')
    expect(t).toMatchObject({ list: ['a.md', 'e.md', 'c.md'], active: 'e.md', side: 'd.md', focus: 'main' })
  })

  it('una scheda già aperta nell’altro riquadro si mostra lì, senza duplicarla', () => {
    const t = openTab({ ...toggleSplit(base), focus: 'main' }, 'b.md')
    expect(t).toMatchObject({ list: ['a.md', 'c.md'], sideList: ['b.md'], side: 'b.md', focus: 'side' })
  })

  it('scegliendo il riquadro, la scheda ci si sposta', () => {
    const t = showIn(toggleSplit(base), 'c.md', 'side')
    expect(t).toMatchObject({ list: ['a.md'], sideList: ['b.md', 'c.md'], side: 'c.md' })
  })

  it('«apri a destra» sposta la scheda; a sinistra ne resta un’altra', () => {
    const t = openBeside(base, 'a.md')
    expect(t).toMatchObject({ split: true, sideList: ['a.md'], side: 'a.md', focus: 'side', list: ['b.md', 'c.md'] })
    expect(t.active).toBe('b.md')
  })

  it('spostare l’ultima linguetta di destra chiude il riquadro', () => {
    const t = moveToOther(toggleSplit(base), 'b.md')
    expect(t).toMatchObject({ split: false, list: ['a.md', 'b.md', 'c.md'], active: 'b.md' })
  })

  it('chiudere l’ultima linguetta di un riquadro chiude la vista affiancata', () => {
    let t = toggleSplit(base) // a c | b
    t = closeTab(t, 'a.md')
    expect(t).toMatchObject({ active: 'c.md', side: 'b.md', split: true })
    t = closeTab(t, 'b.md')
    expect(t).toMatchObject({ split: false, list: ['c.md'], active: 'c.md', side: null })
  })

  it('«chiudi le altre» vale solo per il proprio riquadro', () => {
    const t = closeOthers(openTab(toggleSplit(base), 'd.md'), 'd.md')
    expect(t).toMatchObject({ list: ['a.md', 'c.md'], sideList: ['d.md'], side: 'd.md' })
  })

  it('Ctrl+Tab gira tra le linguette del riquadro attivo', () => {
    let t = openTab(toggleSplit(base), 'd.md') // a c | b d (attivo destra, su d)
    t = cycleTab(t, 1)
    expect(t).toMatchObject({ active: 'a.md', side: 'b.md' })
  })

  it('file rinominati e spariti, nei due riquadri', () => {
    const t = remapTabs(toggleSplit(base), (p) => (p === 'a.md' ? null : p === 'b.md' ? 'B.md' : p))
    expect(t).toMatchObject({ list: ['c.md'], active: 'c.md', sideList: ['B.md'], side: 'B.md' })
  })

  it('legge il formato di prima con la vista affiancata (una lista sola)', () => {
    const t = normalizeTabs({ list: ['a.md', 'b.md', 'c.md'], active: 'a.md', split: true, side: 'b.md', focus: 'side' }, () => true)
    expect(t).toMatchObject({ list: ['a.md', 'c.md'], sideList: ['b.md'], side: 'b.md', split: true, focus: 'side' })
  })

  it('trascinata sul lato destro: si apre affiancata a destra', () => {
    const t = openSplit(t0({ list: ['a.md'], active: 'a.md' }), 'x.md', 'side')
    expect(t).toMatchObject({ split: true, list: ['a.md'], active: 'a.md', sideList: ['x.md'], side: 'x.md', focus: 'side' })
  })

  it('trascinata sul lato sinistro: quella che c’era passa a destra', () => {
    const t = openSplit(t0({ list: ['a.md'], active: 'a.md' }), 'x.md', 'main')
    expect(t).toMatchObject({ split: true, list: ['x.md'], active: 'x.md', sideList: ['a.md'], side: 'a.md', focus: 'main' })
  })
})
