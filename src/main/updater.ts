// Aggiornamenti automatici della versione installata (Setup), presi dalle Release di GitHub.
// Si scaricano in silenzio e si installano quando si chiude l'app.
// La versione portatile non si aggiorna da sola: si riscarica a mano.
import { app } from 'electron'
import { autoUpdater } from 'electron-updater'

const SEI_ORE = 6 * 60 * 60 * 1000

export function startAutoUpdate(): void {
  if (!app.isPackaged || process.env.PORTABLE_EXECUTABLE_DIR) return
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('error', (e) => console.warn('Aggiornamento non riuscito:', e?.message ?? e))
  const check = (): void => {
    autoUpdater.checkForUpdatesAndNotify().catch((e) => console.warn('Controllo aggiornamenti:', e?.message ?? e))
  }
  check()
  setInterval(check, SEI_ORE)
}
