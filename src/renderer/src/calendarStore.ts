// Calendario del mondo aperto: letto da .bookoflore/calendario.json, condiviso da tutta l'interfaccia.

import { useSyncExternalStore } from 'react'
import { Calendar, EMPTY_CALENDAR, cleanCalendar } from '@shared/calendar'

let current: Calendar = EMPTY_CALENDAR
let loadedFor: string | null = null
const listeners = new Set<() => void>()

const emit = (): void => listeners.forEach((fn) => fn())

export async function loadCalendar(root: string | null): Promise<void> {
  if (!root || loadedFor === root) return
  loadedFor = root
  try {
    current = cleanCalendar(await window.lore.readSetting('calendario'))
  } catch (e) {
    // si riproverà alla prossima apertura
    loadedFor = null
    console.error('Calendario non letto', e)
  }
  emit()
}

export async function saveCalendar(cal: Calendar): Promise<void> {
  current = cleanCalendar(cal)
  emit()
  await window.lore.writeSetting('calendario', current)
}

export function getCalendar(): Calendar {
  return current
}

export function useCalendar(): Calendar {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => current
  )
}
