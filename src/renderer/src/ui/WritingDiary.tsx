// Diario di scrittura: serie, ultimi 12 mesi, parole per libro, e le preferenze che decidono la serie.

import { useEffect, useRef, useState } from 'react'
import { WritingPrefs, dayKey, streakInfo, wordsByBook, wordsInLast } from '@shared/manuscript'
import { setWritingPrefs, useWriting, useWritingPrefs } from '../writingStore'
import { Modal } from './dialogs'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, comboText } from '../shortcuts'

const fmt = (n: number): string => n.toLocaleString('it-IT')
const giorni = (n: number): string => `${n} ${n === 1 ? 'giorno' : 'giorni'}`
const MONTHS = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']

/** Il pulsante del fuoco: mostra la serie e apre il diario. */
export function FireButton({ className }: { className?: string }): React.JSX.Element {
  const stats = useWriting()
  const prefs = useWritingPrefs()
  const [open, setOpen] = useState(false)
  const { current } = streakInfo(stats.giorni, prefs, new Date())
  return (
    <>
      <button
        type="button"
        className={'fire-button' + (current ? ' lit' : '') + (className ? ' ' + className : '')}
        title={`Serie: ${giorni(current)} di scrittura. Apri il diario (${comboText(BS.diary.combo)})`}
        {...buttonAttrs(BS.diary)}
        onClick={() => setOpen(true)}
      >
        🔥 {current}
      </button>
      {open && <WritingDiary onClose={() => setOpen(false)} />}
    </>
  )
}

export function WritingDiary({ onClose }: { onClose: () => void }): React.JSX.Element {
  const stats = useWriting()
  const prefs = useWritingPrefs()
  const now = new Date()
  const s = streakInfo(stats.giorni, prefs, now)
  const today = stats.giorni[dayKey(now)] ?? 0
  const missing = Math.max(0, prefs.soglia - today)
  const books = wordsByBook(stats, now, 30)

  return (
    <Modal title="Diario di scrittura" onClose={onClose} wide>
      <div className="diary">
        <p className="hint">Qui resta ogni giorno in cui scrivi nel manoscritto di questo mondo.</p>
        <div className="diary-cards">
          <div className="diary-card">
            <h3>Serie</h3>
            <b>{giorni(s.current)}</b>
            <p>
              {prefs.riposo
                ? s.restLeft
                  ? `Ti ${s.restLeft === 1 ? 'resta 1 giorno' : `restano ${s.restLeft} giorni`} di riposo questa settimana`
                  : 'Giorni di riposo finiti per questa settimana'
                : 'Senza giorni di riposo'}
            </p>
          </div>
          <div className="diary-card">
            <h3>Serie migliore</h3>
            <b>{giorni(s.best)}</b>
          </div>
          <div className="diary-card">
            <h3>Oggi</h3>
            <b>{fmt(today)} parole</b>
            <p>{missing ? `Ancora ${fmt(missing)} parole e oggi conta.` : 'Oggi conta ✓'}</p>
          </div>
          <div className="diary-card">
            <h3>Ultimi 7 giorni</h3>
            <b>{fmt(wordsInLast(stats, now, 7))} parole</b>
          </div>
        </div>

        <Heatmap days={stats.giorni} prefs={prefs} today={now} />

        <h3 className="diary-h">Per libro · ultimi 30 giorni</h3>
        {books.length ? (
          <ul className="diary-books">
            {books.map(([b, n]) => (
              <li key={b}>
                <span>{b}</span>
                <b>+{fmt(n)}</b>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">Ancora niente in questi giorni.</p>
        )}

        <PrefsForm compact />
      </div>
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Chiudi
        </button>
      </div>
    </Modal>
  )
}

function Heatmap({ days, prefs, today }: { days: Record<string, number>; prefs: WritingPrefs; today: Date }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (box.current) box.current.scrollLeft = box.current.scrollWidth
  }, [])
  // 53 settimane, da lunedì; l'ultima colonna contiene oggi
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 52 * 7)
  const todayKey = dayKey(today)
  const level = (n: number): number => {
    if (!n) return 0
    if (n < prefs.soglia) return 1
    const goal = Math.max(prefs.obiettivo, prefs.soglia)
    if (n < goal) return 2
    return n < goal * 2 ? 3 : 4
  }
  const weeks: { month?: string; cells: { key: string; n: number; future: boolean }[] }[] = []
  const d = new Date(start)
  let lastMonth = -1
  for (let w = 0; w < 53; w++) {
    const cells = []
    let month: string | undefined
    for (let i = 0; i < 7; i++) {
      const key = dayKey(d)
      if (i === 0 && d.getMonth() !== lastMonth) {
        if (lastMonth !== -1 || d.getDate() <= 7) month = MONTHS[d.getMonth()]
        lastMonth = d.getMonth()
      }
      cells.push({ key, n: days[key] ?? 0, future: key > todayKey })
      d.setDate(d.getDate() + 1)
    }
    weeks.push({ month, cells })
  }
  return (
    <section className="heat">
      <div className="heat-head">
        <h3 className="diary-h">Gli ultimi 12 mesi</h3>
        <span className="heat-legend">
          Meno {[0, 1, 2, 3, 4].map((l) => <i key={l} className={'l' + l} />)} Più
        </span>
      </div>
      <div className="heat-scroll" ref={box}>
        <div className="heat-grid">
          {weeks.map((w, i) => (
            <div key={i} className="heat-col">
              <span className="heat-month">{w.month ?? ''}</span>
              {w.cells.map((c) => (
                <i
                  key={c.key}
                  className={c.future ? 'future' : 'l' + level(c.n) + (c.key === todayKey ? ' today' : '')}
                  title={c.future ? undefined : `${c.key.split('-').reverse().join('/')}: ${fmt(c.n)} parole`}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Le preferenze di scrittura: nel diario (compatte) e nelle Opzioni › Manoscritto. */
export function PrefsForm({ compact }: { compact?: boolean }): React.JSX.Element {
  const prefs = useWritingPrefs()
  const numberRow = (key: keyof WritingPrefs, title: string, text: string, min: number, max: number, unit?: string): React.JSX.Element => (
    <div className="pref-row">
      <div>
        <b>{title}</b>
        <p>{text}</p>
      </div>
      <label className="pref-input">
        <NumberInput value={prefs[key]} min={min} max={max} onChange={(v) => setWritingPrefs({ [key]: v })} />
        {unit && <span>{unit}</span>}
      </label>
    </div>
  )
  return (
    <div className="prefs">
      {!compact && numberRow('obiettivo', 'Obiettivo del giorno', 'La barra in basso mentre scrivi. 0 = nessun obiettivo.', 0, 100000, 'parole')}
      {numberRow('soglia', 'Un giorno conta da', 'Parole che servono perché il giorno valga per la serie.', 1, 100000, 'parole')}
      <div className="pref-row">
        <div>
          <b>Giorni di riposo a settimana</b>
          <p>Giorni che puoi saltare in una settimana (da lunedì a domenica) senza perdere la serie.</p>
        </div>
        <div className="seg" role="radiogroup" aria-label="Giorni di riposo a settimana">
          {[0, 1, 2, 3].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={prefs.riposo === n} className={prefs.riposo === n ? 'on' : ''} onClick={() => setWritingPrefs({ riposo: n })}>
              {n}
            </button>
          ))}
        </div>
      </div>
      {!compact && numberRow('timerMinuti', 'Timer di scrittura', 'Durata quando lo avvii dalla barra in basso.', 1, 600, 'minuti')}
      <p className="hint">Valgono per tutti i mondi, su questo dispositivo.</p>
    </div>
  )
}

/** Campo numerico che salva quando si esce o si preme Invio (non a ogni cifra). */
function NumberInput({ value, min, max, onChange }: { value: number; min: number; max: number; onChange: (v: number) => void }): React.JSX.Element {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = (): void => {
    const n = Number(text.replace(',', '.'))
    if (text.trim() === '' || !isFinite(n)) return setText(String(value))
    const v = Math.min(max, Math.max(min, Math.round(n)))
    setText(String(v))
    if (v !== value) onChange(v)
  }
  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  )
}
