// Come funziona › Parola finale: regole che cambiano le lettere della parola tradotta (ss → s dove si uniscono due
// pezzi, ss → sy in fondo a una parola sola…), con una prova dal vivo.
import { useMemo, useState } from 'react'
import { DOVE_RITOCCO, QUANDO_RITOCCO, type DoveRitocco, type QuandoRitocco, type Ritocco } from '@shared/lingue/ritocchi'
import { Traduttore, testoDi } from '@shared/lingue/traduttore'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'
import type { Contesto } from './LinguaView'

/** La prova scritta resta finché l'app è aperta, per lingua. */
const ultimaProva = new Map<string, string>()

export function RitocchiParola({ ctx }: { ctx: Contesto }): React.JSX.Element {
  const { lingua } = ctx
  const g = lingua.grammatica
  const regole = g.ritocchi ?? []
  const setRegole = (r: Ritocco[]): void => ctx.salva({ ...lingua, grammatica: { ...g, ritocchi: r } })
  const set = (i: number, r: Partial<Ritocco>): void => setRegole(regole.map((x, j) => (j === i ? { ...x, ...r } : x)))
  const sposta = (i: number, d: -1 | 1): void => {
    const r = [...regole]
    ;[r[i], r[i + d]] = [r[i + d], r[i]]
    setRegole(r)
  }

  const [prova, setProvaState] = useState(ultimaProva.get(ctx.id) ?? '')
  const setProva = (t: string): void => {
    ultimaProva.set(ctx.id, t)
    setProvaState(t)
  }
  // la stessa traduzione senza le regole, per vedere cosa cambiano
  const senzaRegole = useMemo(
    () => new Traduttore(lingua.voci, { ...g, ritocchi: [] }, ctx.s.motore ?? undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lingua]
  )
  const prima = prova.trim() ? testoDi(senzaRegole.daItaliano(prova)) : ''
  const dopo = prova.trim() ? testoDi(ctx.s.traduttore.daItaliano(prova)) : ''

  return (
    <>
      <h3>Regole sulla parola finale</h3>
      <p className="muted">
        Dopo la traduzione certe lettere possono cambiare. Per esempio: <b>ss → s</b> dove si uniscono due pezzi (hethauds + slaon →
        hethaudslaon), <b>ss → sy</b> alla fine di una parola sola, <b>t't → t'e</b> dove si attacca un prefisso. Sono «pezzi uniti» le parole
        a cui il traduttore attacca prefissi, suffissi, legami, articoli o le desinenze dei verbi. Le regole valgono nell'ordine dell'elenco:
        ognuna lavora sul risultato di quelle sopra. I nomi propri non si toccano. Le regole che valgono anche per una parola sola
        cambiano subito anche il dizionario (la parola di prima resta scritta sotto, «da …»): togliendo la regola torna com’era.
      </p>
      <div className="ps-list">
        {regole.map((r, i) => (
          <div className="ps-card" key={i}>
            <div className="ps-row ritocco-row">
              <input className="ps-pezzo" value={r.da} placeholder="ss" aria-label="Lettere da cambiare" onChange={(e) => set(i, { da: e.target.value })} />
              <span>diventa</span>
              <input className="ps-pezzo" value={r.a} placeholder="(niente)" aria-label="Lettere nuove" onChange={(e) => set(i, { a: e.target.value })} />
              <select aria-label="Dove" value={r.dove} onChange={(e) => set(i, { dove: e.target.value as DoveRitocco })}>
                {DOVE_RITOCCO.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.nome}
                  </option>
                ))}
              </select>
              {r.dove !== 'unione' && (
                <select aria-label="In quali parole" value={r.quando} onChange={(e) => set(i, { quando: e.target.value as QuandoRitocco })}>
                  {QUANDO_RITOCCO.map((q) => (
                    <option key={q.id} value={q.id}>
                      {q.nome}
                    </option>
                  ))}
                </select>
              )}
              <span className="ritocco-ordine">
                <button type="button" className="piccolo" title="Prima" disabled={i === 0} onClick={() => sposta(i, -1)}>
                  ↑
                </button>
                <button type="button" className="piccolo" title="Dopo" disabled={i === regole.length - 1} onClick={() => sposta(i, 1)}>
                  ↓
                </button>
              </span>
              <button type="button" className="piccolo ps-del" title="Togli" onClick={() => setRegole(regole.filter((_, j) => j !== i))}>
                ✕
              </button>
            </div>
          </div>
        ))}
        {!regole.length && <p className="muted">Nessuna regola: le parole escono come le dà il dizionario.</p>}
      </div>
      <div className="ps-row">
        <button
          type="button"
          title={titleWith(BS.langAdd, 'Aggiungi una regola')}
          {...buttonAttrs(BS.langAdd)}
          onClick={() => setRegole([...regole, { da: '', a: '', dove: 'unione', quando: 'sempre' }])}
        >
          + Regola
        </button>
      </div>

      <h4>Prova</h4>
      <input className="ritocco-prova" value={prova} placeholder="Scrivi in italiano, es. senza testa" aria-label="Frase di prova" onChange={(e) => setProva(e.target.value)} />
      {prova.trim() && (
        <p className="ritocco-esito">
          {prima === dopo ? (
            <>
              <b>{dopo}</b> <span className="muted">(nessuna regola cambia questa frase)</span>
            </>
          ) : (
            <>
              <s className="muted">{prima}</s> → <b>{dopo}</b>
            </>
          )}
        </p>
      )}
    </>
  )
}
