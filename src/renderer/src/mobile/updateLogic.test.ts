import { describe, expect, it } from 'vitest'
import { decide, newer } from './updateLogic'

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
})
