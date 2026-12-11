// Un mondo che vive in una cartella di OneDrive, letto e scritto con Microsoft Graph.
// - Apertura: copia locale (per partire subito e senza rete) + aggiornamento da OneDrive.
// - Allineamento: l'API "delta" dice cosa è cambiato da allora (dal PC, dal sito, da un altro telefono).
// - Scrittura con If-Match: se il file è cambiato altrove nel frattempo, la versione del
//   telefono finisce in una copia "(conflitto telefono)" e non si perde niente.
// Niente Capacitor qui dentro: le dipendenze arrivano da fuori, così si può provare con i test.

import type { VaultEvent, VaultFile, VaultScan } from '@shared/api'

export interface DriveItem {
  id: string
  name?: string
  eTag?: string
  cTag?: string
  lastModifiedDateTime?: string
  webUrl?: string
  file?: object
  folder?: object
  deleted?: object
  parentReference?: { id?: string }
  '@microsoft.graph.downloadUrl'?: string
}

export interface KeyValue {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
}

export interface Deps {
  /** fetch verso Graph (percorso relativo a /v1.0 o URL completo), già autenticato. */
  graph: (path: string, init?: RequestInit) => Promise<Response>
  /** Scarica il testo da un URL già autorizzato (downloadUrl). */
  download: (url: string) => Promise<string>
  cache: KeyValue
}

interface Entry {
  /** Percorso relativo alla cartella del mondo ('' = la cartella stessa). */
  path: string
  folder: boolean
  eTag?: string
  cTag?: string
  mtime: number
}

interface Saved {
  rootId: string
  deltaLink: string
  entries: [string, Entry][]
  texts: [string, string][]
}

export class GraphError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message)
  }
}

const enc = (p: string): string => p.split('/').map(encodeURIComponent).join('/')
const hidden = (p: string): boolean => p.split('/').some((s) => s.startsWith('.'))
const isMd = (p: string): boolean => p.toLowerCase().endsWith('.md')
const mtimeOf = (i: DriveItem): number => (i.lastModifiedDateTime ? Date.parse(i.lastModifiedDateTime) : Date.now())
const parentOf = (p: string): string => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '')
const baseOf = (p: string): string => p.slice(p.lastIndexOf('/') + 1)

async function ok(res: Response, what: string): Promise<Response> {
  if (res.ok) return res
  let msg = ''
  try {
    msg = ((await res.json()) as { error?: { message?: string } }).error?.message ?? ''
  } catch {
    /* corpo vuoto */
  }
  throw new GraphError(res.status, `${what}: ${msg || 'errore ' + res.status}`)
}

/** Mondo aperto: indice degli elementi di OneDrive e testo delle schede. */
export class OneDriveVault {
  rootId = ''
  private deltaLink = ''
  /** id dell'elemento → dove sta */
  private byId = new Map<string, Entry>()
  /** testo delle schede, per percorso */
  private texts = new Map<string, string>()
  private listeners = new Set<(e: VaultEvent) => void>()
  private syncing: Promise<void> | null = null

  constructor(
    /** Cartella in OneDrive, es. "/Mondi/Polimorfeo" ("" = radice). */
    readonly rootPath: string,
    private deps: Deps
  ) {}

  private get cacheKey(): string {
    return `vault:${this.rootPath}`
  }

  // ---------- percorsi ----------

  private idOf(path: string): string | undefined {
    for (const [id, e] of this.byId) if (e.path === path) return id
    return undefined
  }

  /** Indirizzo Graph di un percorso dentro il mondo. */
  private at(rel: string): string {
    return rel ? `/me/drive/items/${this.rootId}:/${enc(rel)}:` : `/me/drive/items/${this.rootId}`
  }

  // ---------- apertura ----------

  async open(): Promise<VaultScan> {
    const saved = (await this.deps.cache.get(this.cacheKey)) as Saved | undefined
    if (saved?.rootId && saved.deltaLink) {
      this.rootId = saved.rootId
      this.deltaLink = saved.deltaLink
      this.byId = new Map(saved.entries)
      this.texts = new Map(saved.texts)
      try {
        await this.sync(false)
      } catch (e) {
        // senza rete si lavora sulla copia locale; gli altri errori vanno mostrati
        if (!(e instanceof TypeError)) throw e
      }
    } else {
      await this.fullLoad()
    }
    return this.scan()
  }

  scan(): VaultScan {
    const files: VaultFile[] = []
    const folders: string[] = []
    for (const e of this.byId.values()) {
      if (!e.path || hidden(e.path)) continue
      if (e.folder) folders.push(e.path)
      else if (isMd(e.path)) files.push({ path: e.path, text: this.texts.get(e.path) ?? '', mtime: e.mtime })
    }
    return { root: `onedrive:${this.rootPath}`, files, folders }
  }

  /** Prima apertura: elenca tutto cartella per cartella e scarica le schede. */
  private async fullLoad(): Promise<void> {
    const root = (await (
      await ok(await this.deps.graph(this.rootPath ? `/me/drive/root:${enc(this.rootPath)}` : '/me/drive/root'), 'Cartella non trovata su OneDrive')
    ).json()) as DriveItem
    this.rootId = root.id
    // il segno di "adesso" si prende prima di elencare, così non si perde niente di ciò che cambia nel frattempo
    const latest = (await (await ok(await this.deps.graph(`/me/drive/items/${root.id}/delta?token=latest`), 'Delta')).json()) as {
      '@odata.deltaLink': string
    }
    this.deltaLink = latest['@odata.deltaLink']
    this.byId = new Map([[root.id, { path: '', folder: true, mtime: mtimeOf(root) }]])
    this.texts = new Map()

    const downloads: { path: string; url: string }[] = []
    const queue = [root.id]
    while (queue.length) {
      const folderId = queue.shift()!
      const base = this.byId.get(folderId)!.path
      let next: string | undefined = `/me/drive/items/${folderId}/children?$top=200`
      while (next) {
        const page = (await (await ok(await this.deps.graph(next), 'Elenco dei file')).json()) as { value: DriveItem[]; '@odata.nextLink'?: string }
        for (const it of page.value) {
          const path = base ? `${base}/${it.name}` : it.name!
          this.byId.set(it.id, { path, folder: !!it.folder, eTag: it.eTag, cTag: it.cTag, mtime: mtimeOf(it) })
          if (it.folder && !hidden(path)) queue.push(it.id)
          else if (it.file && isMd(path) && !hidden(path) && it['@microsoft.graph.downloadUrl'])
            downloads.push({ path, url: it['@microsoft.graph.downloadUrl'] })
          else if (it.file && isMd(path) && !hidden(path)) downloads.push({ path, url: '' })
        }
        next = page['@odata.nextLink']
      }
    }
    await pool(downloads, 6, async (d) => {
      const text = d.url ? await this.deps.download(d.url) : await this.fetchText(this.idOf(d.path)!)
      this.texts.set(d.path, text)
    })
    await this.save()
  }

  // niente $select qui: su OneDrive personale toglie @microsoft.graph.downloadUrl dalla risposta
  private async fetchText(id: string): Promise<string> {
    const it = (await (
      await ok(await this.deps.graph(`/me/drive/items/${id}`), 'Lettura')
    ).json()) as DriveItem
    const url = it['@microsoft.graph.downloadUrl']
    if (!url) throw new GraphError(404, 'File senza contenuto scaricabile')
    return this.deps.download(url)
  }

  private async save(): Promise<void> {
    const s: Saved = { rootId: this.rootId, deltaLink: this.deltaLink, entries: [...this.byId], texts: [...this.texts] }
    await this.deps.cache.set(this.cacheKey, s)
  }

  // ---------- allineamento ----------

  onEvent(cb: (e: VaultEvent) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  private emit(e: VaultEvent): void {
    if (hidden(e.path)) return
    this.listeners.forEach((l) => l(e))
  }

  /** Chiede a OneDrive cosa è cambiato e lo applica; con notify avvisa l'interfaccia. */
  sync(notify = true): Promise<void> {
    if (!this.syncing)
      this.syncing = this.doSync(notify).finally(() => {
        this.syncing = null
      })
    return this.syncing
  }

  private async doSync(notify: boolean): Promise<void> {
    const changed: DriveItem[] = []
    let url: string | undefined = this.deltaLink
    let deltaLink = this.deltaLink
    while (url) {
      const res = await this.deps.graph(url)
      if (res.status === 410) {
        // OneDrive ha dimenticato il nostro punto: si ricarica tutto
        const before = new Map(this.texts)
        await this.fullLoad()
        if (notify) this.emitDiff(before)
        return
      }
      const page = (await (await ok(res, 'Aggiornamento da OneDrive')).json()) as {
        value: DriveItem[]
        '@odata.nextLink'?: string
        '@odata.deltaLink'?: string
      }
      changed.push(...page.value)
      url = page['@odata.nextLink']
      if (page['@odata.deltaLink']) deltaLink = page['@odata.deltaLink']
    }
    const events = await this.applyDelta(changed)
    this.deltaLink = deltaLink
    await this.save()
    if (notify) events.forEach((e) => this.emit(e))
  }

  private emitDiff(before: Map<string, string>): void {
    for (const [p, t] of this.texts) {
      const e = this.byId.get(this.idOf(p) ?? '')
      if (before.get(p) !== t) this.emit({ kind: before.has(p) ? 'change' : 'add', path: p, text: t, mtime: e?.mtime ?? Date.now() })
    }
    for (const p of before.keys()) if (!this.texts.has(p)) this.emit({ kind: 'unlink', path: p })
  }

  /** Applica i cambiamenti e restituisce gli eventi per l'interfaccia. */
  private async applyDelta(items: DriveItem[]): Promise<VaultEvent[]> {
    const events: VaultEvent[] = []
    const fetchList: string[] = []
    const removePath = (path: string, folder: boolean): void => {
      for (const [id, e] of [...this.byId]) {
        if (e.path === path || (folder && e.path.startsWith(path + '/'))) {
          this.byId.delete(id)
          if (e.folder) events.push({ kind: 'unlinkDir', path: e.path })
          else if (this.texts.delete(e.path)) events.push({ kind: 'unlink', path: e.path })
        }
      }
    }

    // prima le cancellazioni
    for (const it of items) {
      if (!it.deleted) continue
      const e = this.byId.get(it.id)
      if (e && e.path) removePath(e.path, e.folder)
    }

    // poi il resto, in ordine di genitore (un figlio può arrivare prima della sua cartella)
    let pending = items.filter((i) => !i.deleted && i.id !== this.rootId)
    while (pending.length) {
      const later: DriveItem[] = []
      for (const it of pending) {
        const parent = it.parentReference?.id ? this.byId.get(it.parentReference.id) : undefined
        if (!parent) {
          later.push(it)
          continue
        }
        const path = parent.path ? `${parent.path}/${it.name}` : it.name!
        const old = this.byId.get(it.id)
        if (old && old.path !== path) {
          // spostato o rinominato: si toglie dal vecchio posto e si rimette nel nuovo
          if (old.folder) {
            const prefix = old.path + '/'
            for (const [cid, ce] of this.byId) {
              if (!ce.path.startsWith(prefix)) continue
              const np = path + '/' + ce.path.slice(prefix.length)
              if (!ce.folder && this.texts.has(ce.path)) {
                const t = this.texts.get(ce.path)!
                this.texts.delete(ce.path)
                this.texts.set(np, t)
                events.push({ kind: 'unlink', path: ce.path }, { kind: 'add', path: np, text: t, mtime: ce.mtime })
              }
              this.byId.set(cid, { ...ce, path: np })
            }
            events.push({ kind: 'unlinkDir', path: old.path }, { kind: 'addDir', path })
          } else if (this.texts.has(old.path)) {
            const t = this.texts.get(old.path)!
            this.texts.delete(old.path)
            if (isMd(path)) this.texts.set(path, t)
            events.push({ kind: 'unlink', path: old.path })
            if (isMd(path) && old.cTag === it.cTag) events.push({ kind: 'add', path, text: t, mtime: mtimeOf(it) })
          }
        }
        const entry: Entry = { path, folder: !!it.folder, eTag: it.eTag, cTag: it.cTag, mtime: mtimeOf(it) }
        this.byId.set(it.id, entry)
        if (it.folder) {
          if (!old) events.push({ kind: 'addDir', path })
        } else if (isMd(path) && !hidden(path) && (!old || old.cTag !== it.cTag || !this.texts.has(path))) {
          fetchList.push(it.id)
        }
      }
      if (later.length === pending.length) break // genitori fuori dal mondo: si ignorano
      pending = later
    }

    await pool(fetchList, 6, async (id) => {
      const e = this.byId.get(id)
      if (!e) return
      const text = await this.fetchText(id)
      const known = this.texts.has(e.path)
      if (known && this.texts.get(e.path) === text) return
      this.texts.set(e.path, text)
      events.push({ kind: known ? 'change' : 'add', path: e.path, text, mtime: e.mtime })
    })
    return events
  }

  // ---------- scrittura ----------

  private remember(it: DriveItem, path: string, text?: string): void {
    for (const [id, e] of this.byId) if (e.path === path && id !== it.id) this.byId.delete(id)
    this.byId.set(it.id, { path, folder: !!it.folder, eTag: it.eTag, cTag: it.cTag, mtime: mtimeOf(it) })
    if (text !== undefined) this.texts.set(path, text)
  }

  private async put(rel: string, text: string, opts: { ifMatch?: string; fail?: boolean } = {}): Promise<Response> {
    const q = opts.fail ? '?@microsoft.graph.conflictBehavior=fail' : ''
    const headers: Record<string, string> = { 'Content-Type': 'text/plain; charset=utf-8' }
    if (opts.ifMatch) headers['If-Match'] = opts.ifMatch
    return this.deps.graph(`${this.at(rel)}/content${q}`, { method: 'PUT', headers, body: text })
  }

  async write(rel: string, text: string): Promise<number> {
    const id = this.idOf(rel)
    const known = id ? this.byId.get(id) : undefined
    let res = await this.put(rel, text, { ifMatch: known?.eTag })
    if (res.status === 412) {
      // l'eTag di OneDrive cambia anche senza toccare il testo (metadati, sincronizzazione del PC):
      // se il testo sul server è ancora quello che conosceva il telefono, non è un conflitto
      const now = await this.current(rel)
      if (now && (now.text === this.texts.get(rel) || now.text === text)) {
        if (now.text === text) {
          this.remember(now.it, rel, text)
          await this.save()
          return mtimeOf(now.it)
        }
        res = await this.put(rel, text, { ifMatch: now.it.eTag })
      }
    }
    if (res.status === 412) {
      // cambiato davvero altrove: la versione del telefono va in una copia, l'originale si ricarica
      const copyText = asConflictCopy(text, rel)
      const copy = await this.create(rel.replace(/\.md$/i, '') + ' (conflitto telefono).md', copyText)
      this.emit({ kind: 'add', path: copy, text: copyText, mtime: Date.now() })
      await this.sync()
      return Date.now()
    }
    const it = (await (await ok(res, 'Salvataggio su OneDrive')).json()) as DriveItem
    this.remember(it, rel, text)
    await this.save()
    return mtimeOf(it)
  }

  /** Il file com'è adesso su OneDrive (null se non c'è più). */
  private async current(rel: string): Promise<{ it: DriveItem; text: string } | null> {
    const res = await this.deps.graph(this.at(rel))
    if (res.status === 404) return null
    const it = (await (await ok(res, 'Lettura')).json()) as DriveItem
    const url = it['@microsoft.graph.downloadUrl']
    return { it, text: url ? await this.deps.download(url) : await this.fetchText(it.id) }
  }

  /** Scrive un file non di testo (es. un .docx esportato), sostituendo quello che c'è. */
  async writeBinary(rel: string, data: ArrayBuffer, type: string): Promise<void> {
    await this.ensureFolders(parentOf(rel))
    // un File: il ponte nativo di Capacitor lo manda così com'è (un Uint8Array lo trasformerebbe in testo)
    const body = new File([data], rel.split('/').pop()!, { type })
    const res = await this.deps.graph(`${this.at(rel)}/content`, { method: 'PUT', headers: { 'Content-Type': type }, body })
    const it = (await (await ok(res, 'Salvataggio su OneDrive')).json()) as DriveItem
    this.remember(it, rel)
    await this.save()
  }

  async create(rel: string, text: string): Promise<string> {
    const stem = rel.replace(/\.md$/i, '')
    const ext = rel.slice(stem.length)
    const taken = new Set([...this.byId.values()].map((e) => e.path.toLowerCase()))
    let candidate = rel
    await this.ensureFolders(parentOf(rel))
    for (let n = 2; ; n++) {
      if (!taken.has(candidate.toLowerCase())) {
        const res = await this.put(candidate, text, { fail: true })
        if (res.status !== 409) {
          const it = (await (await ok(res, 'Creazione su OneDrive')).json()) as DriveItem
          this.remember(it, candidate, text)
          await this.save()
          return candidate
        }
      }
      candidate = `${stem} ${n}${ext}`
    }
  }

  /** Crea le cartelle che mancano lungo un percorso. */
  async ensureFolders(rel: string): Promise<void> {
    if (!rel) return
    let parentId = this.rootId
    let path = ''
    for (const name of rel.split('/')) {
      path = path ? `${path}/${name}` : name
      let id = this.idOf(path)
      if (!id) {
        const res = await this.deps.graph(`/me/drive/items/${parentId}/children`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'fail' })
        })
        const it =
          res.status === 409
            ? ((await (await ok(await this.deps.graph(this.at(path)), 'Cartella')).json()) as DriveItem)
            : ((await (await ok(res, 'Nuova cartella su OneDrive')).json()) as DriveItem)
        this.remember({ ...it, folder: {} }, path)
        id = it.id
      }
      parentId = id
    }
  }

  async mkdir(rel: string): Promise<void> {
    await this.ensureFolders(rel)
    await this.save()
  }

  async move(from: string, to: string): Promise<void> {
    if (from === to) return
    const id = this.idOf(from)
    if (!id) throw new Error(`Non trovato su OneDrive: ${from}`)
    const entry = this.byId.get(id)!
    await this.ensureFolders(parentOf(to))
    const parentId = parentOf(to) ? this.idOf(parentOf(to))! : this.rootId
    const res = await this.deps.graph(`/me/drive/items/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: baseOf(to), parentReference: { id: parentId } })
    })
    const it = (await (await ok(res, 'Spostamento su OneDrive')).json()) as DriveItem
    // aggiorna i percorsi qui (e dei contenuti, se è una cartella)
    if (entry.folder) {
      const prefix = from + '/'
      for (const [cid, ce] of this.byId) {
        if (!ce.path.startsWith(prefix)) continue
        const np = to + '/' + ce.path.slice(prefix.length)
        if (this.texts.has(ce.path)) {
          this.texts.set(np, this.texts.get(ce.path)!)
          this.texts.delete(ce.path)
        }
        this.byId.set(cid, { ...ce, path: np })
      }
    } else if (this.texts.has(from)) {
      this.texts.set(to, this.texts.get(from)!)
      this.texts.delete(from)
    }
    this.byId.set(id, { ...entry, path: to, eTag: it.eTag, cTag: it.cTag })
    await this.save()
  }

  /** Nel cestino di OneDrive (si recupera dal sito per 30 giorni). */
  async trash(rel: string): Promise<void> {
    const id = this.idOf(rel)
    if (!id) return
    const entry = this.byId.get(id)!
    const res = await this.deps.graph(`/me/drive/items/${id}`, { method: 'DELETE' })
    if (res.status !== 404) await ok(res, 'Eliminazione su OneDrive')
    for (const [cid, ce] of [...this.byId])
      if (ce.path === rel || (entry.folder && ce.path.startsWith(rel + '/'))) {
        this.byId.delete(cid)
        this.texts.delete(ce.path)
      }
    await this.save()
  }

  async webUrl(rel: string): Promise<string | undefined> {
    const res = await this.deps.graph(`${this.at(rel)}?$select=webUrl`)
    return res.ok ? ((await res.json()) as DriveItem).webUrl : undefined
  }

  // ---------- file di servizio (.bookoflore/…, es. versioni delle scene) ----------

  async listAux(rel: string): Promise<string[]> {
    const out: string[] = []
    let next: string | undefined = `${this.at(rel)}/children?$top=200`
    while (next) {
      const res = await this.deps.graph(next)
      if (res.status === 404) return out
      const page = (await (await ok(res, 'Elenco delle versioni')).json()) as { value: DriveItem[]; '@odata.nextLink'?: string }
      for (const it of page.value) if (it.file && it.name) out.push(it.name)
      next = page['@odata.nextLink']
    }
    return out
  }

  async readAux(rel: string): Promise<string | null> {
    const res = await this.deps.graph(this.at(rel))
    if (res.status === 404) return null
    const it = (await (await ok(res, 'Lettura')).json()) as DriveItem
    const url = it['@microsoft.graph.downloadUrl']
    return url ? this.deps.download(url) : null
  }

  async writeAux(rel: string, text: string): Promise<void> {
    await ok(await this.put(rel, text), 'Salvataggio su OneDrive')
  }

  async deleteAux(rel: string): Promise<void> {
    const res = await this.deps.graph(this.at(rel), { method: 'DELETE' })
    if (res.status !== 404) await ok(res, 'Cancellazione su OneDrive')
  }

  // ---------- impostazioni (.bookoflore/*.json) ----------

  async readSetting(name: string): Promise<unknown> {
    const key = `setting:${this.rootPath}:${name}`
    try {
      const res = await this.deps.graph(this.at(`.bookoflore/${name}.json`))
      if (res.status === 404) return null
      const it = (await (await ok(res, 'Impostazioni')).json()) as DriveItem
      const data = JSON.parse(await this.deps.download(it['@microsoft.graph.downloadUrl']!)) as unknown
      await this.deps.cache.set(key, data)
      return data
    } catch (e) {
      if (e instanceof TypeError) return ((await this.deps.cache.get(key)) as unknown) ?? null
      throw e
    }
  }

  async writeSetting(name: string, data: unknown): Promise<void> {
    const res = await this.put(`.bookoflore/${name}.json`, JSON.stringify(data, null, 2) + '\n')
    await ok(res, 'Impostazioni su OneDrive')
    await this.deps.cache.set(`setting:${this.rootPath}:${name}`, data)
  }
}

/** Esegue i lavori al massimo n alla volta. */
/**
 * La copia di conflitto non è un'altra versione della scena: perde id, scena e passo
 * (altrimenti comparirebbe tra le revisioni) e ricorda da quale file viene.
 */
export function asConflictCopy(text: string, rel: string): string {
  const m = /^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/.exec(text)
  const from = 'conflitto: ' + JSON.stringify(rel.split('/').pop()!.replace(/\.md$/i, ''))
  if (!m) return text
  const kept = m[1].split(/\r?\n/).filter((l) => !/^(id|scena|passo):/.test(l))
  return `---\n${[...kept, from].join('\n')}\n---${m[2] || '\n'}` + text.slice(m[0].length)
}

async function pool<T>(items: T[], n: number, fn: (t: T) => Promise<void>): Promise<void> {
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await fn(items[i++])
    })
  )
}
