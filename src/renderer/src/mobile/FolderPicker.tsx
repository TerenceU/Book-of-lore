// Scelta di una cartella di OneDrive (al posto della finestra di sistema del PC).
import { useEffect, useState } from 'react'
import { Modal } from '../ui/dialogs'
import { graphFetch } from './auth'

interface Folder {
  id: string
  name: string
  childCount: number
}

let ask: ((resolve: (path: string | null) => void) => void) | null = null

/** Apre la finestra e restituisce il percorso scelto ("/Mondi/Polimorfeo"), o null. */
export function pickFolder(): Promise<string | null> {
  return new Promise((resolve) => {
    if (!ask) return resolve(null)
    ask(resolve)
  })
}

/** Da montare una volta, accanto all'app. */
export function FolderPickerHost(): React.JSX.Element | null {
  const [resolver, setResolver] = useState<((p: string | null) => void) | null>(null)
  useEffect(() => {
    ask = (r) => setResolver(() => r)
    return () => {
      ask = null
    }
  }, [])
  if (!resolver) return null
  const done = (p: string | null): void => {
    resolver(p)
    setResolver(null)
  }
  return <FolderPicker onDone={done} />
}

function FolderPicker({ onDone }: { onDone: (p: string | null) => void }): React.JSX.Element {
  const [path, setPath] = useState<string[]>([])
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState('')

  const here = path.length ? '/' + path.join('/') : ''
  const address = here ? `/me/drive/root:${path.map((p) => '/' + encodeURIComponent(p)).join('')}:` : '/me/drive/root'

  const load = async (): Promise<void> => {
    setFolders(null)
    setError('')
    try {
      const out: Folder[] = []
      let next: string | undefined = `${address}/children?$top=200&$select=id,name,folder&$orderby=name`
      while (next) {
        const res = await graphFetch(next)
        if (!res.ok) throw new Error(`OneDrive ha risposto ${res.status}`)
        const page = (await res.json()) as { value: { id: string; name: string; folder?: { childCount: number } }[]; '@odata.nextLink'?: string }
        for (const it of page.value) if (it.folder && !it.name.startsWith('.')) out.push({ id: it.id, name: it.name, childCount: it.folder.childCount })
        next = page['@odata.nextLink']
      }
      setFolders(out.sort((a, b) => a.name.localeCompare(b.name, 'it')))
    } catch (e) {
      setError((e as Error).message)
    }
  }

  useEffect(() => {
    void load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [here])

  const create = async (): Promise<void> => {
    const name = creating.trim()
    if (!name) return
    const res = await graphFetch(`${address}/children`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, folder: {}, '@microsoft.graph.conflictBehavior': 'rename' })
    })
    if (!res.ok) return setError(`Cartella non creata (${res.status})`)
    setCreating('')
    setPath([...path, ((await res.json()) as { name: string }).name])
  }

  return (
    <Modal title="Cartella del mondo su OneDrive" onClose={() => onDone(null)} wide>
      <nav className="picker-path" aria-label="Percorso">
        <button type="button" className="link-button" onClick={() => setPath([])}>
          OneDrive
        </button>
        {path.map((p, i) => (
          <span key={i}>
            {' › '}
            <button type="button" className="link-button" onClick={() => setPath(path.slice(0, i + 1))}>
              {p}
            </button>
          </span>
        ))}
      </nav>
      {error && <p className="warning">{error}</p>}
      {!folders && !error && <p className="hint">Carico le cartelle…</p>}
      {folders && (
        <ul className="picker-list">
          {folders.length === 0 && <li className="hint">Nessuna sottocartella.</li>}
          {folders.map((f) => (
            <li key={f.id}>
              <button type="button" onClick={() => setPath([...path, f.name])}>
                📁 {f.name}
                {f.childCount > 0 && <small> · {f.childCount}</small>}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="picker-new">
        <input value={creating} placeholder="Nuova cartella qui…" aria-label="Nome della nuova cartella" onChange={(e) => setCreating(e.target.value)} />
        <button type="button" disabled={!creating.trim()} onClick={create}>
          Crea
        </button>
      </div>
      <div className="modal-buttons">
        <button type="button" onClick={() => onDone(null)}>
          Annulla
        </button>
        <button type="button" className="primary" disabled={!path.length} onClick={() => onDone(here)}>
          Usa «{path[path.length - 1] ?? '…'}»
        </button>
      </div>
    </Modal>
  )
}
