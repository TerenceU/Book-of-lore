// Passo 2 di Come funziona: le card delle sole lingue scelte. Aprendone una, la card si allarga e diventa una finestra
// con tutte le sue impostazioni (parole, regole per riscriverle, nome e sigla).
import { useState } from 'react'
import { trascrivi } from '@shared/lingue/trascrivi'
import type { Sorgente } from '@shared/lingue/sorgenti'
import { Modal } from '../dialogs'
import type { Contesto } from './LinguaView'
import { conParole, esempi, SorgenteCorpo } from './LinguaSorgenti'
import { carteLingue } from './PassoOrigine'

export function PassoRiscrittura({ ctx }: { ctx: Contesto }): React.JSX.Element {
  const scelte = carteLingue(ctx).filter((c) => c.so)
  /** La lingua aperta e da dove parte l'animazione (il centro della card rispetto al centro della finestra). */
  const [aperta, setAperta] = useState<{ codice: string; dx: number; dy: number } | null>(null)
  const sorgenti = ctx.lingua.sorgenti ?? []
  const so = aperta ? sorgenti.find((s) => s.codice === aperta.codice) : undefined
  const cambia = (n: Sorgente): void => ctx.salva({ ...ctx.lingua, sorgenti: sorgenti.map((s) => (s.codice === n.codice ? n : s)) })
  if (!scelte.length) return <p className="muted">Non hai ancora scelto nessuna lingua: torna al passo 1.</p>
  return (
    <>
      <p className="muted">Apri una lingua per vedere le sue parole e cambiare come si riscrivono.</p>
      <div className="lc-griglia">
        {scelte.map((c) => {
          const s = conParole(c.so!)
          const es = esempi(s, ctx.voc).slice(0, 2)
          return (
            <button
              key={c.codice}
              type="button"
              className="lc-carta scelta lc-apri"
              style={{ '--c': c.colore } as React.CSSProperties}
              aria-haspopup="dialog"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setAperta({ codice: c.codice!, dx: r.left + r.width / 2 - window.innerWidth / 2, dy: r.top + r.height / 2 - window.innerHeight / 2 })
              }}
            >
              <span className="lc-sigla">{c.sigla}</span>
              <span className="lc-nome">{c.nome}</span>
              <span className="lc-esempi">
                {es.length
                  ? es.map(([it, p]) => (
                      <span key={it}>
                        {p} → <strong>{trascrivi(p, s.passi) || '—'}</strong>
                      </span>
                    ))
                  : 'nessuna parola'}
              </span>
              <span className="lc-tag">
                {s.passi.length} regol{s.passi.length === 1 ? 'a' : 'e'}
              </span>
            </button>
          )
        })}
      </div>
      {aperta && so && (
        <Modal
          title={so.nome}
          wide
          className="da-card"
          style={{ '--dx': `${aperta.dx}px`, '--dy': `${aperta.dy}px` } as React.CSSProperties}
          onClose={() => setAperta(null)}
        >
          <SorgenteCorpo ctx={ctx} so={so} onChange={cambia} />
          <div className="modal-buttons">
            <button type="button" className="primary" onClick={() => setAperta(null)}>
              Fatto
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}
