// La parola com'è dopo ogni passo di Come funziona, presa dal suo viaggio: le parole vere (passo 1), riscritte (2),
// i pezzi presi (3), uniti (4), accorciati o allungati (5), con le regole sulla parola finale (6).
import type { Tappa } from '@shared/lingue/viaggio'

export type PassoNascita = 'fonti' | 'riscrittura' | 'pezzi' | 'unione' | 'lunghezza' | 'finale'

export type Parziale =
  | { tipo: 'testo'; testo: string; manca?: boolean }
  | { tipo: 'lingue'; lingue: { sigla: string; testo: string; ruolo: string }[] }
  | { tipo: 'pezzi'; pezzi: string[] }

const prendi = <T extends Tappa['tipo']>(tappe: Tappa[], tipo: T): Extract<Tappa, { tipo: T }> | undefined =>
  tappe.find((t): t is Extract<Tappa, { tipo: T }> => t.tipo === tipo)

/** La parola dopo un passo della nascita. Se il viaggio non ha quel passo (parola fatta a mano…), la parola finita. */
export function parziale(tappe: Tappa[], passo: PassoNascita): Parziale {
  const fine = prendi(tappe, 'dizionario')?.parola ?? ''
  const partenza = prendi(tappe, 'partenza')
  if (!partenza) return { tipo: 'testo', testo: fine }
  const riscritte = (): Parziale => ({
    tipo: 'lingue',
    lingue: partenza.lingue.map((l) => ({
      sigla: l.lingua,
      ruolo: l.ruolo,
      testo: tappe.find((t): t is Extract<Tappa, { tipo: 'riscrittura' }> => t.tipo === 'riscrittura' && t.codice === l.codice)?.a ?? l.parola
    }))
  })
  const unita = (): string => prendi(tappe, 'unione')?.parola ?? fine
  const lunga = (): string => prendi(tappe, 'taglio')?.dopo ?? prendi(tappe, 'allungata')?.dopo ?? unita()
  switch (passo) {
    case 'fonti':
      return { tipo: 'lingue', lingue: partenza.lingue.map((l) => ({ sigla: l.lingua, ruolo: l.ruolo, testo: l.parola })) }
    case 'riscrittura':
      return riscritte()
    case 'pezzi': {
      const mischia = prendi(tappe, 'mischia')
      const pezzi = mischia ? mischia.dopo.filter(Boolean) : tappe.flatMap((t) => (t.tipo === 'pezzo' ? [t.pezzo] : []))
      return pezzi.length ? { tipo: 'pezzi', pezzi } : riscritte()
    }
    case 'unione':
      return { tipo: 'testo', testo: unita() }
    case 'lunghezza':
      return { tipo: 'testo', testo: lunga() }
    case 'finale':
      return { tipo: 'testo', testo: prendi(tappe, 'parolaFinale')?.dopo ?? lunga() }
  }
}

/** Il parziale come testo semplice (per i titoli e i test). */
export function testoParziale(p: Parziale): string {
  if (p.tipo === 'testo') return p.testo
  if (p.tipo === 'pezzi') return p.pezzi.join(' + ')
  return p.lingue.map((l) => `${l.sigla} ${l.testo}`).join(' · ')
}
