// Come funziona › Coniugazioni: per ogni tempo dell'italiano, come inizia e finisce la parola a ogni persona.
import { eVerbo, chiaveIt } from '@shared/lingue/italiano'
import { PERSONE, TEMPI, paradigma, type Coniugazione, type Tempo } from '@shared/lingue/coniugazioni'
import type { Grammatica, Voce } from '@shared/lingue/lingua'

/** Un verbo del dizionario per gli esempi (essere, se c'è). */
function verboEsempio(voci: Voce[]): { it: string; parola: string } | null {
  let primo: { it: string; parola: string } | null = null
  for (const v of voci) {
    if (!v.parola) continue
    for (const alt of v.it.split('|')) {
      const k = chiaveIt(alt)
      if (k === 'essere') return { it: k, parola: v.parola }
      if (!primo && eVerbo(k) && !k.includes(' ')) primo = { it: k, parola: v.parola }
    }
  }
  return primo
}

/** La forma italiana di un tempo e una persona: «fui» per essere, passato remoto, io. */
function formaItaliana(inf: string, tempo: Tempo, persona?: number): string {
  for (const [f, an] of paradigma(inf)) if (an.some((a) => a.tempo === tempo && a.persona === persona)) return f
  return ''
}

export function Coniugazioni({ g, voci, setG }: { g: Grammatica; voci: Voce[]; setG: (p: Partial<Grammatica>) => void }): React.JSX.Element {
  const cs = g.coniugazioni ?? []
  const set = (n: Coniugazione[]): void => setG({ coniugazioni: n })
  const mancanti = TEMPI.filter((t) => !cs.some((c) => c.tempo === t.id))
  const es = verboEsempio(voci)
  const aggiungi = (tempo: Tempo): void => {
    const n = TEMPI.find((t) => t.id === tempo)!.persone ? 6 : 1
    // in ordine come nell'elenco dei tempi
    const nuove = [...cs, { tempo, persone: Array.from({ length: n }, () => ({})) }]
    set(TEMPI.flatMap((t) => nuove.filter((c) => c.tempo === t.id)))
  }
  const setRiga = (tempo: Tempo, i: number, p: { inizio?: string; fine?: string }): void =>
    set(cs.map((c) => (c.tempo !== tempo ? c : { ...c, persone: c.persone.map((r, j) => (j === i ? { ...r, ...p } : r)) })))
  return (
    <div className="lingua-coniugazioni">
      <p className="muted">
        Il traduttore riconosce il tempo e la persona dei verbi italiani (io sono, io sarò, loro furono…). Per ogni tempo che aggiungi scegli come
        inizia e come finisce la parola a ogni persona: così «io sono» e «io sarò» diventano parole diverse. Un tempo che non c'è, o una casella
        vuota, lascia la parola com'è. Quando la forma italiana va bene per più persone (sono = io o loro) decide il pronome davanti.
      </p>
      {cs.map((c) => {
        const t = TEMPI.find((x) => x.id === c.tempo)!
        return (
          <section key={c.tempo} className="cg-card">
            <header>
              <b>{t.nome}</b> <span className="muted">({t.esempio})</span>
              <button
                type="button"
                className="piccolo"
                title={`Togli ${t.nome}`}
                aria-label={`Togli ${t.nome}`}
                onClick={() => set(cs.filter((x) => x.tempo !== c.tempo))}
              >
                ✕
              </button>
            </header>
            <table className="cg-table">
              <thead>
                <tr>
                  {t.persone && <th>Persona</th>}
                  <th>Inizio</th>
                  <th>Fine</th>
                  {es && <th>Esempio</th>}
                </tr>
              </thead>
              <tbody>
                {c.persone.map((r, i) => {
                  const p = t.persone ? i : undefined
                  const it = es ? formaItaliana(es.it, c.tempo, p) : ''
                  const chi = t.persone ? PERSONE[i] : ''
                  return (
                    <tr key={i}>
                      {t.persone && <td className="cg-persona">{chi}</td>}
                      <td>
                        <input
                          value={r.inizio ?? ''}
                          placeholder="—"
                          aria-label={`Inizio, ${t.nome}${chi ? ', ' + chi : ''}`}
                          onChange={(e) => setRiga(c.tempo, i, { inizio: e.target.value || undefined })}
                        />
                      </td>
                      <td>
                        <input
                          value={r.fine ?? ''}
                          placeholder="—"
                          aria-label={`Fine, ${t.nome}${chi ? ', ' + chi : ''}`}
                          onChange={(e) => setRiga(c.tempo, i, { fine: e.target.value || undefined })}
                        />
                      </td>
                      {es && (
                        <td className="cg-esempio">
                          {it && (
                            <>
                              <span className="muted">{(t.persone ? chi.split(',')[0] + ' ' : '') + it} →</span>{' '}
                              {r.inizio?.trim() && <b>{r.inizio.trim()}</b>}
                              {es.parola}
                              {r.fine?.trim() && <b>{r.fine.trim()}</b>}
                            </>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        )
      })}
      <div className="cg-aggiungi">
        {mancanti.map((t) => (
          <button key={t.id} type="button" className="piccolo" title={t.esempio} onClick={() => aggiungi(t.id)}>
            + {t.nome}
          </button>
        ))}
      </div>
    </div>
  )
}
