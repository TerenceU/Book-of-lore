// Cosa conosce il controllo del testo: dizionario italiano, dizionario personale del mondo
// (.bookoflore/dizionario.json, segue il mondo anche sul telefono), parole ignorate per questa volta
// e nomi del Mondo (titoli e altri nomi delle schede).

import affUrl from './dict/it_IT.aff?url'
import dicUrl from './dict/it_IT.dic?url'
import wasmUrl from './vendor/hunspell.wasm?url'
import { type Speller, createSpeller } from './hunspell'
import { WorldIndex, type WorldEntry, plainApos, wordOk } from '@shared/proofing'
import { inManuscript } from '@shared/manuscript'
import { vault } from '../store'

let speller: Speller | null = null
let loading = false
const listeners = new Set<() => void>()
const changed = (): void => listeners.forEach((fn) => fn())

/** Avvisa quando il dizionario è pronto o cambiano le parole conosciute. */
export function onLexiconChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Il dizionario, se è già caricato (la prima volta parte il caricamento). */
export function getSpeller(): Speller | null {
  if (!speller && !loading) {
    loading = true
    const bytes = (u: string): Promise<Uint8Array> => fetch(u).then(async (r) => new Uint8Array(await r.arrayBuffer()))
    Promise.all([bytes(wasmUrl), bytes(affUrl), bytes(dicUrl)])
      .then(([w, a, d]) => createSpeller(w, a, d))
      .then((s) => {
        speller = s
        changed()
      })
      .catch((e) => console.error('Dizionario non caricato', e))
  }
  return speller
}

/** Per i test: un dizionario già pronto. */
export function setSpeller(s: Speller): void {
  speller = s
  changed()
}

// ---- dizionario personale (per mondo) e parole ignorate (fino alla chiusura) ----

let personal = new Set<string>()
let personalFor: string | null = null
const ignored = new Set<string>()

function ensurePersonal(): void {
  if (personalFor === vault.root) return
  personalFor = vault.root
  personal = new Set()
  if (!vault.root) return
  const root = vault.root
  window.lore
    .readSetting('dizionario')
    .then((d) => {
      const words = (d as { parole?: unknown } | null)?.parole
      if (root !== vault.root || !Array.isArray(words)) return
      personal = new Set(words.filter((w): w is string => typeof w === 'string'))
      changed()
    })
    .catch(() => {})
}

export function addToDictionary(word: string): void {
  ensurePersonal()
  personal.add(plainApos(word))
  void window.lore.writeSetting('dizionario', { parole: [...personal].sort((a, b) => a.localeCompare(b, 'it')) })
  changed()
}

export function ignoreWord(word: string): void {
  ignored.add(plainApos(word))
  changed()
}

// ---- nomi del Mondo ----

let world: { version: number; key: string; index: WorldIndex } | null = null

/**
 * I nomi del Mondo. Resta lo stesso oggetto finché nomi, percorsi e tipi non cambiano:
 * salvare il testo di una scena non lo rifà (e l'editor non deve ricontrollare tutto).
 */
export function worldIndex(): WorldIndex {
  if (world?.version === vault.version) return world.index
  const entries: WorldEntry[] = []
  for (const n of vault.notes.values()) {
    if (!n.type || n.type.id === 'capitoli' || inManuscript(n.path)) continue
    const names = [n.title, ...(Array.isArray(n.fm.aliases) ? n.fm.aliases : [])]
    for (const name of names) if (typeof name === 'string' && name.trim()) entries.push({ name: name.replace(/[[\]]/g, ''), path: n.path, typeId: n.type.id })
  }
  const key = entries.map((e) => `${e.name}\u0001${e.path}\u0001${e.typeId}`).join('\u0002')
  world = { version: vault.version, key, index: world?.key === key ? world.index : new WorldIndex(entries) }
  return world.index
}

/** La parola è italiana (solo dizionario). */
export function isDictWord(w: string): boolean {
  return !!speller?.correct(w)
}

/** La parola va bene: dizionario, dizionario personale, ignorata o nome del Mondo. Null se il dizionario non è pronto. */
export function isKnown(word: string): boolean | null {
  const sp = getSpeller()
  if (!sp) return null
  ensurePersonal()
  const w = plainApos(word)
  if (personal.has(w) || ignored.has(w) || personal.has(w.replace(/'$/, ''))) return true
  if (wordOk(w, (x) => sp.correct(x))) return true
  return worldIndex().knows(w)
}

export function suggestions(word: string, max = 6): string[] {
  const sp = getSpeller()
  return sp ? sp.suggest(plainApos(word)).slice(0, max) : []
}
