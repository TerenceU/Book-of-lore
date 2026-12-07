// Copia locale del mondo nel telefono (IndexedDB): apertura veloce e lettura anche senza rete.
import type { KeyValue } from './onedriveVault'

let db: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('book-of-lore', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('kv')
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return db
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const req = fn(d.transaction('kv', mode).objectStore('kv'))
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
  )
}

export const idbCache: KeyValue = {
  get: (key) => run('readonly', (s) => s.get(key)),
  set: async (key, value) => {
    await run('readwrite', (s) => s.put(value, key))
  }
}
