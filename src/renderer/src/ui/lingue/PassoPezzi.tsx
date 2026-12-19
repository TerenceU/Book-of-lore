// Passo 3 di Come funziona: una card per lingua. Per ogni ruolo che la lingua ha (inizio, metà, fine) si sceglie da
// dove prendere il pezzo (dall'inizio, dal centro, dalla fine), se lettere o sillabe, quante, e da quale partire.
// Sotto, la parola di prova in quella lingua con il pezzo preso in evidenza.
import { descriviPresa, indiciPresa, presaDiBase, type Fusione, type Presa, type PreseLingua } from '@shared/lingue/fusione'
import { fontiPerForgia } from '@shared/lingue/generatore'
import type { Contesto } from './LinguaView'
import { carteLingue } from './PassoOrigine'

type RuoloPresa = 'inizio' | 'mezzo' | 'fine'
const NOMI: Record<RuoloPresa, string> = { inizio: 'Inizio', mezzo: 'Metà', fine: 'Fine' }

/** I ruoli che una lingua ha in qualche gruppo, nell'ordine inizio, metà, fine. */
export function ruoliDellaLingua(f: Fusione, codice: string): RuoloPresa[] {
  const g = f.gruppiCampi
  return [
    ...(g.some((x) => x.radice.includes(codice)) ? ['inizio' as const] : []),
    ...(g.some((x) => (x.mezzo ?? []).includes(codice)) ? ['mezzo' as const] : []),
    ...(g.some((x) => x.mescola.includes(codice)) ? ['fine' as const] : [])
  ]
}

/** La presa che vale adesso per una lingua in un ruolo: la sua, o quella dalle vecchie lettere scelte, o quella di base. */
export function presaAttuale(f: Fusione, codice: string, r: RuoloPresa): Presa {
  const p = f.prese?.[codice]?.[r]
  if (p) return p
  const vecchio = f.pezzi?.[codice]
  if (vecchio) return { da: 'inizio', unita: 'lettere', quante: vecchio.a - vecchio.da + 1, ...(vecchio.da > 1 ? { parti: vecchio.da } : {}) }
  return presaDiBase(r, f.nascita)
}

/**
 * Cambia la presa di una lingua in un ruolo. Se la lingua aveva le vecchie lettere scelte, diventano prese per tutti i
 * suoi ruoli (così niente cambia negli altri) e il vecchio modo si toglie. `null`: torna come sceglie il motore.
 */
export function cambiaPresa(f: Fusione, codice: string, r: RuoloPresa, p: Presa | null): Fusione {
  const vecchio = f.pezzi?.[codice]
  const prima: PreseLingua = { ...(f.prese?.[codice] ?? {}) }
  if (vecchio) {
    for (const x of ruoliDellaLingua(f, codice)) prima[x] ??= presaAttuale(f, codice, x)
    if (vecchio.mischia && prima.mischia === undefined) prima.mischia = true
  }
  if (p) prima[r] = p
  else delete prima[r]
  return conPrese(f, codice, prima)
}

export function cambiaMischia(f: Fusione, codice: string, si: boolean): Fusione {
  const vecchio = f.pezzi?.[codice]
  const prima: PreseLingua = { ...(f.prese?.[codice] ?? {}) }
  if (vecchio) for (const x of ruoliDellaLingua(f, codice)) prima[x] ??= presaAttuale(f, codice, x)
  if (si) prima.mischia = true
  else delete prima.mischia
  return conPrese(f, codice, prima)
}

function conPrese(f: Fusione, codice: string, pl: PreseLingua): Fusione {
  const prese = { ...(f.prese ?? {}) }
  if (Object.keys(pl).length) prese[codice] = pl
  else delete prese[codice]
  const pezzi = f.pezzi ? Object.fromEntries(Object.entries(f.pezzi).filter(([c]) => c !== codice)) : undefined
  const n: Fusione = { ...f, prese: Object.keys(prese).length ? prese : undefined, pezzi: pezzi && Object.keys(pezzi).length ? pezzi : undefined }
  if (!n.prese) delete n.prese
  if (!n.pezzi) delete n.pezzi
  return n
}

/** Una scelta fra pochi valori, a pulsanti. */
function Scelte<T extends string | number>({ valore, scelte, onChange, aria }: { valore: T; scelte: { id: T; nome: string }[]; onChange: (v: T) => void; aria: string }): React.JSX.Element {
  return (
    <span className="pp-scelte" role="radiogroup" aria-label={aria}>
      {scelte.map((c) => (
        <button key={String(c.id)} type="button" role="radio" aria-checked={valore === c.id} className={valore === c.id ? 'on' : ''} onClick={() => onChange(c.id)}>
          {c.nome}
        </button>
      ))}
    </span>
  )
}

/** La parola della lingua con il pezzo preso in evidenza. */
function Anteprima({ ctx, codice, p, parola }: { ctx: Contesto; codice: string; p: Presa; parola: string | undefined }): React.JSX.Element {
  const m = ctx.s.motore
  if (!m || !parola) return <span className="muted">—</span>
  const t = m.trascrivi(codice, parola)
  if (p.unita === 'sillabe' && p.quante === 0) return <span className="pp-parola">{t}</span>
  const U = p.unita === 'sillabe' ? m.sillabe(t) : m.lettere(t)
  const [i, j] = indiciPresa(U.length, p)
  return (
    <span className="pp-parola">
      <span className="pp-via">{U.slice(0, i).join('')}</span>
      <strong className="pp-preso">{U.slice(i, j).join('')}</strong>
      <span className="pp-via">{U.slice(j).join('')}</span>
    </span>
  )
}

function Ruolo({ ctx, codice, r, f, parola }: { ctx: Contesto; codice: string; r: RuoloPresa; f: Fusione; parola: string | undefined }): React.JSX.Element {
  const p = presaAttuale(f, codice, r)
  const sua = !!f.prese?.[codice]?.[r] || !!f.pezzi?.[codice]
  const set = (n: Partial<Presa>): void => {
    const q: Presa = { ...p, ...n }
    if (q.da === 'centro') delete q.parti
    // «da sole» solo dal lato naturale del ruolo
    if (q.unita === 'sillabe' && q.quante === 0 && (r === 'mezzo' || q.da !== r)) q.quante = 1
    if (q.unita === 'lettere' && q.quante < 1) q.quante = 3
    if (q.unita === 'sillabe' && q.quante > 4) q.quante = 2
    ctx.salva({ ...ctx.lingua, fusione: cambiaPresa(f, codice, r, q) })
  }
  const puoDaSole = r !== 'mezzo' && p.da === r
  return (
    <div className="pp-ruolo">
      <div className="pp-ruolo-testa">
        <strong>{NOMI[r]}</strong>
        <span className="muted">{descriviPresa(p)}</span>
        {sua && (
          <button type="button" className="piccolo" title="Torna come sceglie il motore" onClick={() => ctx.salva({ ...ctx.lingua, fusione: cambiaPresa(f, codice, r, null) })}>
            ↺
          </button>
        )}
      </div>
      <div className="pp-riga">
        <span className="pp-etichetta">Da</span>
        <Scelte
          valore={p.da}
          aria={`${NOMI[r]}: da dove`}
          scelte={[
            { id: 'inizio', nome: 'inizio' },
            { id: 'centro', nome: 'centro' },
            { id: 'fine', nome: 'fine' }
          ]}
          onChange={(da) => set({ da })}
        />
      </div>
      <div className="pp-riga">
        <span className="pp-etichetta">Prendi</span>
        {p.unita === 'lettere' ? (
          <input
            type="number"
            className="pp-num"
            min={1}
            max={20}
            value={p.quante}
            aria-label={`${NOMI[r]}: quante lettere`}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value))
              if (v >= 1 && v <= 20) set({ quante: v })
            }}
          />
        ) : (
          <Scelte
            valore={p.quante}
            aria={`${NOMI[r]}: quante sillabe`}
            scelte={[...(puoDaSole ? [{ id: 0, nome: 'da sole' }] : []), { id: 1, nome: '1' }, { id: 2, nome: '2' }, { id: 3, nome: '3' }]}
            onChange={(quante) => set({ quante })}
          />
        )}
        <Scelte
          valore={p.unita}
          aria={`${NOMI[r]}: lettere o sillabe`}
          scelte={[
            { id: 'lettere', nome: 'lettere' },
            { id: 'sillabe', nome: 'sillabe' }
          ]}
          onChange={(unita) => set({ unita, quante: unita === 'lettere' ? 3 : puoDaSole ? 0 : 1 })}
        />
      </div>
      {p.da !== 'centro' && !(p.unita === 'sillabe' && p.quante === 0) && (
        <div className="pp-riga">
          <span className="pp-etichetta">Parti dalla</span>
          <input
            type="number"
            className="pp-num"
            min={1}
            max={20}
            value={p.parti ?? 1}
            aria-label={`${NOMI[r]}: da quale ${p.unita === 'sillabe' ? 'sillaba' : 'lettera'} partire`}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value))
              if (v >= 1 && v <= 20) set({ parti: v > 1 ? v : undefined })
            }}
          />
          <span className="muted">
            ª {p.unita === 'sillabe' ? 'sillaba' : 'lettera'} {p.da === 'fine' ? 'dalla fine' : "dall'inizio"}
          </span>
        </div>
      )}
      <div className="pp-anteprima">
        <Anteprima ctx={ctx} codice={codice} p={p} parola={parola} />
      </div>
    </div>
  )
}

export function PassoPezzi({ ctx, prova }: { ctx: Contesto; prova: string }): React.JSX.Element | null {
  const f = ctx.lingua.fusione
  if (!f) return null
  const scelte = carteLingue(ctx).filter((c) => c.so)
  const w = prova.trim().toLowerCase().split(/[^\p{L}'’]+/u).filter(Boolean)[0] ?? ''
  const fonti = w ? fontiPerForgia(ctx.voc, w)?.fonti : undefined
  if (!scelte.length) return <p className="muted">Non hai ancora scelto nessuna lingua: torna al passo 1.</p>
  return (
    <>
      <p className="muted">
        Per ogni lingua e per ogni suo ruolo: da dove prendere il pezzo, quanto, e da dove partire. {w && <>Sotto, «{w}» in quella lingua con il pezzo preso.</>}
      </p>
      <div className="pp-griglia">
        {scelte.map((c) => {
          const codice = c.codice!
          const ruoli = ruoliDellaLingua(f, codice)
          const mischia = f.prese?.[codice]?.mischia ?? f.pezzi?.[codice]?.mischia ?? false
          return (
            <div key={codice} className="lc-carta scelta pp-carta" style={{ '--c': c.colore } as React.CSSProperties}>
              <div className="pp-testa">
                <span className="lc-sigla">{c.sigla}</span>
                <span className="lc-nome">{c.nome}</span>
              </div>
              {ruoli.length ? (
                ruoli.map((r) => <Ruolo key={r} ctx={ctx} codice={codice} r={r} f={f} parola={fonti?.[codice]} />)
              ) : (
                <p className="muted pp-vuota">Nessun ruolo: sceglilo al passo 1.</p>
              )}
              {ruoli.length > 0 && (
                <label className="lingua-check pp-mischia">
                  <input type="checkbox" checked={mischia} onChange={(e) => ctx.salva({ ...ctx.lingua, fusione: cambiaMischia(f, codice, e.target.checked) })} />
                  Mischia le lettere prese (consonanti e vocali alternate)
                </label>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
