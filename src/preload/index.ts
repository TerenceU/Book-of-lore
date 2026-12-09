import { contextBridge, ipcRenderer } from 'electron'
import type { LoreApi, UpdateState, VaultEvent } from '../shared/api'

const api: LoreApi = {
  platform: 'desktop',
  paste: () => ipcRenderer.invoke('edit:paste'),
  updates: {
    status: () => ipcRenderer.invoke('update:status'),
    check: () => ipcRenderer.invoke('update:check'),
    install: () => ipcRenderer.invoke('update:install'),
    onStatus: (cb) => {
      const fn = (_: unknown, s: UpdateState): void => cb(s)
      ipcRenderer.on('update:status', fn)
      return () => ipcRenderer.removeListener('update:status', fn)
    }
  },
  current: () => ipcRenderer.invoke('vault:current'),
  choose: () => ipcRenderer.invoke('vault:choose'),
  open: (root) => ipcRenderer.invoke('vault:open', root),
  recent: () => ipcRenderer.invoke('vault:recent'),
  write: (p, text) => ipcRenderer.invoke('vault:write', p, text),
  create: (p, text) => ipcRenderer.invoke('vault:create', p, text),
  mkdir: (p) => ipcRenderer.invoke('vault:mkdir', p),
  move: (from, to) => ipcRenderer.invoke('vault:move', from, to),
  trash: (p) => ipcRenderer.invoke('vault:trash', p),
  reveal: (p) => ipcRenderer.invoke('vault:reveal', p),
  importFa: () => ipcRenderer.invoke('vault:importFa'),
  saveExport: (name, data) => ipcRenderer.invoke('vault:saveExport', name, data),
  showExport: (p) => ipcRenderer.invoke('vault:showExport', p),
  listAux: (p) => ipcRenderer.invoke('vault:listAux', p),
  readAux: (p) => ipcRenderer.invoke('vault:readAux', p),
  writeAux: (p, text) => ipcRenderer.invoke('vault:writeAux', p, text),
  deleteAux: (p) => ipcRenderer.invoke('vault:deleteAux', p),
  writeExport: (dir, name, data) => ipcRenderer.invoke('vault:writeExport', dir, name, data),
  chooseExportDir: () => ipcRenderer.invoke('vault:chooseExportDir'),
  readSetting: (name) => ipcRenderer.invoke('vault:readSetting', name),
  writeSetting: (name, data) => ipcRenderer.invoke('vault:writeSetting', name, data),
  onEvent: (cb) => {
    const fn = (_: unknown, e: VaultEvent): void => cb(e)
    ipcRenderer.on('vault:event', fn)
    return () => ipcRenderer.removeListener('vault:event', fn)
  }
}

contextBridge.exposeInMainWorld('lore', api)
