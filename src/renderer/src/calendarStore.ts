// Calendario del mondo aperto: letto da .bookoflore/calendario.json, condiviso da tutta l'interfaccia.
// Le ere hanno la loro scheda in Eventi/Ere e sono i file a comandare (vedi @shared/ere).
//
// Sicurezza dei dati: finché il calendario del mondo aperto non è stato letto dal disco non si scrive niente
// (né il calendario né le schede). Prima si poteva salvare un calendario vuoto sopra quello vero.

import { useSyncExternalStore } from 'react'
import { Calendar, EMPTY_CALENDAR, cleanCalendar } from '@shared/calendar'
import {
  ERA_KEY,
  ERE_FOLDER,
  type EraNote,
  calendarFromEraNotes,
  eraNoteDates,
  eraNotes,
  eraPages,
  eraTitle,
  erasWithoutNote
} from '@shared/ere'
import { TYPE_BY_ID } from '@shared/schema'
import { typeFolder, vault } from './store'

let current: Calendar = EMPTY_CALENDAR
/** Mondo di cui `current` è il calendario letto dal disco (null: non ancora letto). */
let readyFor: string | null = null
/** Mondo di cui si sta leggendo il calendario. */
let loadingFor: string | null = null
const listeners = new Set<() => void>()

const emit = (): void => listeners.forEach((fn) => fn())
const ready = (): boolean => !!vault.root && readyFor === vault.root

export async function loadCalendar(root: string | null): Promise<void> {
  if (!root || readyFor === root || loadingFor === root) return
  loadingFor = root
  readyFor = null
  current = EMPTY_CALENDAR
  emit()
  try {
    const cal = cleanCalendar(await window.lore.readSetting('calendario'))
    if (loadingFor !== root) return // nel frattempo si è aperto un altro mondo
    current = cal
    readyFor = root
  } catch (e) {
    console.error('Calendario non letto', e)
  } finally {
    if (loadingFor === root) loadingFor = null
  }
  emit()
  if (!ready()) return
  watchEraNotes()
  await syncEras()
}

/** Salva il calendario e porta le schede delle ere agli stessi anni. */
export async function saveCalendar(cal: Calendar): Promise<void> {
  if (!ready()) throw new Error('il calendario non è ancora stato letto, riprova tra un attimo')
  await persist(cal)
  await writeEraNotes()
}

async function persist(cal: Calendar): Promise<void> {
  current = cleanCalendar(cal)
  emit()
  await window.lore.writeSetting('calendario', current)
}

/** Il calendario del mondo aperto, fuori da React (es. per i menu). */
export const currentCalendar = (): Calendar => current

export function useCalendar(): Calendar {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      // modulo ricaricato (o mondo cambiato) senza che nessuno l'abbia chiesto: si legge adesso
      if (!ready()) void loadCalendar(vault.root)
      return () => listeners.delete(fn)
    },
    () => current
  )
}

// ---- ere ↔ schede in Eventi/Ere ----

/** Tutte le schede delle ere del mondo aperto. */
export const currentEraPages = (): EraNote[] => eraPages(vault.notes.values())
/** Le schede delle ere, una per numero. */
export const currentEraNotes = (): Map<number, EraNote> => eraNotes(currentEraPages())

/** Cartella delle schede delle ere. */
const ereFolder = (): string => `${typeFolder(TYPE_BY_ID.get('eventi')!)}/${ERE_FOLDER}`

/** Mentre si scrivono le schede delle ere il calendario non le ascolta: a metà direbbero ancora gli anni vecchi. */
let writing = false

/** Porta le schede delle ere al calendario: crea quelle che mancano, riscrive Inizio e Fine cambiati. */
async function writeEraNotes(): Promise<void> {
  if (writing || !ready()) return
  writing = true
  try {
    const eventi = TYPE_BY_ID.get('eventi')
    const pages = currentEraNotes()
    let created = false
    for (const e of erasWithoutNote(current, pages)) {
      const fm: Record<string, unknown> = { [ERA_KEY]: e.numero }
      for (const [k, v] of Object.entries(eraNoteDates(e, { inizio: '', fine: '' }, current) ?? {})) if (v !== null) fm[k] = v
      await vault.createNote(ereFolder(), eraTitle(e), eventi, { fm, body: '' })
      created = true
    }
    for (const e of current.ere) {
      const page = pages.get(e.numero)
      const patch = page && eraNoteDates(e, page, current)
      const n = patch && vault.notes.get(page.path)
      if (!patch || !n) continue
      const fm = { ...n.fm }
      for (const [k, v] of Object.entries(patch))
        if (v === null) delete fm[k]
        else fm[k] = v
      await vault.save(n.path, fm, n.body)
    }
    // le schede appena create legano i loro mesi all'era (id della scheda nel calendario)
    const linked = created && calendarFromEraNotes(current, currentEraPages(), true)
    if (linked) await persist(linked)
  } catch (err) {
    console.error('Schede delle ere non aggiornate', err)
  } finally {
    writing = false
  }
}

/**
 * All'apertura il calendario prende dalle schede numeri, nomi, anni scritti ed ere nuove (un campo vuoto non
 * toglie l'anno: le schede appena create non ce l'hanno), poi le schede si allineano al calendario.
 */
async function syncEras(): Promise<void> {
  if (!ready()) return
  const next = calendarFromEraNotes(current, currentEraPages(), true)
  if (next) await persist(next)
  await writeEraNotes()
}

let watching = false

/** Una scheda di un'era cambiata (numero, titolo, anni) o nuova aggiorna il calendario. */
function watchEraNotes(): void {
  if (watching) return
  watching = true
  vault.subscribe(() => {
    if (!ready() || writing) return
    const next = calendarFromEraNotes(current, currentEraPages())
    if (next) persist(next).catch((e) => console.error('Calendario non salvato', e))
  })
}
