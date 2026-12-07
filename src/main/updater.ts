// Aggiornamenti automatici della versione installata (Setup), presi dalle Release di GitHub.
// Si scaricano da soli; poi l'interfaccia chiede se riavviare (o si installano alla chiusura).
// La versione portatile non si aggiorna da sola: si riscarica a mano.
import { app, BrowserWindow, ipcMain } from 'electron'
import { autoUpdater } from 'electron-updater'
import type { UpdateState } from '../shared/api'

const SEI_ORE = 6 * 60 * 60 * 1000

let status: UpdateState = { state: 'idle' }

function set(s: UpdateState): void {
  status = s
  for (const w of BrowserWindow.getAllWindows()) w.webContents.send('update:status', s)
}

async function check(): Promise<UpdateState> {
  if (status.state === 'manual' || status.state === 'ready' || status.state === 'downloading' || status.state === 'checking')
    return status
  try {
    set({ state: 'checking' })
    await autoUpdater.checkForUpdates()
  } catch (e) {
    set({ state: 'error', message: (e as Error)?.message ?? String(e) })
  }
  return status
}

export function startAutoUpdate(): void {
  ipcMain.handle('update:status', () => status)
  ipcMain.handle('update:check', () => check())
  ipcMain.handle('update:install', () => {
    if (status.state === 'ready') autoUpdater.quitAndInstall()
  })

  if (!app.isPackaged) return set({ state: 'manual', message: "Versione di sviluppo: non si aggiorna da sola." })
  if (process.env.PORTABLE_EXECUTABLE_DIR)
    return set({
      state: 'manual',
      message: 'Versione portatile: non si aggiorna da sola. Usa il Setup, oppure scarica il nuovo exe dalla pagina Releases.'
    })

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-available', (info) => set({ state: 'downloading', version: info.version }))
  autoUpdater.on('download-progress', (p) =>
    set({ state: 'downloading', version: status.state === 'downloading' ? status.version : undefined, percent: Math.round(p.percent) })
  )
  autoUpdater.on('update-not-available', () => set({ state: 'none' }))
  autoUpdater.on('update-downloaded', (info) => set({ state: 'ready', version: info.version }))
  autoUpdater.on('error', (e) => set({ state: 'error', message: e?.message ?? String(e) }))
  void check()
  setInterval(() => void check(), SEI_ORE)
}
