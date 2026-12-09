import { describe, expect, it } from 'vitest'
import { DEFAULT_LOOKS, MARKS, cleanLooks, marksCss } from './marks'
import { cleanEditorPrefs } from './autocorrect'

describe('aspetto delle segnalazioni', () => {
  it('completa e ripulisce quello salvato', () => {
    const l = cleanLooks({ errore: { modo: 'sfondo', colore: '#00ff00' }, avverbio: { modo: 'boh', colore: 'rosso' } })
    expect(l.errore).toEqual({ modo: 'sfondo', colore: '#00ff00' })
    expect(l.avverbio).toEqual(DEFAULT_LOOKS.avverbio)
    expect(Object.keys(l)).toHaveLength(MARKS.length)
  })

  it('CSS: sfondo o sottolineatura, nel testo e nel menu', () => {
    const css = marksCss(cleanLooks({ ripetizione: { modo: 'sfondo', colore: '#112233' }, errore: { modo: 'puntini', colore: '#aa0000' } }))
    expect(css).toContain('body .ProseMirror .st-ripetizione, body .mark-sample.st-ripetizione { background: color-mix(in srgb, #112233 26%')
    expect(css).toMatch(/body \.ProseMirror \.sp-err[^{]*\{ background: none; text-decoration: underline dotted #aa0000/)
    expect(css).toContain('body .cm-swatch.sp-err, body .cm-swatch.sw-err {')
  })

  it('nelle preferenze, con ripetizioni nel paragrafo di base', () => {
    const p = cleanEditorPrefs(null)
    expect(p.ripetizioniAmbito).toBe('paragrafo')
    expect(p.aspetto.ripetizione.modo).toBe('sottolineato')
    expect(cleanEditorPrefs({ ripetizioniAmbito: 'frase' }).ripetizioniAmbito).toBe('frase')
  })
})
