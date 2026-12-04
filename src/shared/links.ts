// Collegamenti in stile Obsidian: [[Nome]], [[Nome|testo]], [[Nome#Sezione]], [[Cartella/Nome]].

export interface WikiLink {
  target: string
  heading?: string
  alias?: string
}

export const WIKILINK_RE = /\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]/g

export function parseWikiLink(raw: string): WikiLink | undefined {
  const m = /^\[\[([^[\]|#\n]+)(#[^[\]|\n]*)?(\|[^[\]\n]*)?\]\]$/.exec(raw.trim())
  if (!m) return undefined
  return { target: m[1].trim(), heading: m[2]?.slice(1).trim() || undefined, alias: m[3]?.slice(1).trim() || undefined }
}

export function formatWikiLink(l: WikiLink): string {
  return `[[${l.target}${l.heading ? '#' + l.heading : ''}${l.alias ? '|' + l.alias : ''}]]`
}

/** Tutti i collegamenti presenti in un testo. */
export function linksInText(text: string): WikiLink[] {
  const out: WikiLink[] = []
  for (const m of text.matchAll(WIKILINK_RE)) {
    const l = parseWikiLink(m[0])
    if (l) out.push(l)
  }
  return out
}

/** Collegamenti in un valore del frontmatter (stringhe, liste, oggetti annidati). */
export function linksInValue(v: unknown): WikiLink[] {
  if (typeof v === 'string') return linksInText(v)
  if (Array.isArray(v)) return v.flatMap(linksInValue)
  if (v && typeof v === 'object') return Object.values(v).flatMap(linksInValue)
  return []
}

/** Sostituisce i collegamenti in un testo; la funzione restituisce il nuovo link o undefined per lasciarlo. */
export function replaceLinks(text: string, fn: (l: WikiLink) => WikiLink | undefined): string {
  return text.replace(WIKILINK_RE, (raw) => {
    const l = parseWikiLink(raw)
    const n = l && fn(l)
    return n ? formatWikiLink(n) : raw
  })
}

export function replaceLinksInValue(v: unknown, fn: (l: WikiLink) => WikiLink | undefined): unknown {
  if (typeof v === 'string') return replaceLinks(v, fn)
  if (Array.isArray(v)) return v.map((x) => replaceLinksInValue(x, fn))
  if (v && typeof v === 'object')
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, replaceLinksInValue(x, fn)]))
  return v
}

// ---- Percorsi e nomi ----

export function baseName(path: string): string {
  const name = path.split('/').pop() ?? path
  return name.replace(/\.md$/i, '')
}

export function stripMd(path: string): string {
  return path.replace(/\.md$/i, '')
}

export function dirName(path: string): string {
  const i = path.lastIndexOf('/')
  return i < 0 ? '' : path.slice(0, i)
}

/** Nome di file valido su Windows (e quindi ovunque). */
export function safeFileName(name: string): string {
  const s = name
    .replace(/[\\/]/g, '-')
    .replace(/:/g, '꞉')
    .replace(/[*?"<>|]/g, '')
    .replace(/[[\]#^]/g, '')
    .replace(/[\x00-\x1f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/, '')
  return s || 'Senza nome'
}

export function normalizeKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
}

/**
 * Risolve un collegamento come fa Obsidian: prima il percorso esatto,
 * poi il nome del file; a parità vince il percorso più corto.
 */
export class LinkResolver {
  private byPath = new Map<string, string>()
  private byName = new Map<string, string[]>()

  constructor(paths: Iterable<string>) {
    for (const p of paths) this.add(p)
  }

  add(path: string): void {
    this.byPath.set(stripMd(path).toLowerCase(), path)
    const k = baseName(path).toLowerCase()
    const list = this.byName.get(k) ?? []
    list.push(path)
    list.sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length)
    this.byName.set(k, list)
  }

  resolve(target: string): string | undefined {
    const t = stripMd(target.trim()).replace(/\\/g, '/').toLowerCase()
    const exact = this.byPath.get(t)
    if (exact) return exact
    if (t.includes('/')) {
      // percorso parziale: "Cartella/Nome"
      const name = t.split('/').pop()!
      return this.byName.get(name)?.find((p) => stripMd(p).toLowerCase().endsWith('/' + t))
    }
    return this.byName.get(t)?.[0]
  }

  /** Il testo più corto con cui un collegamento raggiunge senza ambiguità il percorso dato. */
  linkTextFor(path: string): string {
    const name = baseName(path)
    const same = this.byName.get(name.toLowerCase()) ?? []
    if (same.length <= 1 || same[0] === path) return name
    const parts = stripMd(path).split('/')
    for (let i = parts.length - 2; i >= 0; i--) {
      const cand = parts.slice(i).join('/')
      if (this.resolve(cand) === path) return cand
    }
    return stripMd(path)
  }
}

/**
 * Testo scritto dopo [[ mentre si cerca una scheda: "Nome|testo mostrato" (come Obsidian).
 * Gli spazi attorno a | e le ]] finali non contano.
 */
export function splitLinkQuery(q: string): { name: string; alias?: string } {
  const clean = q.replace(/\]+$/, '')
  const i = clean.indexOf('|')
  if (i < 0) return { name: clean.trim() }
  const alias = clean.slice(i + 1).trim()
  return { name: clean.slice(0, i).trim(), alias: alias || undefined }
}
