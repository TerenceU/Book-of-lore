// Trascrizione di una parola vera (ebraico, francese…) nell'alfabeto di una lingua inventata.
// Ogni lingua di partenza ha una lista di passi, eseguiti in ordine: così chiunque può cambiarli dalla scheda della lingua.

export type Passo =
  /**
   * Sostituzione: `da` diventa `a`. Con `testo` `da` è testo semplice (ch → kh), e `dove` dice se solo a inizio o fine parola;
   * senza, `da` è un'espressione regolare (sempre globale, $1 per i gruppi).
   */
  | { tipo: 'sostituisci'; da: string; a: string; testo?: boolean; dove?: 'inizio' | 'fine' }
  | { tipo: 'minuscole' }
  /** Toglie accenti e segni sopra le lettere (é → e). */
  | { tipo: 'togliAccenti' }
  /** Lettera per lettera: le lettere che non sono in tabella spariscono. */
  | { tipo: 'mappa'; tabella: Record<string, string> }
  /**
   * Mette una vocale tra due consonanti vicine (sḏm → sedjem). `gruppi` sono le lettere doppie da tenere unite,
   * `vicino` dice quale vocale usare accanto a certe lettere (es. ' → a).
   */
  | { tipo: 'vocaleTraConsonanti'; vocale: string; gruppi: string[]; vicino?: Record<string, string> }
  /** Se alla fine non resta niente, tiene la parola di partenza. */
  | { tipo: 'seVuotaOriginale' }

const VOCALI = /[aeiou]/

export const togliAccenti = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC')

const cacheRe = new Map<string, RegExp>()
function re(src: string): RegExp {
  let r = cacheRe.get(src)
  if (!r) {
    r = new RegExp(src, 'g')
    cacheRe.set(src, r)
  }
  r.lastIndex = 0
  return r
}

/** Controlla che i modelli siano validi: restituisce l'errore del primo che non va, o null. */
export function erroreNeiPassi(passi: Passo[]): string | null {
  for (const [i, p] of passi.entries()) {
    if (p.tipo !== 'sostituisci' || p.testo) continue
    try {
      new RegExp(p.da, 'g')
    } catch (e) {
      return `Passo ${i + 1}: modello non valido (${(e as Error).message})`
    }
  }
  return null
}

/** Il modello per una sostituzione di testo semplice. */
export function modelloTesto(da: string, dove?: 'inizio' | 'fine'): string {
  const e = da.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return dove === 'inizio' ? '^' + e : dove === 'fine' ? e + '$' : e
}

export function trascrivi(parola: string, passi: Passo[]): string {
  let w = parola
  for (const p of passi) w = applicaPasso(w, p, parola)
  return w
}

/** Un passo della trascrizione che ha cambiato la parola (indice = posizione nella lista dei passi). */
export interface PassoFatto {
  indice: number
  descrizione: string
  prima: string
  dopo: string
}

/** Come trascrivi, ma dice quali passi hanno cambiato la parola. */
export function trascriviSpiegato(parola: string, passi: Passo[]): { parola: string; passi: PassoFatto[] } {
  let w = parola
  const fatti: PassoFatto[] = []
  passi.forEach((p, indice) => {
    const n = applicaPasso(w, p, parola)
    if (n !== w) fatti.push({ indice, descrizione: descriviPasso(p), prima: w, dopo: n })
    w = n
  })
  return { parola: w, passi: fatti }
}

/** Il passo a parole, per il viaggio della parola. */
export function descriviPasso(p: Passo): string {
  switch (p.tipo) {
    case 'sostituisci':
      return `«${p.da}» diventa «${p.a}»${p.dove === 'inizio' ? " all'inizio" : p.dove === 'fine' ? ' alla fine' : ''}`
    case 'minuscole':
      return 'tutto in minuscolo'
    case 'togliAccenti':
      return 'via gli accenti'
    case 'mappa':
      return "lettere riscritte nell'alfabeto della lingua"
    case 'vocaleTraConsonanti':
      return `una vocale («${p.vocale}») fra due consonanti`
    case 'seVuotaOriginale':
      return 'non restava niente: torna la parola di partenza'
  }
}

function applicaPasso(w: string, p: Passo, parola: string): string {
  {
    switch (p.tipo) {
      case 'sostituisci':
        try {
          if (p.testo) {
            if (p.da) w = w.replace(re(modelloTesto(p.da, p.dove)), () => p.a)
          } else w = w.replace(re(p.da), p.a)
        } catch {
          // modello sbagliato scritto a mano: il passo si salta
        }
        break
      case 'minuscole':
        w = w.toLowerCase()
        break
      case 'togliAccenti':
        w = togliAccenti(w)
        break
      case 'mappa':
        w = [...w.normalize('NFC')].map((c) => p.tabella[c] ?? p.tabella[c.toLowerCase()] ?? '').join('')
        break
      case 'vocaleTraConsonanti': {
        const gr = [...p.gruppi].sort((a, b) => b.length - a.length)
        const lettere: string[] = []
        for (let i = 0; i < w.length;) {
          const g = gr.find((x) => x && w.startsWith(x, i)) ?? w[i]
          lettere.push(g)
          i += g.length
        }
        let out = ''
        lettere.forEach((c, i) => {
          const n = lettere[i + 1]
          out += c
          if (n && !VOCALI.test(c) && !VOCALI.test(n)) out += p.vicino?.[c] ?? p.vicino?.[n] ?? p.vocale
        })
        w = out
        break
      }
      case 'seVuotaOriginale':
        if (!w) w = parola
        break
    }
  }
  return w
}

/**
 * Le sostituzioni scritte come espressione regolare ma che sono testo semplice (ch → kh, ^ps → s, os$ → o)
 * diventano regole semplici, più facili da leggere. Il risultato della trascrizione non cambia.
 */
export function semplifica(passi: Passo[]): Passo[] {
  return passi.map((p) => {
    if (p.tipo !== 'sostituisci' || p.testo || p.a.includes('$')) return p
    const m = /^(\^?)([^.*+?^${}()|[\]\\]+)(\$?)$/.exec(p.da)
    if (!m || (m[1] && m[3])) return p
    return {
      tipo: 'sostituisci',
      da: m[2],
      a: p.a,
      testo: true,
      ...(m[1] ? { dove: 'inizio' as const } : m[3] ? { dove: 'fine' as const } : {})
    }
  })
}
