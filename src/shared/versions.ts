// Versioni delle scene: copie del testo in .bookoflore/versioni/<id della scena>/<data>[ ~ nome].md.
// L'id (nel frontmatter) non cambia quando la scena si rinomina o si sposta, così le versioni la seguono.

import { diffWordsWithSpace } from 'diff'

export const VERSIONS_DIR = '.bookoflore/versioni'
/** Ogni quanto, mentre si scrive, si fa da sola una versione nuova. */
export const AUTO_EVERY_MS = 10 * 60_000
/** Le versioni più recenti che si tengono sempre tutte. */
export const KEEP_RECENT = 30

export interface VersionInfo {
  /** Nome del file dentro la cartella della scena. */
  file: string
  time: number
  /** Nome dato a mano («prima della revisione»…): queste non si cancellano mai da sole. */
  label?: string
}

export const versionDir = (id: string): string => `${VERSIONS_DIR}/${id.replace(/[^\w-]/g, '_')}`

const pad = (n: number, w = 2): string => String(n).padStart(w, '0')

/** «2026-12-08T17-30-05-123Z ~ nome.md» (ora UTC: i nomi si ordinano da soli e sono uguali su PC e telefono). */
export function versionFileName(time: number, label?: string): string {
  const d = new Date(time)
  const stamp = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}-${pad(d.getUTCMinutes())}-${pad(d.getUTCSeconds())}-${pad(d.getUTCMilliseconds(), 3)}Z`
  const clean = (label ?? '')
    .replace(/[\\/:*?"<>|\r\n]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60)
  return clean ? `${stamp} ~ ${clean}.md` : `${stamp}.md`
}

const NAME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z(?: ~ (.+))?\.md$/

export function parseVersionName(file: string): VersionInfo | null {
  const m = NAME.exec(file)
  if (!m) return null
  const time = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7])
  return m[8] ? { file, time, label: m[8] } : { file, time }
}

/** Versioni da un elenco di nomi di file, dalla più nuova. */
export function parseVersions(files: string[]): VersionInfo[] {
  return files
    .map(parseVersionName)
    .filter((v): v is VersionInfo => !!v)
    .sort((a, b) => b.time - a.time)
}

const DAY = 86_400_000

/**
 * Quali versioni cancellare: si tengono quelle con un nome, le ultime 30, poi una al giorno per un mese
 * e una alla settimana per il resto (sempre la più recente di quel giorno o settimana).
 */
export function versionsToPrune(list: VersionInfo[], now: number): VersionInfo[] {
  const sorted = [...list].sort((a, b) => b.time - a.time)
  const seen = new Set<string>()
  const out: VersionInfo[] = []
  sorted.forEach((v, i) => {
    if (v.label || i < KEEP_RECENT) return
    const age = now - v.time
    const bucket = age < 30 * DAY ? `g${Math.floor(v.time / DAY)}` : `s${Math.floor((v.time + 3 * DAY) / (7 * DAY))}`
    if (seen.has(bucket)) out.push(v)
    else seen.add(bucket)
  })
  return out
}

export type DiffPart = { kind: 'same' | 'add' | 'del'; text: string }

/** Differenze parola per parola dal testo `from` al testo `to`. */
export function wordDiff(from: string, to: string): { parts: DiffPart[]; added: number; removed: number } {
  const words = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length
  let added = 0
  let removed = 0
  const parts = diffWordsWithSpace(from, to).map((c): DiffPart => {
    if (c.added) {
      added += words(c.value)
      return { kind: 'add', text: c.value }
    }
    if (c.removed) {
      removed += words(c.value)
      return { kind: 'del', text: c.value }
    }
    return { kind: 'same', text: c.value }
  })
  return { parts, added, removed }
}

/** Data e ora leggibili: «oggi 17:30», «ieri 9:05», «3 dic 2026, 17:30». */
export function versionWhen(time: number, now = Date.now()): string {
  const d = new Date(time)
  const hm = d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })
  const day = (x: Date): string => x.toDateString()
  if (day(d) === day(new Date(now))) return `oggi ${hm}`
  if (day(d) === day(new Date(now - DAY))) return `ieri ${hm}`
  return `${d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}, ${hm}`
}
