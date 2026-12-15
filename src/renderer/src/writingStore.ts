// Statistiche e preferenze di scrittura del mondo aperto (.bookoflore/scrittura.json) e timer.

import { useSyncExternalStore } from 'react'
import { getPref, onWorldPrefsChange, setPref } from './worldPrefs'
import { DEFAULT_STATS, WritingPrefs, WritingStats, addWords, cleanPrefs, cleanStats, dayKey } from '@shared/manuscript'

let stats: WritingStats = DEFAULT_STATS
let loadedFor: string | null = null
let saveTimer: number | undefined
const listeners = new Set<() => void>()

const emit = (): void => listeners.forEach((fn) => fn())
const subscribe = (fn: () => void): (() => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export async function loadWriting(root: string | null): Promise<void> {
  if (!root || loadedFor === root) return
  loadedFor = root
  try {
    stats = cleanStats(await window.lore.readSetting('scrittura'))
  } catch (e) {
    loadedFor = null
    console.error('Statistiche di scrittura non lette', e)
  }
  emit()
}

/** Salva su disco con calma: si scrive spesso, il file non deve riscriversi a ogni tasto. */
function scheduleSave(): void {
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = undefined
    window.lore.writeSetting('scrittura', stats).catch((e) => console.error('Statistiche non salvate', e))
  }, 4000)
}

export function flushWriting(): void {
  if (saveTimer === undefined) return
  window.clearTimeout(saveTimer)
  saveTimer = undefined
  void window.lore.writeSetting('scrittura', stats)
}

export function updateWriting(fn: (s: WritingStats) => WritingStats): void {
  const next = fn(stats)
  if (next === stats) return
  stats = next
  emit()
  scheduleSave()
}

export function countWords(delta: number, book?: string): void {
  updateWriting((s) => addWords(s, dayKey(new Date()), delta, book))
}

export function useWriting(): WritingStats {
  return useSyncExternalStore(subscribe, () => stats)
}

// ---- preferenze (del mondo aperto, in .bookoflore/preferenze.json, voce «scrittura») ----

let prefSource: unknown = getPref('scrittura')
let prefs: WritingPrefs = cleanPrefs(prefSource ?? null)
const prefListeners = new Set<() => void>()
// un altro mondo aperto (o le preferenze appena lette dal file): si riparte da quelle
onWorldPrefsChange(() => {
  const raw = getPref('scrittura')
  if (raw === prefSource) return
  prefSource = raw
  prefs = cleanPrefs(raw ?? null)
  prefListeners.forEach((fn) => fn())
})

export function setWritingPrefs(p: Partial<WritingPrefs>): void {
  prefs = cleanPrefs({ ...prefs, ...p })
  prefSource = prefs
  setPref('scrittura', prefs)
  prefListeners.forEach((fn) => fn())
}

export function useWritingPrefs(): WritingPrefs {
  return useSyncExternalStore(
    (fn) => {
      prefListeners.add(fn)
      return () => prefListeners.delete(fn)
    },
    () => prefs
  )
}

// ---- timer (uno solo per tutta l'app: continua anche cambiando scena) ----

export interface TimerState {
  running: boolean
  /** Millisecondi rimasti quando è fermo; quando corre si calcola da `endsAt`. */
  left: number
  endsAt: number
  /** Appena finito: la barra lo segnala finché non si riparte. */
  done: boolean
}

let timer: TimerState = { running: false, left: 0, endsAt: 0, done: false }
let tick: number | undefined
const timerListeners = new Set<() => void>()
let snapshot = { timer, at: 0 }
const emitTimer = (): void => {
  // nuovo oggetto a ogni scatto, così la barra si ridisegna
  snapshot = { timer, at: Date.now() }
  timerListeners.forEach((fn) => fn())
}

const doneListeners = new Set<() => void>()
/** Avvisa quando il timer arriva a zero (per il messaggio, ovunque ci si trovi). */
export function onTimerDone(fn: () => void): () => void {
  doneListeners.add(fn)
  return () => void doneListeners.delete(fn)
}

function setTimer(t: TimerState): void {
  timer = t
  if (t.done) doneListeners.forEach((fn) => fn())
  window.clearInterval(tick)
  if (t.running)
    tick = window.setInterval(() => {
      if (Date.now() >= timer.endsAt) setTimer({ running: false, left: 0, endsAt: 0, done: true })
      else emitTimer()
    }, 500)
  emitTimer()
}

export const timerControls = {
  start(minutes: number): void {
    const left = timer.left > 0 && !timer.done ? timer.left : minutes * 60000
    setTimer({ running: true, left, endsAt: Date.now() + left, done: false })
  },
  pause(): void {
    if (timer.running) setTimer({ running: false, left: Math.max(0, timer.endsAt - Date.now()), endsAt: 0, done: false })
  },
  reset(): void {
    setTimer({ running: false, left: 0, endsAt: 0, done: false })
  }
}

/** Millisecondi rimasti (0 = timer non avviato o finito). */
export function timerLeft(t: TimerState): number {
  return t.running ? Math.max(0, t.endsAt - Date.now()) : t.left
}

export function useTimer(): TimerState & { now: number } {
  const s = useSyncExternalStore(
    (fn) => {
      timerListeners.add(fn)
      return () => timerListeners.delete(fn)
    },
    () => snapshot
  )
  return { ...s.timer, now: s.at }
}
