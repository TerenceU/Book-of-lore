import { beforeEach, describe, expect, it } from 'vitest'
import type { VaultEvent } from '@shared/api'
import { DriveItem, KeyValue, OneDriveVault } from './onedriveVault'

/** OneDrive finto: abbastanza Graph per le richieste che fa OneDriveVault. */
class FakeDrive {
  items = new Map<string, DriveItem & { parent?: string; text?: string; version: number }>()
  changes: string[] = []
  deleted: string[] = []
  private n = 0
  token = 0

  constructor() {
    this.items.set('root', { id: 'root', name: 'root', folder: {}, version: 1 })
  }

  add(parent: string, name: string, text?: string): string {
    const id = `i${++this.n}`
    this.items.set(id, { id, name, parent, folder: text === undefined ? {} : undefined, file: text === undefined ? undefined : {}, text, version: 1 })
    this.changes.push(id)
    return id
  }

  edit(id: string, text: string): void {
    const it = this.items.get(id)!
    it.text = text
    it.version++
    this.changes.push(id)
  }

  private selecting = false

  private item(id: string): DriveItem {
    const it = this.items.get(id)!
    return {
      id,
      name: it.name,
      eTag: `e${id}.${it.version}`,
      cTag: `c${id}.${it.version}`,
      lastModifiedDateTime: new Date(1700000000000 + it.version).toISOString(),
      folder: it.folder,
      file: it.file,
      parentReference: it.parent ? { id: it.parent } : undefined,
      // come OneDrive personale: con $select il link di download sparisce
      '@microsoft.graph.downloadUrl': it.file && !this.selecting ? `dl:${id}` : undefined
    }
  }

  private byPath(from: string, rel: string): string | undefined {
    let cur = from
    for (const seg of rel.split('/').map(decodeURIComponent)) {
      const child = [...this.items.values()].find((i) => i.parent === cur && i.name === seg)
      if (!child) return undefined
      cur = child.id
    }
    return cur
  }

  private json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  }

  graph = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? 'GET'
    const url = path.replace(/^https:\/\/graph\.microsoft\.com\/v1\.0/, '')
    this.selecting = url.includes('$select=')
    let m: RegExpExecArray | null
    if (url === '/me/drive/root:/Mondi/Prova') return this.json(this.item(this.byPath('root', 'Mondi/Prova')!))
    if ((m = /^\/me\/drive\/items\/(\w+)\/delta\?token=latest$/.exec(url))) return this.json({ value: [], '@odata.deltaLink': `delta:${this.changes.length}:${this.deleted.length}` })
    if ((m = /^delta:(\d+):(\d+)$/.exec(url))) {
      const from = Number(m[1])
      const ids = [...new Set(this.changes.slice(from))].filter((id) => this.items.has(id))
      const gone = this.deleted.slice(Number(m[2])).map((id) => ({ id, deleted: {} }))
      return this.json({ value: [...gone, ...ids.reverse().map((id) => this.item(id))], '@odata.deltaLink': `delta:${this.changes.length}:${this.deleted.length}` })
    }
    if ((m = /^\/me\/drive\/items\/(\w+)\/children\?/.exec(url)))
      return this.json({ value: [...this.items.values()].filter((i) => i.parent === m![1]).map((i) => this.item(i.id)) })
    if ((m = /^\/me\/drive\/items\/(\w+)$/.exec(url)) && method === 'GET') return this.json(this.item(m[1]))
    if ((m = /^\/me\/drive\/items\/(\w+):\/(.+):\/content(\?.*)?$/.exec(url)) && method === 'PUT') {
      const rel = m[2]
      let id = this.byPath(m[1], rel)
      const headers = init.headers as Record<string, string>
      if (id && m[3]?.includes('fail')) return this.json({ error: { message: 'esiste' } }, 409)
      if (id && headers['If-Match'] && headers['If-Match'] !== this.item(id).eTag) return this.json({ error: { message: 'cambiato' } }, 412)
      if (id) this.edit(id, String(init.body))
      else {
        const segs = rel.split('/').map(decodeURIComponent)
        let parent = m[1]
        for (const s of segs.slice(0, -1)) parent = this.byPath(parent, encodeURIComponent(s)) ?? this.add(parent, s)
        id = this.add(parent, segs[segs.length - 1], String(init.body))
      }
      return this.json(this.item(id), 201)
    }
    if ((m = /^\/me\/drive\/items\/(\w+)\/children$/.exec(url)) && method === 'POST') {
      const body = JSON.parse(String(init.body)) as { name: string }
      if (this.byPath(m[1], encodeURIComponent(body.name))) return this.json({}, 409)
      return this.json(this.item(this.add(m[1], body.name)), 201)
    }
    if ((m = /^\/me\/drive\/items\/(\w+)$/.exec(url)) && method === 'PATCH') {
      const body = JSON.parse(String(init.body)) as { name: string; parentReference: { id: string } }
      const it = this.items.get(m[1])!
      it.name = body.name
      it.parent = body.parentReference.id
      it.version++
      this.changes.push(m[1])
      return this.json(this.item(m[1]))
    }
    if ((m = /^\/me\/drive\/items\/(\w+)$/.exec(url)) && method === 'DELETE') {
      const drop = (id: string): void => {
        for (const c of [...this.items.values()].filter((i) => i.parent === id)) drop(c.id)
        this.items.delete(id)
        this.deleted.push(id)
      }
      drop(m[1])
      return new Response(null, { status: 204 })
    }
    if ((m = /^\/me\/drive\/items\/(\w+):\/(.+):$/.exec(url))) {
      const id = this.byPath(m[1], m[2])
      return id ? this.json(this.item(id)) : this.json({}, 404)
    }
    throw new Error(`richiesta non prevista: ${method} ${url}`)
  }

  download = async (url: string): Promise<string> => this.items.get(url.slice(3))!.text!
}

const memory = (): KeyValue => {
  const m = new Map<string, unknown>()
  return { get: async (k) => structuredClone(m.get(k)), set: async (k, v) => void m.set(k, structuredClone(v)) }
}

describe('mondo su OneDrive', () => {
  let drive: FakeDrive
  let cache: KeyValue
  let world: string
  let lorna: string
  beforeEach(() => {
    drive = new FakeDrive()
    cache = memory()
    const mondi = drive.add('root', 'Mondi')
    world = drive.add(mondi, 'Prova')
    const pers = drive.add(world, 'Personaggi')
    lorna = drive.add(pers, 'Lorna.md', '# Lorna')
    drive.add(world, 'Leggimi.txt', 'non è una scheda')
    const dot = drive.add(world, '.bookoflore')
    drive.add(dot, 'calendario.json', '{"ere":[]}')
  })
  const open = async (): Promise<OneDriveVault> => {
    const v = new OneDriveVault('/Mondi/Prova', { graph: drive.graph, download: drive.download, cache })
    await v.open()
    return v
  }

  it('apre: schede e cartelle, niente file nascosti o non .md', async () => {
    const v = await open()
    const s = v.scan()
    expect(s.root).toBe('onedrive:/Mondi/Prova')
    expect(s.files.map((f) => [f.path, f.text])).toEqual([['Personaggi/Lorna.md', '# Lorna']])
    expect(s.folders).toEqual(['Personaggi'])
    expect(await v.readSetting('calendario')).toEqual({ ere: [] })
    expect(await v.readSetting('mappa')).toBeNull()
  })

  it('riceve le modifiche fatte altrove (PC, sito)', async () => {
    const v = await open()
    const events: VaultEvent[] = []
    v.onEvent((e) => events.push(e))
    drive.edit(lorna, '# Lorna\nnata a Fertin')
    const luoghi = drive.add(world, 'Luoghi')
    drive.add(luoghi, 'Fertin.md', '# Fertin')
    await v.sync()
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ kind: 'change', path: 'Personaggi/Lorna.md', text: '# Lorna\nnata a Fertin' }),
        { kind: 'addDir', path: 'Luoghi' },
        expect.objectContaining({ kind: 'add', path: 'Luoghi/Fertin.md', text: '# Fertin' })
      ])
    )
  })

  it('le proprie scritture non tornano indietro come modifiche', async () => {
    const v = await open()
    const events: VaultEvent[] = []
    v.onEvent((e) => events.push(e))
    await v.write('Personaggi/Lorna.md', '# Lorna 2')
    const p = await v.create('Eventi/La piaga.md', '# La piaga')
    expect(p).toBe('Eventi/La piaga.md')
    await v.sync()
    expect(events).toEqual([])
    expect(v.scan().files.map((f) => f.path).sort()).toEqual(['Eventi/La piaga.md', 'Personaggi/Lorna.md'])
  })

  it('conflitto: la versione del telefono va in una copia', async () => {
    const v = await open()
    const events: VaultEvent[] = []
    v.onEvent((e) => events.push(e))
    drive.edit(lorna, '# Lorna dal PC')
    await v.write('Personaggi/Lorna.md', '# Lorna dal telefono')
    const files = Object.fromEntries(v.scan().files.map((f) => [f.path, f.text]))
    expect(files['Personaggi/Lorna.md']).toBe('# Lorna dal PC')
    expect(files['Personaggi/Lorna (conflitto telefono).md']).toBe('# Lorna dal telefono')
    expect(events.map((e) => `${e.kind} ${e.path}`)).toContain('change Personaggi/Lorna.md')
  })

  it('eTag cambiato ma testo uguale: niente conflitto, si salva e basta', async () => {
    const v = await open()
    drive.edit(lorna, '# Lorna') // stesso testo, eTag nuovo (come quando il PC risincronizza)
    await v.write('Personaggi/Lorna.md', '# Lorna dal telefono')
    const files = Object.fromEntries(v.scan().files.map((f) => [f.path, f.text]))
    expect(Object.keys(files)).toEqual(['Personaggi/Lorna.md'])
    expect(drive.items.get(lorna)!.text).toBe('# Lorna dal telefono')
  })

  it('conflitto vero: la copia perde id, scena e passo (non è una revisione)', async () => {
    const v = await open()
    drive.edit(lorna, '---\nid: a\nscena: s1\npasso: 2\nstato: rivista\n---\nDal PC')
    await v.write('Personaggi/Lorna.md', '---\nid: a\nscena: s1\npasso: 2\nstato: rivista\n---\nDal telefono')
    const files = Object.fromEntries(v.scan().files.map((f) => [f.path, f.text]))
    expect(files['Personaggi/Lorna (conflitto telefono).md']).toBe('---\nstato: rivista\nconflitto: "Lorna"\n---\nDal telefono')
  })

  it('sposta, rinomina cartelle, cestina', async () => {
    const v = await open()
    await v.move('Personaggi/Lorna.md', 'Personaggi/Famiglia/Lorna.md')
    await v.move('Personaggi', 'Persone')
    expect(v.scan().files.map((f) => f.path)).toEqual(['Persone/Famiglia/Lorna.md'])
    await v.trash('Persone/Famiglia')
    expect(v.scan().files).toEqual([])
    const events: VaultEvent[] = []
    v.onEvent((e) => events.push(e))
    await v.sync()
    expect(events).toEqual([])
  })

  it('riapre dalla copia locale anche senza rete', async () => {
    await open()
    const offline = async (): Promise<Response> => {
      throw new TypeError('Failed to fetch')
    }
    const v = new OneDriveVault('/Mondi/Prova', { graph: offline, download: drive.download, cache })
    const s = await v.open()
    expect(s.files.map((f) => f.path)).toEqual(['Personaggi/Lorna.md'])
  })
})
