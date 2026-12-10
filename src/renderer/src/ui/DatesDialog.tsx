// Finestra che si apre trascinando una scheda dall'elenco sulla linea del tempo: chiede le due date del suo tipo
// (Nascita e Morte per un personaggio, Fondazione e Fine per un luogo…). Rilasciata su un'era, basta scrivere l'anno.

import { useState } from 'react'
import { type Calendar, eraLabel, formatDate, parseDate } from '@shared/calendar'
import { DATE_PAIRS, dateInEra } from '@shared/timeline'
import { vault, type Note } from '../store'
import { Modal, useDialogs } from './dialogs'

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')

export function DatesDialog({
  note,
  era,
  cal,
  onClose,
  onSaved
}: {
  note: Note
  /** L'era su cui è stata rilasciata (undefined: fuori dalle ere). */
  era: number | undefined
  cal: Calendar
  onClose: () => void
  onSaved: (path: string, field: string) => void
}): React.JSX.Element | null {
  const dialogs = useDialogs()
  const pair = note.type ? DATE_PAIRS[note.type.id] : undefined
  const [start, setStart] = useState(() => (pair ? text(note.fm[pair.start]) : ''))
  const [end, setEnd] = useState(() => (pair ? text(note.fm[pair.end]) : ''))
  if (!pair) return null

  const hint = (v: string): { text: string; bad?: boolean } => {
    const full = dateInEra(v, era, cal)
    if (!full) return { text: 'vuoto: nessuna data' }
    const d = parseDate(full, cal)
    if (!d) return { text: 'data non compresa', bad: true }
    return { text: d.ongoing ? 'in corso' : formatDate(d, cal, { eraName: true }) }
  }
  const bad = [start, end].some((v) => v.trim() && hint(v).bad)

  const save = async (): Promise<void> => {
    const fm = { ...note.fm }
    const put = (key: string, v: string): void => {
      const full = dateInEra(v, era, cal)
      if (full) fm[key] = full
      else delete fm[key]
    }
    put(pair.start, start)
    put(pair.end, end)
    onClose()
    try {
      await vault.save(note.path, fm, note.body)
      onSaved(note.path, start.trim() ? pair.start : pair.end)
    } catch (e) {
      dialogs.toast(`Date non salvate: ${(e as Error).message}`)
    }
  }

  const field = (label: string, value: string, set: (v: string) => void, autoFocus: boolean): React.JSX.Element => {
    const h = hint(value)
    return (
      <label className="dates-field">
        <span>{label}</span>
        <input
          autoFocus={autoFocus}
          value={value}
          placeholder={era !== undefined ? 'anno, es. 1441' : 'es. Anno 1441, Era 4'}
          onChange={(e) => set(e.target.value)}
        />
        <small className={'date-hint' + (h.bad ? ' bad' : '')}>{h.text}</small>
      </label>
    )
  }

  return (
    <Modal title={`${note.type?.icon ?? ''} ${note.title} nella linea del tempo`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!bad) void save()
        }}
      >
        <p className="pref-text">
          {era !== undefined ? (
            <>
              In <b>{eraLabel(cal, era)}</b>: basta l'anno (o giorno, mese e anno). Per un'altra era scrivila, es. «1441 E2».
            </>
          ) : (
            <>Scrivi le date con l'era, es. «Anno 1441, Era 4» o «12 Gero 1441 E4». «in corso» se non è finito.</>
          )}
        </p>
        <div className="dates-fields">
          {field(pair.startLabel, start, setStart, true)}
          {field(pair.endLabel, end, setEnd, false)}
        </div>
        <div className="modal-buttons">
          <button type="button" onClick={onClose}>
            Annulla
          </button>
          <button type="submit" className="primary" disabled={bad || (!start.trim() && !end.trim())}>
            Salva
          </button>
        </div>
      </form>
    </Modal>
  )
}
