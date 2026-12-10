// Opzioni › Manoscritto › Correzioni › Ricerca tic: ricerca automatica (con confronto e categorie) o lista personale.

import { TIC_CATEGORIES, type TicSensitivity, type TicSettings, parseTicList } from '@shared/tics'
import { setEditorPrefs, useEditorPrefs } from '../editorPrefs'

export function TicPrefsForm({ onLooks }: { onLooks: () => void }): React.JSX.Element {
  const p = useEditorPrefs()
  const s = p.tics
  const set = (v: Partial<TicSettings>): void => setEditorPrefs({ tics: { ...s, ...v } })
  const auto = s.modo === 'automatica'
  const listCount = parseTicList(s.lista).length

  const seg = <T extends string>(label: string, value: T, options: { v: T; label: string; title?: string }[], onPick: (v: T) => void): React.JSX.Element => (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" title={o.title} aria-checked={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onPick(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  )

  const check = (checked: boolean, title: string, text: string, onChange: (v: boolean) => void, disabled = false): React.JSX.Element => (
    <label className={'pref-check' + (disabled ? ' disabled' : '')}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
    </label>
  )

  return (
    <div className="prefs tic-prefs">
      <fieldset className="pref-group">
        <legend>Tic di scrittura</legend>
        <div className="pref-indent">
          {check(
            p.tic,
            'Evidenzia i tic nel testo',
            'Parole, espressioni e gesti che ripeti in tutto il libro. Si accendono e spengono anche dal menu ☰ dell’editor. Colori e stile in Correzioni.',
            (v) => setEditorPrefs({ tic: v })
          )}
          <p className="pref-text">
            Per vedere tutti i tic di un libro, un capitolo o una scena: tasto destro sul manoscritto › «🔎 Rapporto tic di scrittura».{' '}
            <button type="button" className="link-button" onClick={onLooks}>
              Colori e stile
            </button>
          </p>
        </div>
      </fieldset>

      <fieldset className="pref-group">
        <legend>Come cercarli</legend>
        <div className="pref-indent">
          {seg(
            'Come cercare i tic',
            s.modo,
            [
              { v: 'automatica', label: 'Ricerca automatica', title: 'L’app trova da sola i tic del libro' },
              { v: 'lista', label: 'Lista di tic', title: 'Solo i tic che scrivi tu (la ricerca automatica si spegne)' }
            ],
            (v) => set({ modo: v })
          )}
          <p className="pref-example">
            {auto
              ? 'L’app studia tutto il libro e segna quello che torna troppo spesso.'
              : 'Solo i tic della tua lista: la ricerca automatica è spenta.'}
          </p>
        </div>
      </fieldset>

      {auto ? (
        <>
          <fieldset className="pref-group">
            <legend>Confronto</legend>
            <div className="pref-indent">
              {check(
                s.italiano,
                'Con l’italiano comune',
                'Le parole che usi molto più del normale (lista di frequenze dell’italiano). Trova «improvvisamente», «guardò», «leggermente»…',
                (v) => set({ italiano: v })
              )}
              {check(
                s.testi,
                'Con i tuoi testi',
                'Le espressioni che tornano spesso nei tuoi libri, anche se sono solo tue e nessuna lista le conosce: «si avvicinò», «in quel momento»…',
                (v) => set({ testi: v })
              )}
              {!s.italiano && !s.testi && <p className="pref-text">Con tutti e due spenti restano gesti, verbi filtro, inizi di frase e punteggiatura.</p>}
              <p className="pref-text">Sensibilità: quanti tic mostrare.</p>
              {seg<TicSensitivity>(
                'Sensibilità',
                s.sensibilita,
                [
                  { v: 'bassa', label: 'Bassa', title: 'Solo i tic più evidenti' },
                  { v: 'media', label: 'Media' },
                  { v: 'alta', label: 'Alta', title: 'Anche i tic più leggeri' }
                ],
                (v) => set({ sensibilita: v })
              )}
            </div>
          </fieldset>

          <fieldset className="pref-group">
            <legend>Categorie</legend>
            <div className="pref-indent">
              <p className="pref-text">Cosa cerca la ricerca automatica.</p>
              {TIC_CATEGORIES.map((c) =>
                check(
                  s.categorie[c.id],
                  c.label,
                  c.desc +
                    (c.id === 'parole' && !s.italiano ? ' (serve il confronto con l’italiano comune)' : c.id === 'espressioni' && !s.testi ? ' (serve il confronto con i tuoi testi)' : ''),
                  (v) => set({ categorie: { ...s.categorie, [c.id]: v } }),
                  (c.id === 'parole' && !s.italiano) || (c.id === 'espressioni' && !s.testi)
                )
              )}
            </div>
          </fieldset>
        </>
      ) : (
        <fieldset className="pref-group">
          <legend>La tua lista ({listCount})</legend>
          <div className="pref-indent">
            <p className="pref-text">
              Un tic per riga. Con * alla fine vale per tutte le forme: «sospir*» trova sospirò, sospirando, sospiro. Anche espressioni («scosse la testa») e
              punteggiatura (…, !). Le righe che cominciano con # sono note.
            </p>
            <textarea
              className="tic-list"
              rows={12}
              spellCheck={false}
              value={s.lista}
              placeholder={'annuì\nscosse la testa\nsospir*\nimprovvisamente\n…'}
              aria-label="Lista dei tic"
              onChange={(e) => set({ lista: e.target.value })}
            />
          </div>
        </fieldset>
      )}
      <p className="hint">Vale su questo dispositivo, per tutti i mondi.</p>
    </div>
  )
}
