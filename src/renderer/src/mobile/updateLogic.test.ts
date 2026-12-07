import { describe, expect, it } from 'vitest'
import { decide, fromRelease, newer } from './updateLogic'

describe('aggiornamenti Android', () => {
  const info = { version: '0.3.0', nativeLevel: 1, web: 'w', apk: 'a' }
  it('confronta le versioni', () => {
    expect(newer('0.10.0', '0.9.5')).toBe(true)
    expect(newer('v1.0.0', '1.0.0')).toBe(false)
    expect(newer('1.0', '1.0.1')).toBe(false)
  })
  it("solo l'interfaccia se la parte nativa è la stessa, altrimenti l'APK", () => {
    expect(decide(info, { version: '0.2.0', nativeLevel: 1 })).toBe('web')
    expect(decide({ ...info, nativeLevel: 2 }, { version: '0.2.0', nativeLevel: 1 })).toBe('apk')
    expect(decide(info, { version: '0.3.0', nativeLevel: 1 })).toBe('none')
  })
  it('legge la Release di GitHub', () => {
    const rel = {
      tag_name: 'v0.1.12',
      body: 'Note\n<!-- nativeLevel:2 -->',
      assets: [
        { name: 'Book-Of-Lore-0.1.12.apk', browser_download_url: 'A' },
        { name: 'Book-Of-Lore-0.1.12-interfaccia.zip', browser_download_url: 'W', digest: 'sha256:' + 'AB'.repeat(32) },
        { name: 'latest.yml', browser_download_url: 'L' }
      ]
    }
    expect(fromRelease(rel)).toEqual({ version: '0.1.12', nativeLevel: 2, web: 'W', apk: 'A', checksum: 'ab'.repeat(32) })
    expect(fromRelease({ ...rel, body: 'senza livello' })).toBeNull()
  })
})
