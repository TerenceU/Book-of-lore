// Lettura delle pagine del Wikizionario italiano (it.wiktionary.org): significati, sinonimi, contrari,
// parole collegate. Qui solo la lettura del testo della pagina (wikitesto), testabile senza internet;
// le richieste le fa il renderer.

export interface WikiSense {
  /** «nome», «aggettivo», «verbo»… */
  pos: string
  defs: string[]
}

export interface WikiEntry {
  title: string
  senses: WikiSense[]
  /** È una forma flessa: le forme base («petali» → petalo, «dorata» → dorato, dorare). */
  formOf: string[]
  sinonimi: string[]
  contrari: string[]
  /** Derivati, alterati, parole correlate, iperonimi e iponimi. */
  collegate: string[]
}

const POS: Record<string, string> = {
  sost: 'nome',
  agg: 'aggettivo',
  verb: 'verbo',
  avv: 'avverbio',
  pron: 'pronome',
  prep: 'preposizione',
  conj: 'congiunzione',
  inter: 'esclamazione',
  'loc nom': 'modo di dire',
  'loc agg': 'modo di dire',
  'loc avv': 'modo di dire',
  'loc verb': 'modo di dire',
  name: 'nome proprio',
  art: 'articolo',
  'agg num': 'numero',
  suff: 'suffisso',
  pref: 'prefisso'
}

const SECTIONS: Record<string, 'sinonimi' | 'contrari' | 'collegate'> = {
  sin: 'sinonimi',
  ant: 'contrari',
  der: 'collegate',
  rel: 'collegate',
  alter: 'collegate',
  iper: 'collegate',
  ipo: 'collegate',
  'var': 'sinonimi'
}

/** Toglie il markup: [[a|b]] → b, {{Term|botanica|it}} → (botanica), corsivi, note. */
export function cleanWiki(s: string): string {
  return s
    .replace(/<ref[^>]*\/>/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\{\{Term\|([^|}]+)(?:\|[^}]*)?\}\}/gi, '($1)')
    .replace(/\{\{(Fig|Est|Lett|Raro|Arcaico|Antico|Poetico|Lett|Region|Pop|Spreg|Fam|Volg)\}\}/gi, (_, t: string) => `(${t.toLowerCase()})`)
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[(?:File|Image|Immagine|Categoria|Category):[^\]]*(?:\[\[[^\]]*\]\][^\]]*)*\]\]/gi, '')
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/\)\s*\(/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Gli elementi di una riga di elenco: «* [[ghirlanda]], [[serto]]; ''(di sovrano)'' [[diadema]]». */
function listItems(line: string): string[] {
  const body = line.replace(/^[*:#\s]+/, '').replace(/''\([^)]*\)''|\([^)]*\)/g, '')
  return body
    .split(/[,;]/)
    .map((x) =>
      cleanWiki(x)
        .replace(/\([^)]*\)/g, '')
        .replace(/^[\s.:–-]+|[\s.:–-]+$/g, '')
    )
    .filter((x) => x.length > 1 && x.length <= 40 && !/[{}[\]=]/.test(x))
}

/** Legge la sezione italiana di una pagina. null se la pagina non ha la parola in italiano. */
export function parseWikitext(title: string, text: string): WikiEntry | null {
  const start = /^==\s*\{\{-it-\}\}\s*==\s*$/m.exec(text)
  if (!start) return null
  const rest = text.slice(start.index + start[0].length)
  const end = /^==[^=].*==\s*$/m.exec(rest)
  const lines = (end ? rest.slice(0, end.index) : rest).split('\n')

  const entry: WikiEntry = { title, senses: [], formOf: [], sinonimi: [], contrari: [], collegate: [] }
  let mode: 'def' | 'form' | 'list' | 'skip' = 'skip'
  let sense: WikiSense | null = null
  let list: 'sinonimi' | 'contrari' | 'collegate' | null = null
  const push = (arr: string[], items: string[]): void => {
    for (const it of items) if (!arr.some((a) => a.toLowerCase() === it.toLowerCase()) && it.toLowerCase() !== title.toLowerCase()) arr.push(it)
  }

  for (const raw of lines) {
    const line = raw.trim()
    const head = /^\{\{-([a-z ]+?)-(?:\|[^}]*)?\}\}$/i.exec(line)
    if (head) {
      const key = head[1].toLowerCase()
      list = null
      sense = null
      if (key.endsWith(' form')) mode = 'form'
      else if (POS[key]) {
        mode = 'def'
        sense = { pos: POS[key], defs: [] }
        entry.senses.push(sense)
      } else if (SECTIONS[key]) {
        mode = 'list'
        list = SECTIONS[key]
      } else mode = 'skip'
      continue
    }
    // «femminile di [[dorato]]» sotto «aggettivo»: è comunque una forma flessa
    const formLine = /^#+\s*(?:\{\{[^}]*\}\}\s*)*(?:femminile|maschile|plurale|singolare)\b[^[]*\bdi\s+\[\[/i.test(line)
    if (mode === 'def' && sense && /^#(?![*:])/.test(line) && !formLine) {
      const d = cleanWiki(line.replace(/^#+/, ''))
      if (d.length > 1) sense.defs.push(d)
    } else if ((mode === 'form' || formLine) && /^#(?![*:])/.test(line)) {
      // «plurale di [[petalo]]»: la forma base è il collegamento
      for (const m of line.matchAll(/\[\[([^\]|#]+)(?:[^\]]*)\]\]/g)) push(entry.formOf, [m[1].trim()])
    } else if (mode === 'list' && list && /^[*:]/.test(line)) {
      push(entry[list], listItems(line))
    }
  }
  entry.senses = entry.senses.filter((s) => s.defs.length)
  return entry
}

/** Il titolo è una parola italiana scrivibile (scarta i risultati in cinese, tedesco…). */
export function looksItalian(title: string): boolean {
  return /^[a-zàèéìíòóùú'’ -]+$/i.test(title) && !/[A-Z].*[A-Z]/.test(title.slice(1))
}
