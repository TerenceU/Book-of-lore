// Anteprima della proposta per una lingua automatica: cosa viene scelto (e perché), qualche parola d'esempio,
// «Altra proposta» per rifarla. Con una madre (campo «Lingue da cui deriva») la lingua nasce come sua figlia.
// Si apre solo con un clic: quando si crea una lingua automatica, o dal pulsante 🎲 in alto a destra della scheda.
import { useEffect, useMemo, useState } from 'react'
import { creaMotore, MODI_DERIVATA, type Derivata } from '@shared/lingue/fusione'
import { generaVoce, paroleUsate } from '@shared/lingue/generatore'
import type { Lingua } from '@shared/lingue/lingua'
import { proponiLingua, type AltraLingua, type Proposta } from '@shared/lingue/proposta'
import { risolviSorgenti, SORGENTI } from '@shared/lingue/sorgenti'
import { getLingua, useLingua, useLingueVersione } from '../../lingueStore'
import { altreLingue, caricaCollegate, lingueDelMondo, madreDaScheda, strumentiPer, useVocabolario } from '../../lingue/strumenti'
import { MultiPicker } from '../Picker'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'

const ESEMPI = ['acqua', 'fuoco', 'terra', 'luna', 'sole', 'madre', 're', 'spada', 'notte', 'cuore', 'stella', 'guerriero']
const NOME_SORGENTE = new Map(SORGENTI.map((x) => [x.codice, x.nome]))

/** Seme iniziale: diverso per ogni lingua, così due lingue nuove non partono con la stessa proposta. */
function semeDi(id: string): number {
  let h = 2166136261
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  return h >>> 0
}

interface Esempio {
  it: string
  parola: string
  origine: string
  /** Lingua figlia: la parola della madre. */
  madre?: string
}

export function PropostaLingua({
  id,
  conferma,
  onUsa,
  onIndietro,
  indietro
}: {
  id: string
  /** Scritta del pulsante che usa la proposta. */
  conferma: string
  onUsa: (l: Lingua) => void
  onIndietro: () => void
  indietro: string
}): React.JSX.Element {
  const dallaScheda = useMemo(() => madreDaScheda(id), [id])
  const [seme, setSeme] = useState(() => semeDi(id))
  const [madreId, setMadreId] = useState(dallaScheda?.id ?? '')
  const [modo, setModo] = useState<Derivata['modo']>('suono')
  const [partenza, setPartenza] = useState<string[] | null>(null)
  const [altre, setAltre] = useState<AltraLingua[] | null>(null)
  const voc = useVocabolario(true)
  useLingueVersione()
  const madre = useLingua(madreId || undefined)
  const lingue = lingueDelMondo().filter((x) => x.id !== id)
  const nomeMadre = lingue.find((x) => x.id === madreId)?.nome ?? ''

  useEffect(() => {
    let vivo = true
    void altreLingue(id).then((a) => vivo && setAltre(a))
    return () => {
      vivo = false
    }
  }, [id])
  useEffect(() => {
    if (madre) void caricaCollegate(madre)
  }, [madre])

  // la madre: le parole d'esempio che non ha si fanno qui per l'anteprima (non si salvano)
  const madreEsempi = useMemo(() => {
    if (!madre || !voc) return null
    const sm = strumentiPer(madre)
    const voci = [...madre.voci]
    const parole = new Map<string, string>()
    for (const w of ESEMPI) {
      const i = sm.traduttore.voceDi(w)
      if (i !== undefined) parole.set(w, madre.voci[i].parola)
      else if (sm.motore) {
        const g = generaVoce(voc, sm.motore, w, paroleUsate(voci, sm.riservate))
        if (g) {
          voci.push(g.voce)
          parole.set(w, g.voce.parola)
        }
      }
    }
    return { lingua: { ...madre, voci }, parole }
  }, [madre, voc])

  const proposta: Proposta | null = useMemo(() => {
    if (!altre) return null
    return proponiLingua({
      seme,
      altre: altre.filter((a) => a.id !== madreId),
      ...(partenza ? { partenza } : {}),
      ...(madre
        ? {
            madre: { id: madreId, nome: nomeMadre, lingua: madre },
            modoFiglia: modo,
            paroleMadre: [...(madreEsempi?.parole.values() ?? [])]
          }
        : {})
    })
  }, [altre, seme, partenza, madre, madreId, nomeMadre, modo, madreEsempi])

  const esempi: Esempio[] | null = useMemo(() => {
    if (!voc || !proposta) return null
    const temp = madreEsempi?.lingua
    const paroleMadre = madreEsempi?.parole
    const cerca = (x: string): Lingua | null => (temp && x === madreId ? temp : (getLingua(x) ?? null))
    const l = proposta.lingua
    const m = creaMotore(l.fusione!, risolviSorgenti(l.sorgenti!, cerca))
    const usate = new Set<string>()
    return ESEMPI.flatMap((w) => {
      const r = generaVoce(voc, m, w, usate)
      if (!r) return []
      usate.add(r.voce.parola)
      return [
        { it: w, parola: r.voce.parola, origine: r.voce.origine ?? '', ...(paroleMadre?.has(w) ? { madre: paroleMadre.get(w) } : {}) }
      ]
    })
  }, [voc, proposta, madreEsempi, madreId])

  return (
    <div className="lingua-nuova">
      <label className="lingua-nuova-campo">
        <span>Deriva da</span>
        <select
          value={madreId}
          onChange={(e) => {
            setMadreId(e.target.value)
            setPartenza(null)
          }}
        >
          <option value="">nessuna: lingua nuova</option>
          {lingue.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nome}
            </option>
          ))}
        </select>
      </label>
      {madreId && madreId !== dallaScheda?.id && (
        <p className="muted">Ricordati di scrivere «{nomeMadre}» anche nel campo «Lingue da cui deriva» della scheda.</p>
      )}
      {madreId && madre === null && (
        <p className="muted">«{nomeMadre}» non è ancora costruita (non ha un dizionario): le parole nasceranno dalle lingue vere.</p>
      )}

      {madre ? (
        <div className="lingua-nuova-campo" role="radiogroup" aria-label="Come nascono le parole">
          <span>Le parole</span>
          <div className="lingua-nuova-modi">
            {MODI_DERIVATA.map((m) => (
              <label key={m.id} title={m.spiega}>
                <input type="radio" name="modo-figlia" checked={modo === m.id} onChange={() => setModo(m.id)} /> {m.nome}
              </label>
            ))}
          </div>
        </div>
      ) : (
        <div className="lingua-nuova-campo">
          <span>Lingue di partenza</span>
          <MultiPicker
            values={partenza ?? proposta?.partenza ?? []}
            options={SORGENTI.map((x) => x.codice)}
            labelOf={(c) => NOME_SORGENTE.get(c) ?? c}
            empty="scelte dalla proposta"
            label="Scegli"
            onChange={(v) => setPartenza(v.length ? v : null)}
          />
          {partenza && (
            <button type="button" className="piccolo" onClick={() => setPartenza(null)}>
              Lascia scegliere alla proposta
            </button>
          )}
        </div>
      )}

      {!proposta ? (
        <p className="muted">Guardo le altre lingue del Mondo…</p>
      ) : (
        <dl className="lingua-nuova-spiega">
          {proposta.spiegazione.map((r) => (
            <div key={r.voce}>
              <dt>{r.voce}</dt>
              <dd>{r.testo}</dd>
            </div>
          ))}
        </dl>
      )}

      <div className="lingua-nuova-esempi">
        <strong>Qualche parola</strong>
        {!esempi ? (
          <p className="muted">Carico il vocabolario…</p>
        ) : (
          <ul>
            {esempi.map((e) => (
              <li key={e.it} title={e.origine}>
                <span className="muted">{e.it}</span> {e.madre && <span className="muted">· {e.madre} →</span>} <strong>{e.parola}</strong>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="muted">Tutto resta modificabile in «Come funziona».</p>

      <div className="modal-buttons">
        <button type="button" onClick={onIndietro}>
          {indietro}
        </button>
        <button type="button" title={titleWith(BS.langReroll)} {...buttonAttrs(BS.langReroll)} onClick={() => setSeme((s) => s + 1)}>
          🎲 Altra proposta
        </button>
        <button
          type="button"
          className="primary"
          disabled={!proposta}
          title={titleWith(BS.langCreate)}
          {...buttonAttrs(BS.langCreate)}
          onClick={() => proposta && onUsa(proposta.lingua)}
        >
          {conferma}
        </button>
      </div>
    </div>
  )
}
