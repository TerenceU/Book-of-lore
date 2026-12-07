// Aggiornamenti dell'app Android, presi dalle Release di GitHub (gratis, nessun server nostro).
// - Interfaccia (quasi tutte le novità): si scarica da sola; si usa riavviando o alla prossima apertura.
// - Parte nativa (rara: nuovi permessi o plugin): serve il nuovo APK, si apre il download.
import { Browser } from '@capacitor/browser'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import type { UpdateState, Updates } from '@shared/api'
import { Release, UpdateInfo, decide, fromRelease } from './updateLogic'

const LATEST = 'https://api.github.com/repos/TerenceU/Book-of-lore/releases/latest'

let status: UpdateState = { state: 'idle' }
let pending: { kind: 'web'; id: string } | { kind: 'apk'; url: string } | null = null
const listeners = new Set<(s: UpdateState) => void>()

function set(s: UpdateState): void {
  status = s
  for (const l of listeners) l(s)
}

async function latest(): Promise<UpdateInfo> {
  const res = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) throw new Error(`GitHub non risponde (${res.status})`)
  const rel = (await res.json()) as Release
  const direct = fromRelease(rel)
  if (direct) return direct
  // Release vecchie (fino alla 0.1.9): i dati stanno solo in update.json
  const asset = rel.assets?.find((a) => a.name === 'update.json')
  if (!asset) throw new Error("L'ultima Release non ha update.json")
  const info = await fetch(asset.browser_download_url)
  if (!info.ok) throw new Error(`update.json non scaricabile (${info.status})`)
  return (await info.json()) as UpdateInfo
}

/** Da chiamare subito all'avvio: senza questa conferma il plugin torna alla versione precedente. */
export async function confirmStarted(): Promise<void> {
  await CapacitorUpdater.notifyAppReady()
}

async function check(): Promise<UpdateState> {
  if (status.state === 'checking' || status.state === 'downloading' || status.state === 'ready' || status.state === 'apk') return status
  try {
    set({ state: 'checking' })
    const info = await latest()
    const what = decide(info, { version: __APP_VERSION__, nativeLevel: __NATIVE_LEVEL__ })
    if (what === 'none') set({ state: 'none' })
    else if (what === 'apk') {
      pending = { kind: 'apk', url: info.apk }
      set({ state: 'apk', version: info.version })
    } else {
      if (!info.checksum) throw new Error("La Release non dà l'impronta SHA-256 dello zip")
      set({ state: 'downloading', version: info.version })
      const bundle = await CapacitorUpdater.download({ url: info.web, version: info.version, checksum: info.checksum })
      // se non si riavvia subito, si usa alla prossima apertura
      await CapacitorUpdater.next({ id: bundle.id })
      pending = { kind: 'web', id: bundle.id }
      set({ state: 'ready', version: info.version })
    }
  } catch (e) {
    set({ state: 'error', message: (e as Error)?.message ?? String(e) })
  }
  return status
}

export const mobileUpdates: Updates = {
  status: async () => status,
  check,
  install: async () => {
    if (pending?.kind === 'web') await CapacitorUpdater.set({ id: pending.id })
    else if (pending?.kind === 'apk') await Browser.open({ url: pending.url })
  },
  onStatus: (cb) => {
    listeners.add(cb)
    return () => void listeners.delete(cb)
  }
}
