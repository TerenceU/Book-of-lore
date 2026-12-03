import { app } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export interface AppConfig {
  vault: string | null
  recent: string[]
  bounds?: { x: number; y: number; width: number; height: number; maximized: boolean }
}

const file = (): string => path.join(app.getPath('userData'), 'config.json')

export function loadConfig(): AppConfig {
  try {
    if (existsSync(file())) return { vault: null, recent: [], ...JSON.parse(readFileSync(file(), 'utf8')) }
  } catch {
    /* configurazione rovinata: si riparte */
  }
  return { vault: null, recent: [] }
}

export function saveConfig(c: AppConfig): void {
  writeFileSync(file(), JSON.stringify(c, null, 2))
}
