// Opzioni › Manoscritto › Correzioni: correzione automatica, ortografia, consigli di stile, quanto sono severe
// le ripetizioni e come appare ogni segnalazione (colorata o sottolineata, e il colore).

import { DEFAULT_LOOKS, MARKS, MARK_MODES, type MarkDef } from '@shared/marks'
import { setEditorPrefs, useEditorPrefs } from '../editorPrefs'
import { CorrectionPrefsFields } from './EditorPrefsForm'

export function MarksPrefsForm({ onPersonal }: { onPersonal: () => void }): React.JSX.Element {
  const p = useEditorPrefs()
  const groups = [...new Set(MARKS.map((m) => m.group))]

  const row = (m: MarkDef): React.JSX.Element => {
    const look = p.aspetto[m.id]
    const set = (v: Partial<typeof look>): void => setEditorPrefs({ aspetto: { ...p.aspetto, [m.id]: { ...look, ...v } } })
    return (
      <div className="mark-row" key={m.id}>
        <div className="mark-name">
          <b>{m.label}</b>
          <span className={'mark-sample ' + m.cls}>{m.example}</span>
        </div>
        <div className="seg mark-modes" role="radiogroup" aria-label={`Aspetto: ${m.label}`}>
          {MARK_MODES.map((mode) => (
            <button key={mode.id} type="button" role="radio" aria-checked={look.modo === mode.id} className={look.modo === mode.id ? 'on' : ''} onClick={() => set({ modo: mode.id })}>
              {mode.label}
            </button>
          ))}
        </div>
        <input type="color" value={look.colore} aria-label={`Colore: ${m.label}`} onChange={(e) => set({ colore: e.target.value })} />
      </div>
    )
  }

  return (
    <div className="prefs marks-prefs">
      <CorrectionPrefsFields onPersonal={onPersonal} />
      <fieldset className="pref-group">
        <legend>Ripetizioni</legend>
        <div className="pref-indent">
          <p className="pref-text">Dove contare la stessa parola usata più volte.</p>
          <div className="seg" role="radiogroup" aria-label="Dove contare le ripetizioni">
            {[
              { v: 'frase' as const, label: 'Nella stessa frase', title: 'Più blando: segna solo le parole ripetute dentro una frase' },
              { v: 'paragrafo' as const, label: 'Nello stesso paragrafo', title: 'Più severo: segna le parole ripetute in tutto il paragrafo' }
            ].map((o) => (
              <button
                key={o.v}
                type="button"
                role="radio"
                title={o.title}
                aria-checked={p.ripetizioniAmbito === o.v}
                className={p.ripetizioniAmbito === o.v ? 'on' : ''}
                onClick={() => setEditorPrefs({ ripetizioniAmbito: o.v })}
              >
                {o.label}
              </button>
            ))}
          </div>
          <p className="pref-example">
            {p.ripetizioniAmbito === 'frase'
              ? 'Più blando: «La corona brillava, e la corona…» sì; una parola ripetuta in due frasi diverse no.'
              : 'Più severo: ogni parola usata due volte nello stesso paragrafo, anche in frasi diverse.'}
          </p>
          {!p.stile || !p.stileRipetizioni ? <p className="pref-text">Le ripetizioni si vedono quando sono accesi i consigli di stile e le ripetizioni (qui sopra, o dal menu ☰ dell'editor).</p> : null}
        </div>
      </fieldset>

      {groups.map((g) => (
        <fieldset className="pref-group" key={g}>
          <legend>Aspetto: {g.toLowerCase()}</legend>
          <div className="mark-rows">{MARKS.filter((m) => m.group === g).map(row)}</div>
        </fieldset>
      ))}

      <p className="hint">
        <button type="button" className="link-button" onClick={() => setEditorPrefs({ aspetto: DEFAULT_LOOKS })}>
          Rimetti l'aspetto di partenza
        </button>{' '}
        Vale su questo dispositivo, per tutti i mondi.
      </p>
    </div>
  )
}
