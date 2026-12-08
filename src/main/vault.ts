import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import fs from 'node:fs/promises'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { watch, FSWatcher } from 'chokidar'
import type { VaultEvent, VaultFile, VaultScan } from '../shared/api'
import { convertFa, parseFaExport, FaBlueprint, FaDoc } from '../shared/faImport'
import { loadConfig, saveConfig } from './config'

let root: string | null = null
let watcher: FSWatcher | null = null
/** Ultimo contenuto scritto dall'app per ogni file: serve a ignorare l'eco del watcher. */
const ownWrites = new Map<string, string>()

const IGNORED_DIR = /(^|[\\/])(\.[^\\/]+|node_modules)([\\/]|$)/

function toRel(abs: string): string {
  return path.relative(root!, abs).split(path.sep).join('/')
}

/** Percorso assoluto dentro il mondo; rifiuta tutto ciò che esce dalla cartella. */
function toAbs(rel: string): string {
  if (!root) throw new Error('Nessuna cartella aperta')
  const abs = path.resolve(root, rel)
  const r = path.relative(root, abs)
  if (!r || r.startsWith('..') || path.isAbsolute(r)) throw new Error(`Percorso non valido: ${rel}`)
  return abs
}

async function scan(dir: string): Promise<VaultScan> {
  const files: VaultFile[] = []
  const folders: string[] = []
  const walk = async (abs: string): Promise<void> => {
    for (const ent of await fs.readdir(abs, { withFileTypes: true })) {
      if (ent.name.startsWith('.') || ent.name === 'node_modules') continue
      const p = path.join(abs, ent.name)
      if (ent.isDirectory()) {
        folders.push(toRel(p))
        await walk(p)
      } else if (ent.name.toLowerCase().endsWith('.md')) {
        const [text, st] = await Promise.all([fs.readFile(p, 'utf8'), fs.stat(p)])
        files.push({ path: toRel(p), text, mtime: st.mtimeMs })
      }
    }
  }
  await walk(dir)
  return { root: dir, files, folders }
}

function send(win: BrowserWindow, e: VaultEvent): void {
  if (!win.isDestroyed()) win.webContents.send('vault:event', e)
}

async function startWatcher(win: BrowserWindow): Promise<void> {
  await watcher?.close()
  const dir = root!
  watcher = watch(dir, {
    ignoreInitial: true,
    ignored: (p) => IGNORED_DIR.test(path.relative(dir, p)),
    awaitWriteFinish: { stabilityThreshold: 150, pollInterval: 50 }
  })
  const onFile = async (kind: 'add' | 'change', abs: string): Promise<void> => {
    if (!abs.toLowerCase().endsWith('.md')) return
    try {
      const rel = toRel(abs)
      const [text, st] = await Promise.all([fs.readFile(abs, 'utf8'), fs.stat(abs)])
      if (ownWrites.get(rel) === text) return
      ownWrites.delete(rel)
      send(win, { kind, path: rel, text, mtime: st.mtimeMs })
    } catch {
      /* il file è già sparito */
    }
  }
  watcher
    .on('add', (p) => onFile('add', p))
    .on('change', (p) => onFile('change', p))
    .on('unlink', (p) => {
      if (!p.toLowerCase().endsWith('.md')) return
      ownWrites.delete(toRel(p))
      send(win, { kind: 'unlink', path: toRel(p) })
    })
    .on('addDir', (p) => p !== dir && send(win, { kind: 'addDir', path: toRel(p) }))
    .on('unlinkDir', (p) => send(win, { kind: 'unlinkDir', path: toRel(p) }))
}

async function openVault(win: BrowserWindow, dir: string): Promise<VaultScan> {
  root = path.resolve(dir)
  ownWrites.clear()
  const cfg = loadConfig()
  cfg.vault = root
  cfg.recent = [root, ...cfg.recent.filter((r) => path.resolve(r).toLowerCase() !== root!.toLowerCase())].slice(0, 8)
  saveConfig(cfg)
  const result = await scan(root)
  await startWatcher(win)
  win.setTitle(`${path.basename(root)} — Book Of Lore`)
  return result
}

async function writeAtomic(abs: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(abs), { recursive: true })
  const tmp = `${abs}.${process.pid}.tmp`
  await fs.writeFile(tmp, text, 'utf8')
  try {
    await fs.rename(tmp, abs)
  } catch {
    // Windows: la rinomina fallisce se un altro programma tiene aperto il file
    await fs.writeFile(abs, text, 'utf8')
    await fs.rm(tmp, { force: true })
  }
}

/** Legge un'esportazione FA: una cartella con i .txt (o la cartella convertita con i .json). */
function readFaFolder(dir: string): { blueprints: FaBlueprint[]; docs: Record<string, FaDoc[]> } {
  const docs: Record<string, FaDoc[]> = {}
  let blueprints: FaBlueprint[] = []
  for (const f of readdirSync(dir)) {
    const name = f.replace(/\.txt$/, '')
    if (f.endsWith('.txt')) {
      const list = parseFaExport(readFileSync(path.join(dir, f), 'utf8'))
      if (name === 'blueprints') blueprints = list as unknown as FaBlueprint[]
      else if (name !== 'project-data') docs[name] = list
    }
  }
  if (!Object.keys(docs).length) throw new Error('Nella cartella non ci sono file .txt esportati da Fantasia Archive')
  if (!blueprints.length) throw new Error('Manca blueprints.txt: serve per riconoscere i campi')
  return { blueprints, docs }
}

export function registerVault(getWin: () => BrowserWindow): void {
  ipcMain.handle('vault:current', () => {
    const v = loadConfig().vault
    return v && existsSync(v) ? v : null
  })
  ipcMain.handle('vault:recent', () => loadConfig().recent.filter((r) => existsSync(r)))
  ipcMain.handle('vault:choose', async () => {
    const r = await dialog.showOpenDialog(getWin(), {
      title: 'Scegli la cartella del mondo',
      properties: ['openDirectory', 'createDirectory']
    })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('vault:open', (_e, dir: string) => openVault(getWin(), dir))
  ipcMain.handle('vault:write', async (_e, rel: string, text: string) => {
    const abs = toAbs(rel)
    ownWrites.set(rel, text)
    await writeAtomic(abs, text)
    return (await fs.stat(abs)).mtimeMs
  })
  ipcMain.handle('vault:create', async (_e, rel: string, text: string) => {
    const ext = path.extname(rel)
    const stem = rel.slice(0, rel.length - ext.length)
    let candidate = rel
    for (let n = 2; existsSync(toAbs(candidate)); n++) candidate = `${stem} ${n}${ext}`
    ownWrites.set(candidate, text)
    await writeAtomic(toAbs(candidate), text)
    return candidate
  })
  ipcMain.handle('vault:mkdir', async (_e, rel: string) => {
    await fs.mkdir(toAbs(rel), { recursive: true })
  })
  ipcMain.handle('vault:move', async (_e, from: string, to: string) => {
    const a = toAbs(from)
    const b = toAbs(to)
    if (a === b) return
    // su Windows "Nome" → "nome" è la stessa cartella: si passa da un nome temporaneo
    if (a.toLowerCase() !== b.toLowerCase() && existsSync(b)) throw new Error(`Esiste già: ${to}`)
    await fs.mkdir(path.dirname(b), { recursive: true })
    if (a.toLowerCase() === b.toLowerCase()) {
      const tmp = `${a}.rinomina-${Date.now()}`
      await fs.rename(a, tmp)
      await fs.rename(tmp, b)
    } else await fs.rename(a, b)
  })
  ipcMain.handle('vault:trash', async (_e, rel: string) => {
    await shell.trashItem(toAbs(rel))
  })
  ipcMain.handle('vault:reveal', (_e, rel: string) => {
    shell.showItemInFolder(rel ? toAbs(rel) : root!)
  })
  ipcMain.handle('vault:saveExport', async (_e, name: string, data: ArrayBuffer) => {
    if (!root) throw new Error('Nessuna cartella aperta')
    const dir = path.join(root, 'Esportazioni')
    await fs.mkdir(dir, { recursive: true })
    const ext = path.extname(name).slice(1)
    const r = await dialog.showSaveDialog(getWin(), {
      title: 'Esporta',
      defaultPath: path.join(dir, path.basename(name)),
      filters:
        ext === 'docx'
          ? [{ name: 'Documento Word', extensions: ['docx'] }]
          : ext === 'pdf'
            ? [{ name: 'Documento PDF', extensions: ['pdf'] }]
            : []
    })
    if (r.canceled || !r.filePath) return null
    await fs.writeFile(r.filePath, Buffer.from(data))
    return r.filePath
  })
  /** File di servizio: solo dentro .bookoflore. */
  const auxPath = (rel: string): string => {
    if (!/^\.bookoflore\//.test(rel) || rel.split('/').includes('..')) throw new Error(`Percorso non valido: ${rel}`)
    return toAbs(rel)
  }
  ipcMain.handle('vault:listAux', async (_e, rel: string) => {
    try {
      return (await fs.readdir(auxPath(rel), { withFileTypes: true })).filter((d) => d.isFile()).map((d) => d.name)
    } catch {
      return []
    }
  })
  ipcMain.handle('vault:readAux', async (_e, rel: string) => {
    try {
      return await fs.readFile(auxPath(rel), 'utf8')
    } catch {
      return null
    }
  })
  ipcMain.handle('vault:writeAux', async (_e, rel: string, text: string) => {
    await writeAtomic(auxPath(rel), text)
  })
  ipcMain.handle('vault:deleteAux', async (_e, rel: string) => {
    await fs.rm(auxPath(rel), { force: true })
  })
  ipcMain.handle('vault:chooseExportDir', async () => {
    const r = await dialog.showOpenDialog(getWin(), {
      title: 'Cartella per l\'esportazione automatica',
      defaultPath: root ? path.join(root, 'Esportazioni') : undefined,
      properties: ['openDirectory', 'createDirectory']
    })
    return r.canceled ? null : r.filePaths[0]
  })
  ipcMain.handle('vault:writeExport', async (_e, dir: string | null, name: string, data: ArrayBuffer) => {
    if (!root) throw new Error('Nessuna cartella aperta')
    const target = dir || path.join(root, 'Esportazioni')
    await fs.mkdir(target, { recursive: true })
    const abs = path.join(target, path.basename(name))
    const tmp = `${abs}.${process.pid}.tmp`
    await fs.writeFile(tmp, Buffer.from(data))
    try {
      await fs.rename(tmp, abs)
    } catch (e) {
      await fs.rm(tmp, { force: true })
      const code = (e as NodeJS.ErrnoException).code
      if (code === 'EBUSY' || code === 'EPERM' || code === 'EACCES') throw new Error(`${path.basename(name)} è aperto in un altro programma (Word?)`)
      throw e
    }
    return abs
  })
  ipcMain.handle('vault:showExport', (_e, abs: string) => {
    shell.showItemInFolder(abs)
  })
  const settingFile = (name: string): string => {
    if (!/^[a-z0-9-]+$/.test(name)) throw new Error(`Nome di impostazione non valido: ${name}`)
    if (!root) throw new Error('Nessuna cartella aperta')
    return path.join(root, '.bookoflore', `${name}.json`)
  }
  ipcMain.handle('vault:readSetting', async (_e, name: string) => {
    try {
      return JSON.parse(await fs.readFile(settingFile(name), 'utf8'))
    } catch {
      return null
    }
  })
  ipcMain.handle('vault:writeSetting', async (_e, name: string, data: unknown) => {
    await writeAtomic(settingFile(name), JSON.stringify(data, null, 2) + '\n')
  })
  ipcMain.handle('vault:importFa', async () => {
    const win = getWin()
    const src = await dialog.showOpenDialog(win, {
      title: 'Cartella esportata da Fantasia Archive (con i file .txt)',
      properties: ['openDirectory']
    })
    if (src.canceled) return null
    const data = readFaFolder(src.filePaths[0])
    const dest = await dialog.showOpenDialog(win, {
      title: 'Cartella vuota in cui creare il nuovo mondo',
      properties: ['openDirectory', 'createDirectory']
    })
    if (dest.canceled) return null
    const out = dest.filePaths[0]
    const inside = readdirSync(out).filter((f) => !f.startsWith('.'))
    if (inside.length) throw new Error('La cartella di destinazione deve essere vuota')
    const res = convertFa(data)
    for (const f of res.files) await writeAtomic(path.join(out, ...f.path.split('/')), f.text)
    return { root: out, files: res.files.length, warnings: res.warnings, counts: res.counts }
  })
}
