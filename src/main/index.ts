import { app, BrowserWindow, ipcMain, Menu, shell } from 'electron'
import path from 'node:path'
import { registerVault } from './vault'
import { loadConfig, saveConfig } from './config'
import { startAutoUpdate } from './updater'

let win: BrowserWindow | null = null

function createWindow(): void {
  const b = loadConfig().bounds
  win = new BrowserWindow({
    width: b?.width ?? 1400,
    height: b?.height ?? 900,
    x: b?.x,
    y: b?.y,
    minWidth: 480,
    minHeight: 400,
    show: false,
    backgroundColor: '#2b1d12',
    title: 'Book Of Lore',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      // il controllo ortografico lo fa l'app col suo dizionario italiano
      spellcheck: false
    }
  })
  if (b?.maximized) win.maximize()
  win.once('ready-to-show', () => win?.show())
  win.on('close', () => {
    if (!win) return
    const c = loadConfig()
    c.bounds = { ...win.getNormalBounds(), maximized: win.isMaximized() }
    saveConfig(c)
  })
  // i link esterni si aprono nel browser, mai dentro l'app
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win?.webContents.getURL()) {
      e.preventDefault()
      if (/^https?:/.test(url)) shell.openExternal(url)
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else win.loadFile(path.join(__dirname, '../renderer/index.html'))
}

app.whenReady().then(() => {
  Menu.setApplicationMenu(null)
  registerVault(() => win!)
  // menu del tasto destro dell'editor: Incolla
  ipcMain.handle('edit:paste', (e) => e.sender.paste())
  createWindow()
  startAutoUpdate()
})

app.on('window-all-closed', () => app.quit())
