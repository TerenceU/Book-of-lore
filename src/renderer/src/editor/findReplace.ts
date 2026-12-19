// Trova e sostituisci nel testo aperto (Ctrl+F), e il punto preciso di una parola trovata con «Cerca nel mondo».

import { Extension, type Editor } from '@tiptap/core'
import { Plugin, PluginKey, TextSelection, type EditorState, type Transaction } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PmNode } from '@tiptap/pm/model'
import { findNeedles } from '@shared/search'
import { matchCase } from '@shared/thesaurus'
import { blockText } from './proofing'

export interface FindOptions {
  /** Maiuscole e minuscole contano. */
  caseSensitive: boolean
  /** Solo parole intere: «re» non trova «regno». */
  wholeWord: boolean
}

export interface Range {
  from: number
  to: number
}

export interface FindState {
  open: boolean
  query: string
  opts: FindOptions
  matches: Range[]
  /** Quale delle corrispondenze è quella scelta (-1 se nessuna). */
  current: number
  /** Cresce ogni volta che si chiede di portare il cursore nella casella (Ctrl+F di nuovo). */
  focus: number
}

export const findKey = new PluginKey<FindState>('bolFind')

const EMPTY: FindState = { open: false, query: '', opts: { caseSensitive: false, wholeWord: false }, matches: [], current: -1, focus: 0 }

const isWordChar = (c: string | undefined): boolean => !!c && /[\p{L}\p{N}]/u.test(c)

/** Il carattere come lo si confronta: l'apostrofo tipografico vale come quello dritto. */
function norm(c: string, caseSensitive: boolean): string {
  const a = c === '’' ? "'" : c
  return caseSensitive ? a : a.toLowerCase()
}

/** Dove compare `query` in `text` (posizioni nel testo). Gli accenti contano sempre: «e» non è «è». */
export function findInText(text: string, query: string, opts: FindOptions): [number, number][] {
  if (!query) return []
  let hay = ''
  const map: number[] = []
  for (let i = 0; i < text.length; i++) {
    for (const ch of norm(text[i], opts.caseSensitive)) {
      hay += ch
      map.push(i)
    }
  }
  map.push(text.length)
  const needle = [...query].map((c) => norm(c, opts.caseSensitive)).join('')
  const out: [number, number][] = []
  let from = 0
  for (;;) {
    const i = hay.indexOf(needle, from)
    if (i < 0) break
    const a = map[i]
    const b = map[i + needle.length - 1] + 1
    from = i + needle.length
    if (opts.wholeWord && (isWordChar(text[a - 1]) || isWordChar(text[b]))) continue
    out.push([a, b])
  }
  return out
}

/** Tutte le corrispondenze nel documento, paragrafo per paragrafo (i [[collegamenti]] non si toccano). */
export function findInDoc(doc: PmNode, query: string, opts: FindOptions): Range[] {
  const out: Range[] = []
  if (!query) return out
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    for (const [a, b] of findInText(blockText(node), query, opts)) out.push({ from: pos + 1 + a, to: pos + 1 + b })
    return false
  })
  return out
}

/** Il testo di un paragrafo come lo vede la ricerca nel mondo: i [[collegamenti]] diventano il loro nome. */
function searchText(node: PmNode): { text: string; at: number[]; len: number[] } {
  let text = ''
  const at: number[] = []
  const len: number[] = []
  let off = 0
  node.forEach((child) => {
    let t: string
    if (child.isText) t = child.text!
    else if (child.type.name === 'wikiLink') t = (child.attrs.alias as string | null) ?? String(child.attrs.target).split('/').pop()!
    else t = '￼'
    for (let i = 0; i < t.length; i++) {
      at.push(child.isText ? off + i : off)
      len.push(child.isText ? 1 : child.nodeSize)
    }
    text += t
    off += child.nodeSize
  })
  return { text, at, len }
}

/** La volta numero `nth` (da 0) in cui compaiono le parole cercate nel mondo; se sono meno, l'ultima. */
export function locateNeedles(doc: PmNode, needles: string[], nth: number): Range {
  let last: Range = { from: -1, to: -1 }
  let seen = 0
  let done = false
  doc.descendants((node, pos) => {
    if (done) return false
    if (!node.isTextblock) return true
    const { text, at, len } = searchText(node)
    for (const [a, b] of findNeedles(text, needles)) {
      last = { from: pos + 1 + at[a], to: pos + 1 + at[b - 1] + len[b - 1] }
      if (seen++ === nth) {
        done = true
        break
      }
    }
    return false
  })
  return last
}

/** La prima corrispondenza dopo `pos` (o prima, all'indietro), ricominciando dall'altra parte. */
function nearest(matches: Range[], pos: number, dir: 1 | -1): number {
  if (!matches.length) return -1
  if (dir === 1) {
    const i = matches.findIndex((m) => m.from >= pos)
    return i < 0 ? 0 : i
  }
  for (let i = matches.length - 1; i >= 0; i--) if (matches[i].to <= pos) return i
  return matches.length - 1
}

export const FindReplace = Extension.create({
  name: 'bolFind',

  addProseMirrorPlugins() {
    return [
      new Plugin<FindState>({
        key: findKey,
        state: {
          init: () => EMPTY,
          apply(tr, prev, _old, state): FindState {
            const meta = tr.getMeta(findKey) as Partial<FindState> | undefined
            if (!meta && !tr.docChanged) return prev
            const next = { ...prev, ...meta }
            if (!next.open || !next.query) return { ...next, matches: [], current: -1 }
            const queryChanged = meta && (meta.query !== undefined || meta.opts !== undefined || meta.open)
            if (!queryChanged && !tr.docChanged) return next
            const matches = findInDoc(state.doc, next.query, next.opts)
            let current = meta?.current ?? -1
            if (current < 0 || current >= matches.length) {
              // dopo una modifica si resta vicino a dove si era; con una ricerca nuova, dal cursore in avanti
              const anchor = prev.current >= 0 && prev.matches[prev.current] ? tr.mapping.map(prev.matches[prev.current].from) : state.selection.from
              current = nearest(matches, anchor, 1)
            }
            return { ...next, matches, current }
          }
        },
        props: {
          decorations(state) {
            const s = findKey.getState(state)
            if (!s?.open || !s.matches.length) return null
            return DecorationSet.create(
              state.doc,
              s.matches.map((m, i) => Decoration.inline(m.from, m.to, { class: i === s.current ? 'find-hit find-current' : 'find-hit' }))
            )
          }
        }
      })
    ]
  }
})

export function getFind(state: EditorState): FindState {
  return findKey.getState(state) ?? EMPTY
}

function dispatch(editor: Editor, meta: Partial<FindState>, extra?: (tr: Transaction) => void): void {
  const tr = editor.state.tr.setMeta(findKey, meta).setMeta('addToHistory', false)
  extra?.(tr)
  editor.view.dispatch(tr)
}

/** Apre la barra (Ctrl+F): con del testo selezionato su una riga, si cerca quello. */
export function openFind(editor: Editor): boolean {
  const { from, to, empty } = editor.state.selection
  const sel = empty ? '' : editor.state.doc.textBetween(from, to, '\n')
  const s = getFind(editor.state)
  const query = sel && !sel.includes('\n') && sel.length <= 200 ? sel : s.query
  dispatch(editor, { open: true, query, focus: s.focus + 1 })
  return true
}

export function closeFind(editor: Editor): void {
  dispatch(editor, { open: false })
}

export function setFindQuery(editor: Editor, query: string, opts?: FindOptions): void {
  dispatch(editor, { query, ...(opts ? { opts } : {}), current: -1 })
  showCurrent(editor)
}

/** Mostra la corrispondenza scelta: la selezione ci si sposta e la pagina scorre fin lì (il cursore resta nella barra). */
function showCurrent(editor: Editor): void {
  const s = getFind(editor.state)
  const m = s.matches[s.current]
  if (!m) return
  editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, m.from, m.to)).scrollIntoView())
}

export function findStep(editor: Editor, dir: 1 | -1): void {
  const s = getFind(editor.state)
  if (!s.matches.length) return
  const cur = s.matches[s.current]
  // se la selezione è proprio la corrispondenza scelta si passa alla prossima, altrimenti si parte dal cursore
  const sel = editor.state.selection
  const onIt = cur && sel.from === cur.from && sel.to === cur.to
  const i = onIt ? (s.current + dir + s.matches.length) % s.matches.length : nearest(s.matches, dir === 1 ? sel.from : sel.to, dir)
  dispatch(editor, { current: i })
  showCurrent(editor)
}

/** Il testo che va al posto di `found`: senza «Maiuscole» la prima lettera segue quella di prima. */
function replacementFor(found: string, replacement: string, opts: FindOptions): string {
  return !opts.caseSensitive && replacement ? matchCase(replacement, found) : replacement
}

/** Sostituisce la corrispondenza scelta e passa alla prossima; false se non ce n'è una. */
export function replaceCurrent(editor: Editor, replacement: string): boolean {
  const s = getFind(editor.state)
  const m = s.matches[s.current]
  if (!m) return false
  const found = editor.state.doc.textBetween(m.from, m.to)
  const text = replacementFor(found, replacement, s.opts)
  const tr = editor.state.tr
  if (text) tr.insertText(text, m.from, m.to)
  else tr.delete(m.from, m.to)
  // la prossima è quella che viene dopo il testo appena messo
  tr.setSelection(TextSelection.create(tr.doc, m.from + text.length))
  editor.view.dispatch(tr)
  const after = getFind(editor.state)
  const next = nearest(after.matches, m.from + text.length, 1)
  if (next >= 0) {
    dispatch(editor, { current: next })
    showCurrent(editor)
  }
  return true
}

/** Sostituisce tutte le corrispondenze in un colpo solo (un solo Annulla le rimette); quante erano. */
export function replaceAll(editor: Editor, replacement: string): number {
  const s = getFind(editor.state)
  if (!s.matches.length) return 0
  const tr = editor.state.tr
  for (let i = s.matches.length - 1; i >= 0; i--) {
    const m = s.matches[i]
    const text = replacementFor(tr.doc.textBetween(m.from, m.to), replacement, s.opts)
    if (text) tr.insertText(text, m.from, m.to)
    else tr.delete(m.from, m.to)
  }
  editor.view.dispatch(tr)
  return s.matches.length
}
