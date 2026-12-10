// Opzioni › Manoscritto › Editor di testo (virgolette, nomi del Mondo) e le caselle di Correzioni
// (correzione automatica, ortografia, consigli di stile).

import { DEFAULT_TYPE_COLORS, type QuoteStyle, userFixList } from '@shared/autocorrect'
import { TYPES } from '@shared/schema'
import { useState } from 'react'
import { setEditorPrefs, useEditorPrefs } from '../editorPrefs'
import { QuotesDialog } from './QuotesDialog'

const QUOTES: { id: QuoteStyle; label: string; example: string }[] = [
  { id: 'caporali', label: '« »', example: '«Ciao», disse. «Mi ha detto “vieni”.»' },
  { id: 'alte', label: '“ ”', example: '“Ciao”, disse. “Mi ha detto ‘vieni’.”' },
  { id: 'dritte', label: '" "', example: '"Ciao", disse. "Mi ha detto ‘vieni’."' }
]

type CheckKey = 'maiuscole' | 'correzioni' | 'apostrofo' | 'punteggiatura' | 'ortografia' | 'accenti' | 'frasi' | 'dubbi' | 'stile' | 'stileFrasi' | 'stileAvverbi' | 'stileSemplici' | 'stilePassivo' | 'stileRipetizioni' | 'battitura' | 'mondo'

/** Una casella d'opzione con titolo e spiegazione. */
function usePrefCheck(): (key: CheckKey, title: string, text: string) => React.JSX.Element {
  const p = useEditorPrefs()
  return (key, title, text) => (
    <label className="pref-check">
      <input type="checkbox" checked={p[key]} onChange={(e) => setEditorPrefs({ [key]: e.target.checked })} />
      <span>
        <b>{title}</b>
        <small>{text}</small>
      </span>
    </label>
  )
}

/** Opzioni › Manoscritto › Correzioni: correzione automatica, ortografia, consigli di stile. */
export function CorrectionPrefsFields({ onPersonal }: { onPersonal: () => void }): React.JSX.Element {
  const p = useEditorPrefs()
  const check = usePrefCheck()
  return (
    <>
      <fieldset className="pref-group">
        <legend>Correzione automatica mentre scrivi</legend>
        <div className="pref-indent">
          {check('maiuscole', 'Maiuscola a inizio frase', 'Dopo . ! ? e a inizio paragrafo, anche con le accentate (é → É). Non dopo «ecc.», «dott.», iniziali e puntini.')}
          {check('correzioni', 'Correggi gli errori comuni', 'perchè → perché, pò → po’, qual’è → qual è, un’altro → un altro, DOmani → Domani…')}
          <div className="pref-indent pref-personal-link">
            <b>Correzioni personali</b>
            <small>
              {personalCount(p.personali)} parole. Per ogni parola giusta, i modi sbagliati in cui ti capita di scriverla (Pavonir ← pavonr, pavnoir).{' '}
              <button type="button" className="link-button" onClick={onPersonal}>
                Apri l'elenco
              </button>
            </small>
          </div>
          {check(
            'battitura',
            'Correggi gli errori di battitura',
            'Col primo suggerimento del dizionario, solo se manca, avanza o è scambiata una lettera: Coem → Come, sarrebbe → sarebbe, dier → dire. I nomi in maiuscolo a metà frase non si toccano.'
          )}
          {check('apostrofo', 'Apostrofo tipografico', 'l\'ora → l’ora, e E\' → È.')}
          {check('punteggiatura', 'Puntini e lineetta', '... → …   e   -- → —')}
        </div>
      </fieldset>

      <fieldset className="pref-group">
        <legend>Ortografia</legend>
        <div className="pref-indent">
          {check(
            'ortografia',
            'Sottolinea gli errori',
            'In rosso le parole che non sono nel dizionario italiano, in blu le forme da correggere (in oltre → inoltre, il il). Tasto destro (sul telefono tocco lungo): suggerimenti, «Aggiungi al dizionario», «Ignora». I nomi del Mondo non sono mai errori.'
          )}
          {p.ortografia && (
            <div className="pref-indent">
              {check(
                'accenti',
                'Accenti che dipendono dalla frase',
                'In blu: da li a poco → lì, di la → là, lui a fatto → ha, non e vero → è, ne io ne tu → né, mi da → dà, di si → sì, fra se e se → sé, ce un → c’è, un pò → po’.'
              )}
              {check(
                'frasi',
                'Forma della frase',
                'In blu: articoli (il studente → lo studente, un amica → un’amica, una libro → un libro), ed/ad davanti a consonante, maiuscola dopo il punto, spazi doppi o fuori posto vicino alla punteggiatura, parentesi aperte e mai chiuse.'
              )}
              {check(
                'dubbi',
                'Segnala anche i casi dubbi',
                'Con una sottolineatura blu tratteggiata, più leggera: forme che possono essere giuste o sbagliate secondo il senso. Per esempio «chi sa perché è successo» (forse «chissà»), ma non «Chi sa perché è successo lo dica».'
              )}
            </div>
          )}
        </div>
      </fieldset>

      <fieldset className="pref-group">
        <legend>Consigli di stile</legend>
        <div className="pref-indent">
          {check(
            'stile',
            'Evidenzia lo stile (come Hemingway)',
            'Colora le frasi difficili da leggere, gli avverbi, le parole con un’alternativa più semplice e la forma passiva, le ripetizioni. Non sono errori: sono consigli. Si accendono e si spengono anche dal menu ☰ in alto a destra nell’editor, dove c’è l’elenco delle segnalazioni.'
          )}
          {p.stile && (
            <div className="pref-indent">
              {check('stileFrasi', 'Frasi difficili', 'In giallo oltre 25 parole o con parole lunghe, in rosso oltre 40.')}
              {check('stileAvverbi', 'Avverbi e rafforzativi', 'In azzurro gli avverbi in -mente e i rafforzativi (molto, davvero, proprio, assolutamente, bellissimo…); nell’elenco anche le frasi con due o più.')}
              {check('stileSemplici', 'Parole più semplici', 'In viola: effettuare → fare, utilizzare → usare, pertanto → quindi, al fine di → per…')}
              {check('stilePassivo', 'Forma passiva', 'In verde: venne ucciso, fu scritta, è stato visto.')}
              {check('stileRipetizioni', 'Ripetizioni nel paragrafo', 'Le parole usate più volte nello stesso paragrafo o nella stessa frase (anche al plurale: corona, corone); si sceglie in Correzioni, insieme ai colori. Articoli, preposizioni e nomi del Mondo non contano. Col tasto destro: sinonimi nel Dizionario.')}
            </div>
          )}
        </div>
      </fieldset>

    </>
  )
}

const personalCount = (text: string): number => userFixList(text).length

export function EditorPrefsForm(): React.JSX.Element {
  const p = useEditorPrefs()
  const check = usePrefCheck()
  const [regen, setRegen] = useState(false)
  return (
    <div className="prefs editor-prefs">
      {regen && <QuotesDialog onClose={() => setRegen(false)} />}
      <fieldset className="pref-group">
        <legend>Virgolette</legend>
        <div className="pref-indent">
          <p className="pref-text">
            Cosa diventa <kbd>"</kbd> quando lo scrivi (si apre dopo uno spazio, si chiude dopo una parola; dentro un dialogo già aperto
            si usano quelle del livello dopo). <kbd>&lt;&lt;</kbd> e <kbd>&gt;&gt;</kbd> diventano sempre « e ».
          </p>
          <div className="seg quotes-seg" role="radiogroup" aria-label="Virgolette">
            {QUOTES.map((q) => (
              <button
                key={q.id}
                type="button"
                role="radio"
                aria-checked={p.virgolette === q.id}
                className={p.virgolette === q.id ? 'on' : ''}
                title={q.example}
                onClick={() => setEditorPrefs({ virgolette: q.id })}
              >
                {q.label}
              </button>
            ))}
          </div>
          <p className="pref-example">{QUOTES.find((q) => q.id === p.virgolette)!.example}</p>
          <p className="pref-text">
            Per avere lo stesso stile anche nel testo già scritto (e nell'esportazione Word e PDF):{' '}
            <button type="button" className="link-btn" onClick={() => setRegen(true)}>
              Rigenera virgolette in tutti i manoscritti…
            </button>
          </p>
        </div>
      </fieldset>

      <fieldset className="pref-group">
        <legend>Nomi del Mondo nel manoscritto</legend>
        <div className="pref-indent">
          {check(
            'mondo',
            'Colora i nomi del Mondo',
            'Personaggi, luoghi, razze… scritti nel testo (anche al plurale: passotti per Passotto) prendono il colore del loro tipo. Ctrl+clic apre la scheda; tasto destro › «Trasforma in collegamento».'
          )}
          {p.mondo && (
            <div className="pref-indent">
              <p className="pref-text">
                <b>Maiuscole e minuscole</b>
              </p>
              <div className="seg" role="radiogroup" aria-label="Maiuscole nei nomi">
                {[
                  { v: true, label: 'Distingui', title: 'Rosa (personaggio) sì, «una rosa» no' },
                  { v: false, label: 'Non distinguere', title: 'Anche «manipolatrici» per la scheda Manipolatrici' }
                ].map((o) => (
                  <button
                    key={o.label}
                    type="button"
                    role="radio"
                    aria-checked={p.nomiEsatti === o.v}
                    className={p.nomiEsatti === o.v ? 'on' : ''}
                    onClick={() => setEditorPrefs({ nomiEsatti: o.v })}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              <p className="pref-example">
                {p.nomiEsatti
                  ? 'Le parole italiane valgono come nome solo scritte come il nome: «Rosa» sì, «una rosa» no. Le parole inventate (passotti) sempre.'
                  : 'Valgono anche in minuscolo: «manipolatrici» per la scheda Manipolatrici. Attenzione ai nomi che sono anche parole comuni (Rosa, Fiume).'}
              </p>
            </div>
          )}
          {p.mondo && <TypeColors />}
        </div>
      </fieldset>

      <p className="hint">
        Backspace subito dopo una correzione la annulla. Valgono in tutto l'editor (manoscritto e schede del Mondo), per tutti i
        mondi, su questo dispositivo.
      </p>
    </div>
  )
}

/** Un colore per ogni tipo del Mondo. */
function TypeColors(): React.JSX.Element {
  const p = useEditorPrefs()
  const set = (id: string, c: string): void => setEditorPrefs({ colori: { ...p.colori, [id]: c } })
  return (
    <div className="pref-indent type-colors">
      {TYPES.filter((t) => t.id !== 'capitoli').map((t) => (
        <label key={t.id} className="type-color">
          <input type="color" value={p.colori[t.id] ?? '#55504a'} onChange={(e) => set(t.id, e.target.value)} />
          <span style={{ color: p.colori[t.id] }}>
            {t.icon} {t.plural}
          </span>
        </label>
      ))}
      <button type="button" className="link-btn" onClick={() => setEditorPrefs({ colori: DEFAULT_TYPE_COLORS })}>
        Colori di partenza
      </button>
    </div>
  )
}
