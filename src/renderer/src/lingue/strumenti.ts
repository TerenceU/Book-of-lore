// Strumenti delle lingue inventate per l'interfaccia: motore, traduttore, vocabolario delle lingue vere.

import { useEffect, useState } from 'react'
import { creaMotore, type Motore } from '@shared/lingue/fusione'
import { generaMancanti, type Vocabolario } from '@shared/lingue/generatore'
import { fileLingua, leggiLingua, type Lingua } from '@shared/lingue/lingua'
import { Traduttore, testoDi } from '@shared/lingue/traduttore'
import { caricaLingua, getLingua, salvaLingua } from '../lingueStore'
import { risolviSorgenti } from '@shared/lingue/sorgenti'
import { vault } from '../store'
import vocabolarioUrl from './vocabolario.json?url'

// ---------- vocabolario delle lingue vere (5 MB: si carica solo quando serve) ----------

let vocabolario: Vocabolario | null = null
let caricamento: Promise<Vocabolario> | null = null

export function caricaVocabolario(): Promise<Vocabolario> {
  if (vocabolario) return Promise.resolve(vocabolario)
  caricamento ??= fetch(vocabolarioUrl)
    .then((r) => {
      if (!r.ok) throw new Error(`vocabolario: ${r.status}`)
      return r.json() as Promise<Vocabolario>
    })
    .then((v) => (vocabolario = v))
    .catch((e: unknown) => {
      caricamento = null
      throw e
    })
  return caricamento
}

/** Il vocabolario, o null finché non è caricato (si carica solo se `serve`). */
export function useVocabolario(serve: boolean): Vocabolario | null {
  const [v, setV] = useState<Vocabolario | null>(vocabolario)
  useEffect(() => {
    if (!serve || v) return
    let vivo = true
    caricaVocabolario().then(
      (x) => vivo && setV(x),
      (e) => console.error('Vocabolario non caricato', e)
    )
    return () => {
      vivo = false
    }
  }, [serve, v])
  return v
}

// ---------- motore e traduttore di una lingua (ricalcolati solo quando la lingua cambia) ----------

export interface Strumenti {
  motore: Motore | null
  traduttore: Traduttore
  /** Parole da non usare per le parole nuove: i prefissi della grammatica. */
  riservate: string[]
}

const cache = new WeakMap<Lingua, { s: Strumenti; collegate: unknown[] }>()

/** Le lingue inventate usate come lingue di partenza (ids). */
export const lingueCollegate = (l: Lingua): string[] => (l.sorgenti ?? []).flatMap((so) => (so.lingua ? [so.lingua] : []))

/** Legge le lingue inventate da cui questa prende le parole. */
export const caricaCollegate = (l: Lingua): Promise<unknown> => Promise.all(lingueCollegate(l).map((id) => caricaLingua(id)))

export function strumentiPer(l: Lingua): Strumenti {
  // si rifà anche quando cambia il dizionario di una lingua di partenza collegata
  const collegate = lingueCollegate(l).map((id) => getLingua(id))
  const c = cache.get(l)
  let s = c && c.collegate.every((x, i) => x === collegate[i]) ? c.s : undefined
  if (!s) {
    const sorgenti = l.sorgenti ? risolviSorgenti(l.sorgenti, (id) => getLingua(id)) : undefined
    const motore = l.modo === 'automatica' && l.fusione && sorgenti ? creaMotore(l.fusione, sorgenti) : null
    let traduttore: Traduttore | null = null
    s = {
      motore,
      // costruito solo quando serve: mentre si modifica il dizionario non va rifatto a ogni tasto
      get traduttore() {
        traduttore ??= new Traduttore(l.voci, l.grammatica, motore ?? undefined)
        return traduttore
      },
      riservate: l.grammatica.speciali.map((p) => p.pezzo).filter(Boolean)
    }
    cache.set(l, { s, collegate })
  }
  return s
}

// ---------- le lingue del mondo ----------

export interface LinguaDelMondo {
  id: string
  nome: string
  path: string
}

export function lingueDelMondo(): LinguaDelMondo[] {
  const out: LinguaDelMondo[] = []
  for (const n of vault.notes.values())
    if (n.type?.id === 'lingue' && typeof n.fm.id === 'string' && n.fm.id) out.push({ id: n.fm.id, nome: n.title, path: n.path })
  return out.sort((a, b) => a.nome.localeCompare(b.nome))
}

/** Il file di una lingua, letto ora se non è già in memoria (null se non ha ancora un file). */
export async function linguaPronta(id: string): Promise<Lingua | null> {
  const c = getLingua(id)
  if (c !== undefined) return c
  const t = await window.lore.readAux(fileLingua(id))
  return t == null ? null : leggiLingua(t)
}

/**
 * Traduce un testo italiano nella lingua. Se la lingua è automatica, prima crea le parole che mancano
 * (e le salva nel dizionario). Le parole che restano senza traduzione escono tra [parentesi].
 */
export async function traduciNellaLingua(
  id: string,
  testo: string,
  onErrore?: (msg: string) => void
): Promise<{ testo: string; generate: string[]; mancanti: string[] } | null> {
  let l = await linguaPronta(id)
  if (!l) return null
  await caricaCollegate(l)
  let generate: string[] = []
  const s = strumentiPer(l)
  const prima = s.traduttore.daItaliano(testo)
  if (s.motore && prima.mancanti.length) {
    const voc = await caricaVocabolario()
    const r = generaMancanti(voc, s.motore, l.voci, prima.mancanti, (f) => s.traduttore.voceDi(f) !== undefined, s.riservate)
    if (r.fatte.length) {
      l = { ...l, voci: r.voci }
      salvaLingua(id, l, onErrore)
      generate = r.fatte
    }
  }
  const t = strumentiPer(l).traduttore.daItaliano(testo)
  return { testo: testoDi(t), generate, mancanti: t.mancanti }
}
