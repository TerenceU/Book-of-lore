// Il viaggio di una parola tradotta (Traduci e la finestra «Come si traduce»).
import { useMemo, useState } from 'react'
import type { Pezzo, Traduzione } from '@shared/lingue/traduttore'
import { NOMI_TAPPE, parolaDopo, viaggioVoce } from '@shared/lingue/viaggio'
import { ViaggioParola } from './ViaggioParola'
import type { Contesto } from './LinguaView'

/** Il viaggio di una parola tradotta: dall'italiano al testo; nella tappa «voce» anche come è nata la parola del dizionario. */
export function ViaggioTradotto({
  ctx,
  p,
  onApriVoce,
  onChiudi
}: {
  ctx: Contesto
  p: Pezzo
  onApriVoce?: (i: number) => void
  onChiudi?: () => void
}): React.JSX.Element {
  const regole = ctx.lingua.grammatica.ritocchi
  const primo = p.viaggio?.[0]
  const it = primo?.tipo === 'italiano' ? primo.testo : ''
  return (
    <div className="lingua-viaggio-parola">
      <div className="lingua-viaggio-titolo">
        <strong>
          {it ? `«${it}» → ` : ''}«{p.testo}»
        </strong>
        {onChiudi && (
          <button type="button" className="piccolo" title="Chiudi" onClick={onChiudi}>
            ✕
          </button>
        )}
      </div>
      <ViaggioParola
        tappe={p.viaggio ?? []}
        regole={regole}
        pannello={(k) => (k === 'voce' && p.voce !== undefined ? <NascitaVoce ctx={ctx} i={p.voce} onApriVoce={onApriVoce} /> : null)}
      />
    </div>
  )
}

/** Come è nata una parola del dizionario (dentro la tappa «voce» del viaggio di una traduzione). */
function NascitaVoce({ ctx, i, onApriVoce }: { ctx: Contesto; i: number; onApriVoce?: (i: number) => void }): React.JSX.Element | null {
  const [aperta, setAperta] = useState(false)
  const v = ctx.lingua.voci[i]
  const regole = ctx.lingua.grammatica.ritocchi
  const tappe = useMemo(() => (v ? viaggioVoce(v, ctx.s.motore, regole) : []), [v, ctx.s.motore, regole])
  if (!v) return null
  return (
    <div className="lingua-viaggio">
      <div className="lingua-viaggio-azioni">
        <button type="button" className="piccolo" aria-expanded={aperta} onClick={() => setAperta(!aperta)}>
          {aperta ? '▾' : '▸'} Come è nata «{v.parola}»
        </button>
        {onApriVoce && (
          <button type="button" className="piccolo" onClick={() => onApriVoce(i)}>
            Apri nel dizionario
          </button>
        )}
      </div>
      {aperta && <ViaggioParola tappe={tappe} regole={regole} />}
    </div>
  )
}

type TappaTradotta = NonNullable<Pezzo['viaggio']>[number]

/** Le parole italiane che finiscono in un pezzo: quella principale e quelle attaccate (davanti o dietro). */
export function italianeDi(p: Pezzo): { testo: string; come?: string }[] {
  const v = p.viaggio ?? []
  const primo = v[0]
  const davanti: { testo: string; come?: string }[] = []
  const dietro: { testo: string; come?: string }[] = []
  for (const t of v) {
    if (t.tipo === 'articolo') davanti.push({ testo: t.italiano, come: 'articolo' })
    if (t.tipo !== 'attacco') continue
    if (t.speciale === 'prefisso' || t.speciale === 'articolo') davanti.push({ testo: t.italiano, come: t.speciale })
    else {
      dietro.push({ testo: t.italiano, come: t.speciale })
      const altra = t.altra?.[0]
      if (altra?.tipo === 'italiano') dietro.push(...italianeDi({ ...p, viaggio: t.altra }))
    }
  }
  const main = primo?.tipo === 'italiano' ? [{ testo: primo.testo }] : []
  return [...davanti, ...main, ...dietro]
}

/** Il nome corto di una tappa nella colonna di una parola. */
function nomeCorto(t: TappaTradotta): string {
  if (t.tipo === 'attacco') return `+ ${t.italiano}`
  if (t.tipo === 'articolo') return `+ ${t.italiano}`
  if (t.tipo === 'voce') return 'dizionario'
  if (t.tipo === 'coniugazione') return t.persona ? `${t.tempo}, ${t.persona}` : t.tempo
  if (t.tipo === 'parolaFinale') return 'parola finale'
  return NOMI_TAPPE[t.tipo].toLowerCase()
}

const NOMI_TIPO: Record<Pezzo['tipo'], string> = { ok: 'tradotta', approx: 'dedotta', ignoto: 'manca', nome: 'nome proprio' }

/**
 * Tutta la frase in un riquadro: una colonna per parola, dall'italiano (con le parole attaccate) alla parola scritta,
 * passando per ogni cambio; anche le parole che spariscono. Clic su una colonna: il suo viaggio per intero, sotto.
 */
export function ViaggioFrase({ ctx, r, onApriVoce }: { ctx: Contesto; r: Traduzione; onApriVoce?: (i: number) => void }): React.JSX.Element {
  const [aperta, setAperta] = useState<number | null>(null)
  const colonne: React.ReactNode[] = []
  const segno = (sep: string, k: string): void => {
    const s = sep.replace(/[\s-]+/g, '')
    if (s) colonne.push(<span key={k} className="vf-segno">{s}</span>)
  }
  const tolte = (n: number): void =>
    (r.tolte ?? [])
      .filter((t) => t.prima === n)
      .forEach((t, j) =>
        colonne.push(
          <div key={`t${n}-${j}`} className="vf-colonna vf-tolta" title={t.perche}>
            <span className="vf-it">
              <del>{t.testo}</del>
            </span>
            <span className="vf-finale">
              <span className="vf-parola">—</span>
              <span className="vg-nome">{t.perche}</span>
            </span>
          </div>
        )
      )
  r.pezzi.forEach((p, n) => {
    tolte(n)
    segno(p.sep, `s${n}`)
    const passi = (p.viaggio ?? []).filter((t) => t.tipo !== 'italiano' && parolaDopo(t) !== null)
    const ultimo = passi[passi.length - 1]
    const it = italianeDi(p)
    colonne.push(
      <button
        key={`p${n}`}
        type="button"
        className={`vf-colonna lt-${p.tipo}${aperta === n ? ' aperta' : ''}`}
        aria-expanded={aperta === n}
        title="Clic: il viaggio di questa parola"
        onClick={() => setAperta(aperta === n ? null : n)}
      >
        <span className="vf-it">
          {it.length
            ? it.map((w, j) => (
                <span key={j} className={w.come ? 'vf-attaccata' : undefined} title={w.come}>
                  {w.testo}
                </span>
              ))
            : '—'}
        </span>
        {passi.slice(0, -1).map((t, j) => (
          <span key={j} className="vf-passo">
            <span className="vf-giu" aria-hidden="true">
              ↓
            </span>
            <span className="vf-parola">{parolaDopo(t)}</span>
            <span className="vg-nome">{nomeCorto(t)}</span>
          </span>
        ))}
        <span className="vf-finale">
          <span className="vf-giu" aria-hidden="true">
            ↓
          </span>
          <span className="vf-parola">{p.testo}</span>
          <span className="vg-nome">{ultimo ? nomeCorto(ultimo) : NOMI_TIPO[p.tipo]}</span>
        </span>
      </button>
    )
  })
  tolte(r.pezzi.length)
  segno(r.coda, 'coda')
  const pa = aperta !== null ? r.pezzi[aperta] : undefined
  return (
    <div className="lingua-viaggio-frase">
      <div className="vf-frase">{colonne}</div>
      {pa?.viaggio?.length ? <ViaggioTradotto ctx={ctx} p={pa} onApriVoce={onApriVoce} onChiudi={() => setAperta(null)} /> : null}
    </div>
  )
}
