// Lingue inventate del mondo aperto: un file per lingua in .bookoflore/lingue/<id>.json, letto quando serve.

import { useEffect, useSyncExternalStore } from 'react'
import { allineaDizionario, fileLingua, leggiLingua, scriviLingua, type Lingua } from '@shared/lingue/lingua'
import { vault } from './store'

/** undefined = non ancora letto; null = la lingua non ha ancora un file. */
type Stato = Lingua | null | undefined

const cache = new Map<string, Stato>()
const inLettura = new Set<string>()
const attese = new Map<string, number>()
const listeners = new Set<() => void>()
let mondo: string | null = null

let versione = 0
const emit = (): void => {
  versione++
  listeners.forEach((fn) => fn())
}
const chiave = (id: string): string => `${vault.root ?? ''}|${id}`

function controllaMondo(): void {
  if (vault.root === mondo) return
  mondo = vault.root
  cache.clear()
}

async function leggi(id: string): Promise<void> {
  const k = chiave(id)
  if (inLettura.has(k)) return
  inLettura.add(k)
  try {
    const testo = await window.lore.readAux(fileLingua(id))
    if (chiave(id) !== k) return // nel frattempo è cambiato mondo
    cache.set(k, testo == null ? null : (leggiLingua(testo) ?? null))
  } catch (e) {
    console.error('Lingua non letta', e)
    cache.set(k, null)
  } finally {
    inLettura.delete(k)
  }
  emit()
}

/** Legge la lingua se non è già in memoria (null: non ha un file). */
export async function caricaLingua(id: string): Promise<Lingua | null> {
  if (getLingua(id) === undefined) await leggi(id)
  return getLingua(id) ?? null
}

/** Cambia a ogni lingua letta o salvata: per chi dipende da altre lingue (lingue di partenza collegate). */
export function useLingueVersione(): number {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => versione
  )
}

export function getLingua(id: string): Stato {
  controllaMondo()
  return cache.get(chiave(id))
}

/**
 * Salva subito in memoria, sul disco poco dopo (le modifiche di fila diventano una scrittura sola).
 * `onErrore` riceve il messaggio se la scrittura non riesce.
 */
export function salvaLingua(id: string, l: Lingua, onErrore?: (msg: string) => void): void {
  controllaMondo()
  const k = chiave(id)
  // il dizionario segue sempre le regole sulla parola finale
  const prima = cache.get(k)
  l = allineaDizionario(l, prima ? prima.grammatica.ritocchi : l.grammatica.ritocchi)
  cache.set(k, l)
  emit()
  window.clearTimeout(attese.get(k))
  attese.set(
    k,
    window.setTimeout(() => {
      attese.delete(k)
      window.lore.writeAux(fileLingua(id), scriviLingua(l)).catch((e: Error) => {
        console.error('Lingua non salvata', e)
        onErrore?.(`Lingua non salvata: ${e.message}`)
      })
    }, 400)
  )
}

/** Il file della lingua con questo id (letto alla prima richiesta e poi tenuto in memoria). */
export function useLingua(id: string | undefined): Stato {
  const stato = useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => (id ? getLingua(id) : null)
  )
  useEffect(() => {
    if (id && getLingua(id) === undefined) void leggi(id)
  }, [id, stato])
  return stato
}
