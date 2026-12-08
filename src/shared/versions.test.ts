import { describe, expect, it } from 'vitest'
import { KEEP_RECENT, VersionInfo, parseVersionName, parseVersions, versionDir, versionFileName, versionsToPrune, wordDiff } from './versions'

describe('versioni delle scene', () => {
  it('nome del file: data UTC e nome facoltativo, andata e ritorno', () => {
    const t = Date.UTC(2026, 11, 8, 17, 30, 5, 123)
    expect(versionFileName(t)).toBe('2026-12-08T17-30-05-123Z.md')
    expect(versionFileName(t, ' prima: della / revisione? ')).toBe('2026-12-08T17-30-05-123Z ~ prima della revisione.md')
    expect(parseVersionName(versionFileName(t, 'bozza 1'))).toEqual({ file: '2026-12-08T17-30-05-123Z ~ bozza 1.md', time: t, label: 'bozza 1' })
    expect(parseVersionName('altro.md')).toBeNull()
    expect(versionDir('abc-123')).toBe('.bookoflore/versioni/abc-123')
    expect(versionDir('../x')).toBe('.bookoflore/versioni/___x')
  })

  it('elenco dalla più nuova, file estranei ignorati', () => {
    const v = parseVersions(['2026-01-01T00-00-00-000Z.md', 'note.txt', '2026-02-01T00-00-00-000Z ~ a.md'])
    expect(v.map((x) => x.label ?? x.file)).toEqual(['a', '2026-01-01T00-00-00-000Z.md'])
  })

  it('pulizia: tiene le ultime 30, quelle con un nome, una al giorno per un mese, una alla settimana dopo', () => {
    const now = Date.UTC(2026, 11, 8, 12)
    const H = 3_600_000
    const list: VersionInfo[] = []
    // 40 versioni oggi, una ogni 10 minuti
    for (let i = 0; i < 40; i++) list.push({ file: `oggi${i}`, time: now - i * 600_000 })
    // 3 al giorno per 60 giorni
    for (let d = 1; d <= 60; d++) for (let h = 0; h < 3; h++) list.push({ file: `g${d}-${h}`, time: now - d * 24 * H - h * H })
    list.push({ file: 'nome', time: now - 50 * 24 * H - 5 * H, label: 'importante' })
    const del = new Set(versionsToPrune(list, now).map((v) => v.file))
    const kept = list.filter((v) => !del.has(v.file))
    expect(kept.filter((v) => v.file.startsWith('oggi')).length).toBeGreaterThanOrEqual(KEEP_RECENT)
    expect(kept.some((v) => v.label)).toBe(true)
    // nei giorni 1–29 al massimo una per giorno
    for (let d = 1; d < 29; d++) expect(kept.filter((v) => v.file.startsWith(`g${d}-`)).length).toBe(1)
    // oltre il mese molte meno: circa una a settimana
    const old = kept.filter((v) => /^g(3[1-9]|[45]\d|60)-/.test(v.file))
    expect(old.length).toBeLessThanOrEqual(6)
    expect(old.length).toBeGreaterThanOrEqual(3)
  })

  it('differenze parola per parola', () => {
    const d = wordDiff('Lorna camminava piano verso il fiume.', 'Lorna correva verso il fiume, felice.')
    expect(d.parts.filter((p) => p.kind === 'del').map((p) => p.text).join('')).toContain('camminava')
    expect(d.parts.filter((p) => p.kind === 'add').map((p) => p.text).join('')).toContain('correva')
    expect(d.added).toBeGreaterThanOrEqual(2)
    expect(d.removed).toBeGreaterThanOrEqual(2)
    expect(wordDiff('uguale', 'uguale')).toEqual({ parts: [{ kind: 'same', text: 'uguale' }], added: 0, removed: 0 })
  })
})
