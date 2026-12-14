// Il tipo di una lingua: automatica (le parole nascono fondendo parole vere) o manuale (il dizionario lo scrivi tu).
// Si sceglie in una finestra quando si apre una lingua nuova, e si cambia dal menu in alto a destra della scheda.
import { useState } from 'react'
import { aggiungiAutomatica, nuovaLingua, type ModoLingua } from '@shared/lingue/lingua'
import { salvaLingua, useLingua } from '../../lingueStore'
import { Modal, useDialogs } from '../dialogs'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'
import { PropostaLingua } from './PropostaLingua'

export const DESCRIZIONE: Record<ModoLingua, string> = {
  automatica: 'Le parole nascono da sole fondendo parole vere con lo stesso significato (puoi sempre cambiarle a mano).',
  manuale: 'Scrivi tu il dizionario, parola per parola, e le regole a parole nel testo della scheda.'
}
const NOME: Record<ModoLingua, string> = { automatica: 'Automatica', manuale: 'Manuale' }

/** Lingue per cui la finestra di scelta è stata chiusa senza scegliere (non si riapre finché l'app è aperta). */
const rimandate = new Set<string>()

/** La finestra che chiede il tipo di una lingua nuova. */
export function SceltaLingua({ id }: { id: string }): React.JSX.Element | null {
  const dialogs = useDialogs()
  const [chiusa, setChiusa] = useState(rimandate.has(id))
  const [proposta, setProposta] = useState(false)
  if (chiusa) return null
  const chiudi = (): void => {
    rimandate.add(id)
    setChiusa(true)
  }
  if (proposta)
    return (
      <Modal title="La tua lingua automatica" onClose={chiudi} wide>
        <PropostaLingua
          id={id}
          conferma="Crea la lingua"
          indietro="Indietro"
          onIndietro={() => setProposta(false)}
          onUsa={(l) => salvaLingua(id, l, dialogs.toast)}
        />
      </Modal>
    )
  return (
    <Modal title="Come vuoi costruire questa lingua?" onClose={chiudi}>
      <div className="lingua-scelta">
        {(['automatica', 'manuale'] as const).map((m) => {
          const s = m === 'automatica' ? BS.langAuto : BS.langManual
          return (
            <button
              key={m}
              type="button"
              className="lingua-modo"
              title={titleWith(s)}
              {...buttonAttrs(s)}
              onClick={() => (m === 'automatica' ? setProposta(true) : salvaLingua(id, nuovaLingua(m), dialogs.toast))}
            >
              <strong>{NOME[m]}</strong>
              <span>{DESCRIZIONE[m]}</span>
            </button>
          )
        })}
        <p className="muted">Puoi cambiarlo quando vuoi dal menu in alto a destra della scheda.</p>
      </div>
      <div className="modal-buttons">
        <button type="button" onClick={chiudi}>
          Decido dopo
        </button>
      </div>
    </Modal>
  )
}

/** Il menu in alto a destra: che tipo di lingua è, e per cambiarlo. */
export function LinguaModo({ id }: { id: string }): React.JSX.Element | null {
  const dialogs = useDialogs()
  const lingua = useLingua(id)
  const [proposta, setProposta] = useState(false)
  if (lingua === undefined) return null
  const cambia = async (m: ModoLingua): Promise<void> => {
    if (!lingua) return salvaLingua(id, nuovaLingua(m), dialogs.toast)
    if (m === lingua.modo) return
    const ok =
      m === 'automatica'
        ? await dialogs.confirm(
            'Passare al sistema automatico?',
            'Il dizionario resta com’è: in più potrai generare le parole che mancano, usare la Forgia e le regole della fusione.',
            'Passa all’automatica'
          )
        : await dialogs.confirm(
            'Passare alla lingua manuale?',
            'Il dizionario resta com’è, ma le parole non si generano più da sole. Le regole della fusione restano salvate, se un giorno torni all’automatica.',
            'Passa alla manuale'
          )
    if (ok) salvaLingua(id, m === 'automatica' ? aggiungiAutomatica(lingua) : { ...lingua, modo: 'manuale' }, dialogs.toast)
  }
  return (
    <>
      {lingua?.modo === 'automatica' && (
        <button
          type="button"
          className="piccolo"
          title={titleWith(BS.langPropose, 'Una nuova proposta di impostazioni (anche per farla figlia di un’altra lingua)')}
          {...buttonAttrs(BS.langPropose)}
          onClick={() => setProposta(true)}
        >
          🎲 Proposta
        </button>
      )}
      {proposta && lingua && (
        <Modal title="Nuova proposta per questa lingua" onClose={() => setProposta(false)} wide>
          <p className="muted">
            Cambiano le impostazioni (lingue di partenza, suoni, grammatica). Le {lingua.voci.length} parole del dizionario restano: per
            rifarle con le regole nuove, selezionale nel Dizionario e premi «Rigenera».
          </p>
          <PropostaLingua
            id={id}
            conferma="Usa questa proposta"
            indietro="Annulla"
            onIndietro={() => setProposta(false)}
            onUsa={(l) => {
              salvaLingua(id, { ...l, voci: lingua.voci }, dialogs.toast)
              setProposta(false)
              dialogs.toast('Impostazioni nuove salvate')
            }}
          />
        </Modal>
      )}
      <label className="lingua-tipo" title={lingua ? DESCRIZIONE[lingua.modo] : 'Scegli come costruire questa lingua'}>
        <span>Lingua</span>
        <select value={lingua?.modo ?? ''} aria-label="Tipo di lingua" onChange={(e) => void cambia(e.target.value as ModoLingua)}>
          {!lingua && <option value="">scegli…</option>}
          <option value="automatica">automatica</option>
          <option value="manuale">manuale</option>
        </select>
      </label>
    </>
  )
}
