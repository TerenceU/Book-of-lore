// Esportazione automatica (solo PC): per i libri scelti, il .docx (e/o il PDF) si riscrive da solo
// in una cartella, poco dopo che si smette di scrivere. Le scelte stanno in .bookoflore/esportazione-auto.json.
// Si accorge anche delle modifiche arrivate da fuori (dal telefono via OneDrive, da Obsidian).

import { useSyncExternalStore } from 'react'
import { type ExportOptions, exportFileName } from '@shared/exportCommon'
import { vault } from './store'
import { msTree } from './libri'
import { toExport } from './exportTree'

export type AutoFormat = 'docx' | 'pdf'

export interface AutoBook {
  formati: AutoFormat[]
  /** Cartella assoluta sul PC; se manca, <mondo>/Esportazioni. */
  cartella?: string
  opzioni: ExportOptions
  /** Impronta del testo e delle scelte all'ultima esportazione: se non cambia, non si riscrive. */
  firma?: string
  ultima?: number
}

interface AutoConfig {
  libri: Record<string, AutoBook>
}

export interface AutoStatus {
  state: 'ok' | 'working' | 'error'
  time: number
  message?: string
  files?: string[]
}

const SETTING = 'esportazione-auto'
/** Si esporta dopo questo tempo senza modifiche… */
const QUIET_MS = 30_000
/** …ma, scrivendo senza sosta, almeno ogni tanto. */
const MAX_WAIT_MS = 5 * 60_000
const RETRY_MS = 60_000

let config: AutoConfig = { libri: {} }
let root: string | null = null
let timer: number | undefined
let firstChange = 0
let running: Promise<void> | null = null
let unsubscribe: (() => void) | null = null
const status = new Map<string, AutoStatus>()
const listeners = new Set<() => void>()
let version = 0

const notify = (): void => {
  version++
  for (const l of listeners) l()
}

export const autoExportAvailable = (): boolean => !!window.lore.writeExport

/** Impronta veloce (FNV-1a) di un testo lungo. */
export function fingerprint(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(36) + ':' + s.length.toString(36)
}

function bookNode(name: string) {
  return msTree().find((n) => n.kind === 'group' && n.level === 'libro' && n.name === name)
}

/** Apre il mondo: legge le scelte e comincia a seguire le modifiche. */
export async function startAutoExport(r: string | null): Promise<void> {
  stopAutoExport()
  if (!autoExportAvailable() || !r) return
  root = r
  try {
    const raw = (await window.lore.readSetting(SETTING)) as AutoConfig | null
    config = raw && typeof raw === 'object' && raw.libri ? raw : { libri: {} }
  } catch {
    config = { libri: {} }
  }
  if (root !== r) return
  unsubscribe = vault.subscribe(() => schedule(QUIET_MS))
  notify()
  // all'apertura: recupera quello che è cambiato mentre l'app era chiusa
  schedule(5_000)
}

export function stopAutoExport(): void {
  window.clearTimeout(timer)
  unsubscribe?.()
  unsubscribe = null
  root = null
  config = { libri: {} }
  status.clear()
  firstChange = 0
}

function schedule(delay: number): void {
  if (!root || !Object.keys(config.libri).length) return
  const now = Date.now()
  if (!firstChange) firstChange = now
  const wait = Math.max(1000, Math.min(delay, firstChange + MAX_WAIT_MS - now))
  window.clearTimeout(timer)
  timer = window.setTimeout(() => void runAll(), wait)
}

async function runAll(): Promise<void> {
  if (running) {
    await running
    schedule(QUIET_MS)
    return
  }
  firstChange = 0
  running = (async () => {
    for (const name of Object.keys(config.libri)) await exportBook(name, false)
  })()
  try {
    await running
  } finally {
    running = null
  }
}

/** Esporta un libro se è cambiato (o sempre, con `force`). */
async function exportBook(name: string, force: boolean): Promise<void> {
  const cfg = config.libri[name]
  const node = bookNode(name)
  if (!cfg || !node || !cfg.formati.length) return
  const tree = toExport(node)
  const firma = fingerprint(JSON.stringify([tree, cfg.opzioni, cfg.formati, cfg.cartella ?? '']))
  if (!force && firma === cfg.firma) return
  status.set(name, { state: 'working', time: Date.now() })
  notify()
  try {
    const files: string[] = []
    for (const f of cfg.formati) {
      let data: ArrayBuffer
      if (f === 'pdf') data = await (await import('./pdfRender')).buildPdf(tree, cfg.opzioni)
      else data = await (await import('@shared/docxExport')).buildDocx(tree, cfg.opzioni)
      files.push(await window.lore.writeExport!(cfg.cartella ?? null, exportFileName(name, f), data))
    }
    cfg.firma = firma
    cfg.ultima = Date.now()
    status.set(name, { state: 'ok', time: Date.now(), files })
    await window.lore.writeSetting(SETTING, config)
  } catch (e) {
    status.set(name, { state: 'error', time: Date.now(), message: (e as Error).message })
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void runAll(), RETRY_MS)
  }
  notify()
}

/** Le scelte dell'esportazione automatica di un libro, se è accesa. */
export function getAutoBook(name: string): AutoBook | undefined {
  return config.libri[name]
}

/** Accende (con queste scelte) o spegne l'esportazione automatica di un libro, ed esporta subito. */
export async function setAutoBook(name: string, cfg: Omit<AutoBook, 'firma' | 'ultima'> | null): Promise<void> {
  if (cfg) config.libri[name] = { ...cfg }
  else {
    delete config.libri[name]
    status.delete(name)
  }
  await window.lore.writeSetting(SETTING, config)
  notify()
  if (cfg) {
    // aspetta un'eventuale esportazione in corso, poi riscrive subito con le scelte nuove
    if (running) await running
    await exportBook(name, true)
  }
}

export function autoStatus(name: string): AutoStatus | undefined {
  return status.get(name)
}

/** Si aggiorna quando cambiano scelte o stato dell'esportazione automatica. */
export function useAutoExport(): number {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => version
  )
}
