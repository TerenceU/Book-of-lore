import { parse as parseYaml, stringify as stringifyYaml } from 'yaml'

export type Frontmatter = Record<string, unknown>

export interface ParsedNote {
  frontmatter: Frontmatter
  body: string
  /** Se il frontmatter non è YAML valido: il testo grezzo viene conservato. */
  frontmatterError?: string
  rawFrontmatter?: string
}

const FM_RE = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

export function parseNote(text: string): ParsedNote {
  const src = text.replace(/^\uFEFF/, '')
  const m = FM_RE.exec(src)
  if (!m) return { frontmatter: {}, body: src }
  const body = src.slice(m[0].length).replace(/^\r?\n/, '')
  try {
    const data = parseYaml(m[1]) as unknown
    if (data == null) return { frontmatter: {}, body }
    if (typeof data !== 'object' || Array.isArray(data))
      return { frontmatter: {}, body, frontmatterError: 'Il frontmatter non è un elenco di campi', rawFrontmatter: m[1] }
    return { frontmatter: data as Frontmatter, body }
  } catch (e) {
    return { frontmatter: {}, body, frontmatterError: (e as Error).message, rawFrontmatter: m[1] }
  }
}

/** Un valore "vuoto" non viene scritto nel file. */
export function isEmptyValue(v: unknown): boolean {
  return v == null || v === '' || v === false || (Array.isArray(v) && v.length === 0)
}

export function serializeNote(frontmatter: Frontmatter, body: string, rawFrontmatter?: string): string {
  const clean: Frontmatter = {}
  for (const [k, v] of Object.entries(frontmatter)) if (!isEmptyValue(v)) clean[k] = v
  const text = body.replace(/\r\n/g, '\n').replace(/\s+$/, '')
  let fm: string
  if (rawFrontmatter != null) fm = rawFrontmatter.trimEnd()
  else if (Object.keys(clean).length === 0) return text ? text + '\n' : ''
  else fm = stringifyYaml(clean, { lineWidth: 0 }).trimEnd()
  return `---\n${fm}\n---\n${text ? '\n' + text + '\n' : ''}`
}
