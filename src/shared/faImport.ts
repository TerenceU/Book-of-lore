// Conversione dei dati di Fantasia Archive in schede Markdown.
// Funzione pura: riceve i documenti già letti e restituisce i file da scrivere.

import TurndownService from 'turndown'
import { COMMON_FIELDS, FieldDef, TYPES, TypeDef } from './schema'
import { LinkResolver, safeFileName } from './links'
import { Frontmatter, serializeNote } from './note'

export interface FaField {
  id: string
  name?: string
  type?: string
}
export interface FaBlueprint {
  _id: string
  extraFields: FaField[]
}
export interface FaDoc {
  _id: string
  type?: string
  label?: string
  extraFields?: { id: string; value: unknown }[]
  _deleted?: boolean
}

export interface FaInput {
  blueprints: FaBlueprint[]
  /** Documenti per tipo FA ("characters" → [...]). */
  docs: Record<string, FaDoc[]>
}

export interface ImportResult {
  files: { path: string; text: string }[]
  warnings: string[]
  counts: Record<string, number>
}

/** Legge un file di esportazione FA (pouchdb-replication-stream): un JSON per riga. */
export function parseFaExport(text: string): FaDoc[] {
  const byId = new Map<string, FaDoc>()
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let obj: { docs?: FaDoc[] }
    try {
      obj = JSON.parse(line)
    } catch {
      continue
    }
    for (const d of obj.docs ?? []) if (d && d._id) byId.set(d._id, d)
  }
  return [...byId.values()].filter((d) => !d._deleted && !d._id.startsWith('_design'))
}

// Campi FA che non vanno copiati: struttura, aspetto, già gestiti altrove.
const SKIP = new Set(['name', 'parentDoc', 'docTemplate', 'extraClasses', 'breakDocumentSettings'])
// Il primo di questi (in ordine di blueprint) diventa il corpo senza titolo.
const MAIN_TEXT = new Set(['content', 'description', 'textNote', 'categoryDescription'])

const VALUE_IT: Record<string, string> = {
  Male: 'Maschio',
  Female: 'Femmina',
  Other: 'Altro',
  None: 'Nessuno',
  Universe: 'Universo',
  World: 'Mondo',
  Continent: 'Continente',
  Region: 'Regione',
  Kingdom: 'Regno',
  City: 'Città',
  Town: 'Città',
  Village: 'Villaggio',
  Building: 'Edificio',
  Mountain: 'Montagna',
  River: 'Fiume',
  Lake: 'Lago',
  Sea: 'Mare',
  Forest: 'Foresta'
}

const LABEL_IT: Record<string, string> = {
  description: 'Descrizione e storia',
  categoryDescription: 'Descrizione della categoria',
  content: 'Testo',
  traditions: 'Tradizioni',
  textNote: 'Note'
}

interface Entry {
  doc: FaDoc
  faType: string
  type: TypeDef
  name: string
  values: Map<string, unknown>
  parentId?: string
  children: string[]
  /** File della scheda ('' se è solo una cartella). */
  path: string
  /** Cartella che contiene i figli. */
  folder: string
  /** Categoria senza contenuto: diventa solo una cartella. */
  bare: boolean
  fm: Frontmatter
  /** Relazioni da risolvere: chiave → id di destinazione. */
  rels: Map<string, string[]>
}

function isEmpty(v: unknown): boolean {
  if (v == null || v === '' || v === false) return true
  if (Array.isArray(v)) return v.length === 0
  if (typeof v === 'object' && 'value' in (v as object)) return isEmpty((v as { value: unknown }).value)
  return false
}

/** Id collegati da un valore di relazione FA. */
function relationIds(v: unknown): string[] {
  const inner = (v as { value?: unknown })?.value
  const list = Array.isArray(inner) ? inner : inner ? [inner] : []
  return list
    .map((x) => (x as { _id?: string; id?: string })?._id ?? (x as { id?: string })?.id)
    .filter((x): x is string => typeof x === 'string')
}

function listStrings(v: unknown): string[] {
  if (!Array.isArray(v)) return typeof v === 'string' && v ? [v] : []
  return v
    .map((x) => {
      if (typeof x === 'string') return x
      const o = x as { value?: string; affix?: string }
      if (!o?.value) return ''
      return o.affix ? `${o.value} (${o.affix})` : o.value
    })
    .filter(Boolean)
}

function scalar(v: unknown): unknown {
  if (typeof v === 'string') return VALUE_IT[v] ?? v.trim()
  if (Array.isArray(v)) return v.map((x) => (typeof x === 'string' ? (VALUE_IT[x] ?? x) : x))
  return v
}

const BARE_OK = new Set([...SKIP, 'order', 'categorySwitch', 'finishedSwitch', 'minorSwitch'])

/** Una categoria che non contiene niente di suo oltre all'ordine. */
function isBareCategory(e: Entry): boolean {
  if (e.values.get('categorySwitch') !== true) return false
  for (const [id, v] of e.values) if (!BARE_OK.has(id) && !isEmpty(v)) return false
  return true
}

function addRel(e: Entry, key: string, ids: string[]): void {
  const cur = e.rels.get(key) ?? []
  for (const id of ids) if (id !== e.doc._id && !cur.includes(id)) cur.push(id)
  e.rels.set(key, cur)
}

/** Il minimo di DOM che serve qui (il codice condiviso non conosce i tipi del browser). */
interface El {
  nodeName: string
  getAttribute(name: string): string | null
}

function makeTurndown(linkFor: (id: string, text: string) => string): TurndownService {
  const td = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*',
    strongDelimiter: '**'
  })
  td.addRule('documentLink', {
    filter: (node) => node.nodeName === 'A' && (node.getAttribute('href') ?? '').startsWith('document:'),
    replacement: (content, node) => {
      const id = ((node as unknown as El).getAttribute('href') ?? '').slice('document:'.length)
      return linkFor(id, content)
    }
  })
  td.addRule('underline', { filter: ['u'], replacement: (c) => c })
  // elenchi con un solo spazio dopo il trattino, come scrive Obsidian
  td.addRule('listItem', {
    filter: 'li',
    replacement: (content, node, options) => {
      const text = content.replace(/^\n+/, '').replace(/\n+$/, '\n').replace(/\n(?=.)/g, '\n  ')
      let prefix = `${options.bulletListMarker} `
      const parent = node.parentNode as unknown as (El & { children: ArrayLike<unknown> }) | null
      if (parent?.nodeName === 'OL') {
        const start = Number(parent.getAttribute('start') ?? 1)
        prefix = `${start + Array.prototype.indexOf.call(parent.children, node)}. `
      }
      return prefix + text + (node.nextSibling && !text.endsWith('\n') ? '\n' : '')
    }
  })
  return td
}

export function convertFa(input: FaInput): ImportResult {
  const warnings: string[] = []
  const counts: Record<string, number> = {}
  const bpByType = new Map(input.blueprints.map((b) => [b._id, b]))
  const typeByFa = new Map(TYPES.map((t) => [t.fa, t]))
  const entries = new Map<string, Entry>()

  // 1. raccolta
  for (const [faType, docs] of Object.entries(input.docs)) {
    const type = typeByFa.get(faType)
    if (!type) {
      if (docs.length) warnings.push(`Tipo FA sconosciuto ignorato: ${faType} (${docs.length} documenti)`)
      continue
    }
    for (const doc of docs) {
      const values = new Map((doc.extraFields ?? []).map((f) => [f.id, f.value]))
      const rawName = values.get('name')
      const name = (typeof rawName === 'string' && rawName.trim()) || doc.label || 'Senza nome'
      const parent = values.get('parentDoc')
      const parentId = parent ? relationIds(parent)[0] : undefined
      entries.set(doc._id, {
        doc,
        faType,
        type,
        name,
        values,
        parentId,
        children: [],
        path: '',
        folder: '',
        bare: false,
        fm: {},
        rels: new Map()
      })
      counts[type.id] = (counts[type.id] ?? 0) + 1
    }
  }

  // 2. gerarchia
  for (const e of entries.values()) {
    if (!e.parentId) continue
    const p = entries.get(e.parentId)
    if (!p || p.type !== e.type) {
      warnings.push(`${e.name}: genitore non trovato, messo alla radice`)
      e.parentId = undefined
    } else p.children.push(e.doc._id)
  }
  const used = new Set<string>()
  const usedFolders = new Set<string>()
  // prima i genitori (profondità crescente): la cartella di un figlio è quella del genitore
  const depth = (e: Entry): number => {
    let d = 0
    let cur: Entry | undefined = e
    const seen = new Set<string>()
    while (cur?.parentId && !seen.has(cur.doc._id)) {
      seen.add(cur.doc._id)
      cur = entries.get(cur.parentId)
      d++
    }
    return d
  }
  const ordered = [...entries.values()].sort((a, b) => depth(a) - depth(b))
  for (const e of ordered) {
    let p = e.parentId ? entries.get(e.parentId) : undefined
    if (p && !p.folder) {
      warnings.push(`${e.name}: gerarchia circolare interrotta`)
      e.parentId = undefined
      p.children = p.children.filter((c) => c !== e.doc._id)
      p = undefined
    }
    const dir = p ? p.folder : e.type.folder
    const base = safeFileName(e.name)
    e.bare = e.children.length > 0 && isBareCategory(e)
    let n = 1
    for (;;) {
      const name = n === 1 ? base : `${base} (${n})`
      const folder = `${dir}/${name}`
      const file = e.children.length ? `${folder}/${name}.md` : `${folder}.md`
      const free =
        (!e.children.length || !usedFolders.has(folder.toLowerCase())) &&
        (e.bare || !used.has(file.toLowerCase()))
      if (free) {
        if (e.children.length) {
          usedFolders.add(folder.toLowerCase())
          e.folder = folder
        }
        if (!e.bare) {
          used.add(file.toLowerCase())
          e.path = file
        }
        break
      }
      n++
    }
    if (n > 1) warnings.push(`Nome doppio: "${e.name}" salvato come ${e.path || e.folder}`)
  }
  const resolver = new LinkResolver([...entries.values()].filter((e) => e.path).map((e) => e.path))
  const linkText = (id: string): string | undefined => {
    const t = entries.get(id)
    return t?.path ? resolver.linkTextFor(t.path) : undefined
  }

  // 3. campi e relazioni
  const fromIndex = new Map<string, { type: TypeDef; field: FieldDef }>()
  for (const t of TYPES)
    for (const f of t.fields) for (const src of f.faFrom ?? []) fromIndex.set(src, { type: t, field: f })

  for (const e of entries.values()) {
    const bp = bpByType.get(e.faType)
    const fields = [...e.type.fields, ...COMMON_FIELDS]
    const fieldByFa = new Map<string, FieldDef>()
    for (const f of fields) for (const id of f.fa ?? []) fieldByFa.set(id, f)
    const faDefs = new Map((bp?.extraFields ?? []).map((f) => [f.id, f]))

    for (const [fid, v] of e.values) {
      if (SKIP.has(fid) || isEmpty(v)) continue
      const def = faDefs.get(fid)
      const faKind = def?.type ?? ''
      if (faKind === 'wysiwyg') continue
      const mine = fieldByFa.get(fid)
      if (faKind.includes('Relationship') || mine?.kind === 'relation') {
        const ids = relationIds(v)
        if (mine?.kind === 'relation') addRel(e, mine.key, ids)
        else {
          const back = fromIndex.get(`${e.faType}.${fid}`)
          if (back) {
            for (const id of ids) {
              const t = entries.get(id)
              if (t && t.type === back.type) addRel(t, back.field.key, [e.doc._id])
              else if (t) addRel(e, fid, [id])
            }
          } else addRel(e, fid, ids)
        }
        continue
      }
      if (faKind === 'break') continue
      if (mine) {
        if (mine.kind === 'list') e.fm[mine.key] = listStrings(v)
        else if (mine.kind === 'bool') e.fm[mine.key] = v === true || v === 'true'
        else if (mine.kind === 'number') {
          const n = Number(v)
          e.fm[mine.key] = Number.isFinite(n) ? n : v
        } else if (mine.kind === 'multi') e.fm[mine.key] = scalar(listStrings(v))
        else e.fm[mine.key] = scalar(v)
      } else {
        // campo non previsto: si conserva con il suo nome FA
        e.fm[fid] = faKind === 'list' ? listStrings(v) : scalar(v)
      }
    }
  }

  // 4. scrittura
  const files: { path: string; text: string }[] = []
  for (const e of entries.values()) {
    if (!e.path) continue
    const td = makeTurndown((id, text) => {
      const lt = linkText(id)
      if (!lt) return text
      const plain = text.trim()
      const target = entries.get(id)!
      return plain && plain !== lt && plain !== target.name ? `[[${lt}|${plain}]]` : `[[${lt}]]`
    })
    const bp = bpByType.get(e.faType)
    const parts: string[] = []
    let first = true
    for (const f of bp?.extraFields ?? []) {
      if (f.type !== 'wysiwyg') continue
      const v = e.values.get(f.id)
      if (typeof v !== 'string' || !v.trim()) continue
      const md = td
        .turndown(v)
        .replace(/ /g, ' ')
        .replace(/[ \t]+$/gm, '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
      if (!md) continue
      if (first && MAIN_TEXT.has(f.id)) parts.push(md)
      else parts.push(`## ${LABEL_IT[f.id] ?? f.name ?? f.id}\n\n${md}`)
      first = false
    }

    const fm: Frontmatter = { id: e.doc._id, tipo: e.type.id }
    const fileName = e.path.split('/').pop()!.replace(/\.md$/, '')
    if (fileName !== e.name) fm.titolo = e.name
    const keys = [...e.type.fields.map((f) => f.key), ...COMMON_FIELDS.map((f) => f.key)]
    const ordered: string[] = ['aliases', ...keys.filter((k) => k !== 'aliases')]
    const extra = [...new Set([...Object.keys(e.fm), ...e.rels.keys()])].filter((k) => !ordered.includes(k))
    for (const k of [...ordered, ...extra]) {
      const ids = e.rels.get(k)
      if (ids) {
        const links = ids.map(linkText).filter((x): x is string => !!x)
        const def = e.type.fields.find((f) => f.key === k)
        if (links.length) fm[k] = def?.single ? `[[${links[0]}]]` : links.map((l) => `[[${l}]]`)
        if (ids.length > links.length) warnings.push(`${e.name}: ${ids.length - links.length} collegamenti a schede inesistenti`)
      } else if (k in e.fm) fm[k] = e.fm[k]
    }
    files.push({ path: e.path, text: serializeNote(fm, parts.join('\n\n')) })
  }
  files.sort((a, b) => a.path.localeCompare(b.path))
  return { files, warnings, counts }
}
