// Prova col Wikizionario vero (serve internet): ONLINE=1 npx vitest run dictionary.online
import { describe, expect, it } from 'vitest'
import { describedBy, wikiEntries } from './dictionary'

// Node si presenta come «node» e Wikimedia lo blocca: qui facciamo come il browser, che ha il suo
const realFetch = globalThis.fetch
globalThis.fetch = (url, init) => realFetch(url, { ...init, headers: { ...(init?.headers as Record<string, string>), 'User-Agent': 'BookOfLore/0.1 (test)' } })

describe.skipIf(!process.env.ONLINE)('Wikizionario in rete', () => {
  it('parola e forma flessa', async () => {
    const corona = await wikiEntries('corona')
    expect(corona[0].sinonimi).toContain('ghirlanda')
    const petali = await wikiEntries('petali')
    expect(petali.map((e) => e.title)).toContain('petalo')
    console.log('petalo:', petali[1]?.senses[0]?.defs[0])
  }, 20000)

  it('frase: parole che la dicono', async () => {
    for (const [phrase, words] of [
      ['colore del sole', ['colore', 'sole']],
      ["colore dell'oro", ['colore', 'oro']],
      ['insieme dei petali', ['insieme', 'petali']]
    ] as [string, string[]][]) {
      const d = await describedBy(phrase, words)
      console.log(phrase, '→', d.map((x) => `${x.word} (${x.def.slice(0, 50)})`).join(' | '))
      expect(Array.isArray(d)).toBe(true)
    }
  }, 30000)
})
