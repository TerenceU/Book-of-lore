import { describe, expect, it } from 'vitest'
import { SEGNO_INIZIO, leggiSegno, scriviSegno, togliSegni, trovaSegni } from './segno'

describe('testo in lingua', () => {
  it('va e torna, anche con virgolette', () => {
    const md = scriviSegno({ lingua: 'Elfico "alto"', it: 'vieni <qui> & ora' }, 'tuleth ar nin')
    expect(md).toBe('<span data-lingua="Elfico &quot;alto&quot;" title="vieni &lt;qui&gt; &amp; ora">tuleth ar nin</span>')
    expect(leggiSegno(SEGNO_INIZIO.exec(md)!)).toEqual({ lingua: 'Elfico "alto"', it: 'vieni <qui> & ora', testo: 'tuleth ar nin' })
    expect(scriviSegno({ lingua: 'Nanico' }, 'x')).toBe('<span data-lingua="Nanico">x</span>')
  })
  it('esportazione e testo semplice', () => {
    const md = `Disse ${scriviSegno({ lingua: 'Elfico' }, 'tuleth')} e ${scriviSegno({ lingua: 'Nanico', it: 'no' }, '**kaz**')}.`
    expect(togliSegni(md)).toBe('Disse tuleth e **kaz**.')
    expect(togliSegni(md, true)).toBe('Disse *tuleth* e ***kaz***.')
    expect(trovaSegni(md).map((s) => s.lingua)).toEqual(['Elfico', 'Nanico'])
  })
})
