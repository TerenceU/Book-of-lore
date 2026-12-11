// Barra di stato in fondo alla finestra, da un lato all'altro (come quella di VS Code, un po' più alta).
// A destra quello che vale sempre: timer, parole di oggi, fuocherello. A sinistra uno spazio che riempie
// la pagina del riquadro attivo (la scena: parole, stato, carattere, versioni, salvataggio).

import { useSyncExternalStore } from 'react'
import { dayKey } from '@shared/manuscript'
import { setWritingPrefs, timerControls, timerLeft, useTimer, useWriting, useWritingPrefs } from '../writingStore'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../shortcuts'
import { useDialogs } from './dialogs'
import { FireButton } from './WritingDiary'

const fmt = (n: number): string => n.toLocaleString('it-IT')

let slot: HTMLElement | null = null
const listeners = new Set<() => void>()
const setSlot = (el: HTMLElement | null): void => {
  if (slot === el) return
  slot = el
  listeners.forEach((fn) => fn())
}

/** Lo spazio della barra di stato dove la pagina attiva mette i suoi comandi (con createPortal). */
export function useStatusSlot(): HTMLElement | null {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => slot
  )
}

export function StatusBar(): React.JSX.Element {
  const prefs = useWritingPrefs()
  return (
    <footer className="statusbar" aria-label="Barra di stato">
      <div className="sb-pane" ref={setSlot} />
      <div className="sb-global">
        <Timer minutes={prefs.timerMinuti} />
        <Goal />
      </div>
    </footer>
  )
}

function Timer({ minutes }: { minutes: number }): React.JSX.Element {
  const dialogs = useDialogs()
  const t = useTimer()
  const left = timerLeft(t)
  const idle = !t.running && left === 0
  const ms = idle ? minutes * 60000 : left
  const mm = Math.floor(ms / 60000)
  const ss = Math.floor((ms % 60000) / 1000)
  const setMinutes = async (): Promise<void> => {
    const v = await dialogs.prompt('Durata del timer (minuti)', String(minutes), 'Salva')
    const n = Number(v?.replace(',', '.'))
    if (v && n >= 1 && n <= 600) setWritingPrefs({ timerMinuti: Math.round(n) })
  }
  return (
    <span className={'wb-timer' + (t.running ? ' running' : '') + (t.done ? ' done' : '')}>
      <button type="button" title={titleWith(BS.timer, t.running ? 'Pausa' : 'Avvia il timer')} {...buttonAttrs(BS.timer)} onClick={() => (t.running ? timerControls.pause() : timerControls.start(minutes))}>
        {t.running ? '⏸' : '▶'}
      </button>
      <button type="button" className="wb-time" title={idle ? titleWith(BS.timerTime, 'Cambia la durata') : 'Tempo rimasto'} {...(idle ? buttonAttrs(BS.timerTime) : {})} onClick={() => idle && setMinutes()}>
        {t.done ? 'Fine!' : `${mm}:${String(ss).padStart(2, '0')}`}
      </button>
      {!idle || t.done ? (
        <button type="button" title={titleWith(BS.timerReset)} {...buttonAttrs(BS.timerReset)} onClick={() => timerControls.reset()}>
          ↺
        </button>
      ) : null}
    </span>
  )
}

function Goal(): React.JSX.Element {
  const dialogs = useDialogs()
  const stats = useWriting()
  const prefs = useWritingPrefs()
  const today = stats.giorni[dayKey(new Date())] ?? 0
  const goal = prefs.obiettivo
  const pct = goal ? Math.min(100, Math.round((today / goal) * 100)) : 0
  const edit = async (): Promise<void> => {
    const v = await dialogs.prompt('Obiettivo di parole al giorno (0 = nessuno)', String(goal), 'Salva')
    const n = Number(v)
    if (v != null && v.trim() !== '' && n >= 0) setWritingPrefs({ obiettivo: Math.round(n) })
  }
  return (
    <>
      <button type="button" className="wb-goal" title={titleWith(BS.goal, "Parole scritte oggi: tocca per cambiare l'obiettivo")} {...buttonAttrs(BS.goal)} onClick={edit}>
        <span>
          Oggi {fmt(today)}
          {goal > 0 && ` / ${fmt(goal)}`}
        </span>
        {goal > 0 && (
          <span className="wb-goal-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${pct}%` }} className={pct >= 100 ? 'met' : ''} />
          </span>
        )}
      </button>
      <FireButton className="wb-fire" />
    </>
  )
}
