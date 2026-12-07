// Aggiornamenti dell'app Android, presi dalle Release di GitHub (gratis, nessun server nostro).
// - Interfaccia (quasi tutte le novità): si scarica da sola e si usa al riavvio successivo.
// - Parte nativa (rara: nuovi permessi o plugin): l'app avvisa e apre il download del nuovo APK.
import { Browser } from '@capacitor/browser'
import { CapacitorUpdater } from '@capgo/capacitor-updater'
import { UpdateInfo, decide } from './updateLogic'

const LATEST = 'https://api.github.com/repos/TerenceU/Book-of-lore/releases/latest'
const UNA_ORA = 60 * 60 * 1000
const LAST_CHECK = 'bol-update-check'

async function latest(): Promise<UpdateInfo | null> {
  const res = await fetch(LATEST, { headers: { Accept: 'application/vnd.github+json' } })
  if (!res.ok) return null
  const rel = (await res.json()) as { assets?: { name: string; browser_download_url: string }[] }
  const asset = rel.assets?.find((a) => a.name === 'update.json')
  if (!asset) return null
  const info = await fetch(asset.browser_download_url)
  return info.ok ? ((await info.json()) as UpdateInfo) : null
}

/** Da chiamare all'avvio: conferma che l'interfaccia funziona e cerca novità (al massimo una volta l'ora). */
export async function checkUpdates(ask: (title: string, message: string, ok: string) => Promise<boolean>): Promise<void> {
  // senza questa conferma il plugin torna alla versione precedente (protezione contro un aggiornamento rotto)
  await CapacitorUpdater.notifyAppReady()
  const last = Number(localStorage.getItem(LAST_CHECK) ?? 0)
  if (Date.now() - last < UNA_ORA) return
  localStorage.setItem(LAST_CHECK, String(Date.now()))

  const info = await latest()
  if (!info) return
  const current = await CapacitorUpdater.current()
  const version = current.bundle.version && current.bundle.version !== 'builtin' ? current.bundle.version : __APP_VERSION__
  const what = decide(info, { version, nativeLevel: __NATIVE_LEVEL__ })
  if (what === 'web') {
    const bundle = await CapacitorUpdater.download({ url: info.web, version: info.version })
    // si usa alla prossima apertura dell'app, così non si interrompe niente
    await CapacitorUpdater.next({ id: bundle.id })
  } else if (what === 'apk') {
    const ok = await ask(
      `Nuova versione ${info.version}`,
      "Questa versione cambia anche la parte Android dell'app: va installato il nuovo APK. Si apre il download; poi tocca il file per aggiornare (i tuoi mondi restano su OneDrive).",
      'Scarica'
    )
    if (ok) await Browser.open({ url: info.apk })
  }
}
