import { useState } from 'react'
import { Calendar, Era, Month } from '@shared/calendar'
import { getCalendar, saveCalendar } from '../calendarStore'
import { Modal, useDialogs } from './dialogs'

const num = (s: string): number | undefined => (s.trim() === '' || isNaN(Number(s)) ? undefined : Number(s))

export function CalendarDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const dialogs = useDialogs()
  const [cal, setCal] = useState<Calendar>(() => structuredClone(getCalendar()))
  const [bulk, setBulk] = useState('')

  const setEra = (i: number, patch: Partial<Era>): void => setCal({ ...cal, ere: cal.ere.map((e, j) => (j === i ? { ...e, ...patch } : e)) })
  const setMonth = (i: number, patch: Partial<Month>): void =>
    setCal({ ...cal, mesi: cal.mesi.map((m, j) => (j === i ? { ...m, ...patch } : m)) })
  const nextEra = (cal.ere.reduce((m, e) => Math.max(m, e.numero), 0) || 0) + 1

  const save = async (): Promise<void> => {
    try {
      await saveCalendar(cal)
      onClose()
    } catch (e) {
      dialogs.toast(`Calendario non salvato: ${(e as Error).message}`)
    }
  }

  return (
    <Modal title="Calendario del mondo" onClose={onClose} wide>
      <div className="calendar-form">
        <p className="hint">
          Serve a ordinare le date, a calcolare età e durate e a riconoscere i nomi dei mesi. Si salva nella cartella del
          mondo, in <code>.bookoflore/calendario.json</code>.
        </p>

        <h3>Ere</h3>
        <table className="cal-table">
          <thead>
            <tr>
              <th>N°</th>
              <th>Nome</th>
              <th>Primo anno</th>
              <th>Ultimo anno</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cal.ere.map((e, i) => (
              <tr key={i}>
                <td>
                  <input aria-label="Numero dell'era" className="n" value={e.numero} onChange={(ev) => setEra(i, { numero: num(ev.target.value) ?? 0 })} />
                </td>
                <td>
                  <input aria-label="Nome dell'era" value={e.nome} onChange={(ev) => setEra(i, { nome: ev.target.value })} />
                </td>
                <td>
                  <input aria-label="Primo anno" className="n" value={e.inizio ?? ''} placeholder="0" onChange={(ev) => setEra(i, { inizio: num(ev.target.value) })} />
                </td>
                <td>
                  <input aria-label="Ultimo anno" className="n" value={e.fine ?? ''} placeholder="in corso" onChange={(ev) => setEra(i, { fine: num(ev.target.value) })} />
                </td>
                <td>
                  <button type="button" className="chip-x" aria-label="Togli l'era" onClick={() => setCal({ ...cal, ere: cal.ere.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <button type="button" onClick={() => setCal({ ...cal, ere: [...cal.ere, { numero: nextEra, nome: '', inizio: 0 }] })}>
          + Aggiungi un'era
        </button>
        <label className="cal-default">
          Era per le date che non la indicano:{' '}
          <select value={cal.eraPredefinita ?? ''} onChange={(e) => setCal({ ...cal, eraPredefinita: num(e.target.value) })}>
            <option value="">nessuna</option>
            {cal.ere.map((e) => (
              <option key={e.numero} value={e.numero}>
                Era {e.numero} {e.nome}
              </option>
            ))}
          </select>
        </label>

        <h3>Mesi</h3>
        <table className="cal-table">
          <thead>
            <tr>
              <th>N°</th>
              <th>Nome</th>
              <th>Giorni</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {cal.mesi.map((m, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  <input aria-label="Nome del mese" value={m.nome} onChange={(ev) => setMonth(i, { nome: ev.target.value })} />
                </td>
                <td>
                  <input aria-label="Giorni" className="n" value={m.giorni} onChange={(ev) => setMonth(i, { giorni: num(ev.target.value) ?? 0 })} />
                </td>
                <td>
                  <button type="button" className="chip-x" aria-label="Togli il mese" onClick={() => setCal({ ...cal, mesi: cal.mesi.filter((_, j) => j !== i) })}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="cal-bulk">
          <input
            aria-label="Aggiungi più mesi, separati da virgola"
            placeholder="Aggiungi mesi: Gero, Fero, Maro…"
            value={bulk}
            onChange={(e) => setBulk(e.target.value)}
          />
          <button
            type="button"
            disabled={!bulk.trim()}
            onClick={() => {
              const giorni = cal.mesi[cal.mesi.length - 1]?.giorni ?? 30
              const nuovi = bulk
                .split(/[,;\n]/)
                .map((s) => s.trim())
                .filter(Boolean)
                .map((nome) => ({ nome, giorni }))
              setCal({ ...cal, mesi: [...cal.mesi, ...nuovi] })
              setBulk('')
            }}
          >
            Aggiungi
          </button>
        </div>
      </div>
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Annulla
        </button>
        <button type="button" className="primary" onClick={save}>
          Salva
        </button>
      </div>
    </Modal>
  )
}
