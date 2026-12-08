// window.lore per il telefono: stessa interfaccia del PC, ma i file stanno su OneDrive.
import { App as CapApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Preferences } from '@capacitor/preferences'
import type { LoreApi, VaultEvent } from '@shared/api'
import { graphFetch, isLoggedIn, login, logout } from './auth'
import { OneDriveVault } from './onedriveVault'
import { idbCache } from './idb'
import { pickFolder } from './FolderPicker'
import { mobileUpdates } from './updates'

const CURRENT = 'bol-current'
const RECENT = 'bol-recent'
/** Ogni quanto chiedere a OneDrive se è cambiato qualcosa (con l'app in primo piano). */
const POLL_MS = 20_000

let vault: OneDriveVault | null = null
const listeners = new Set<(e: VaultEvent) => void>()
let timer: number | undefined

const deps = {
  graph: graphFetch,
  download: async (url: string): Promise<string> => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Download da OneDrive non riuscito (${res.status})`)
    return res.text()
  },
  cache: idbCache
}

const need = (): OneDriveVault => {
  if (!vault) throw new Error('Nessun mondo aperto')
  return vault
}

async function getList(key: string): Promise<string[]> {
  try {
    return JSON.parse((await Preferences.get({ key })).value ?? '[]') as string[]
  } catch {
    return []
  }
}

function startSync(): void {
  window.clearInterval(timer)
  const tick = (): void => {
    if (document.visibilityState === 'visible') vault?.sync().catch((e) => console.warn('Allineamento OneDrive', e))
  }
  timer = window.setInterval(tick, POLL_MS)
  document.addEventListener('visibilitychange', tick)
}

void CapApp.addListener('resume', () => {
  vault?.sync().catch((e) => console.warn('Allineamento OneDrive', e))
})

export const mobileLore: LoreApi = {
  platform: 'android',
  updates: mobileUpdates,

  async current() {
    if (!(await isLoggedIn())) return null
    return (await Preferences.get({ key: CURRENT })).value
  },

  async choose() {
    if (!(await isLoggedIn())) await login()
    const p = await pickFolder()
    return p === null ? null : `onedrive:${p}`
  },

  async open(root) {
    if (!root.startsWith('onedrive:')) throw new Error(`Non è una cartella di OneDrive: ${root}`)
    const v = new OneDriveVault(root.slice('onedrive:'.length), deps)
    const scan = await v.open()
    vault = v
    v.onEvent((e) => listeners.forEach((l) => l(e)))
    await Preferences.set({ key: CURRENT, value: root })
    const recent = [root, ...(await getList(RECENT)).filter((r) => r !== root)].slice(0, 8)
    await Preferences.set({ key: RECENT, value: JSON.stringify(recent) })
    startSync()
    return scan
  },

  recent: () => getList(RECENT),
  write: (p, t) => need().write(p, t),
  create: (p, t) => need().create(p, t),
  mkdir: (p) => need().mkdir(p),
  move: (a, b) => need().move(a, b),
  trash: (p) => need().trash(p),

  async reveal(p) {
    const url = await need().webUrl(p)
    if (url) await Browser.open({ url })
  },

  async importFa() {
    throw new Error("L'importazione da Fantasia Archive si fa dal PC: poi metti la cartella in OneDrive")
  },

  async saveExport(name, data) {
    const rel = `Esportazioni/${name}`
    const type = name.endsWith('.docx')
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : name.endsWith('.pdf')
        ? 'application/pdf'
        : 'application/octet-stream'
    await need().writeBinary(rel, data, type)
    return `OneDrive › ${rel}`
  },

  listAux: (p) => need().listAux(p),
  readAux: (p) => need().readAux(p),
  writeAux: (p, t) => need().writeAux(p, t),
  deleteAux: (p) => need().deleteAux(p),
  readSetting: (n) => need().readSetting(n),
  writeSetting: (n, d) => need().writeSetting(n, d),

  onEvent(cb) {
    listeners.add(cb)
    return () => listeners.delete(cb)
  },

  async logout() {
    window.clearInterval(timer)
    vault = null
    await Preferences.remove({ key: CURRENT })
    await logout()
  }
}
