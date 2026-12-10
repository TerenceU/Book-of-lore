// Riquadro della scheda di una lingua: com'è costruita (automatica o manuale) e quante parole ha.
// Il tipo si sceglie nella finestra iniziale e si cambia dal menu in alto a destra (lingue/LinguaModo).
import { useLingua } from '../lingueStore'
import { DESCRIZIONE } from './lingue/LinguaModo'

export function LinguaPanel({ id }: { id: string }): React.JSX.Element {
  const lingua = useLingua(id)
  return (
    <details open className="panel lingua-panel">
      <summary>Lingua</summary>
      {lingua === undefined ? (
        <p className="muted">Caricamento…</p>
      ) : lingua === null ? (
        <p className="muted">Non hai ancora scelto come costruirla: usa il menu «Lingua» in alto a destra.</p>
      ) : (
        <div className="lingua-info">
          <p>
            <strong>{lingua.modo === 'automatica' ? 'Lingua automatica' : 'Lingua manuale'}</strong> ·{' '}
            {lingua.voci.length === 1 ? '1 parola' : `${lingua.voci.length} parole`}
          </p>
          <p className="muted">{DESCRIZIONE[lingua.modo]}</p>
        </div>
      )}
    </details>
  )
}
