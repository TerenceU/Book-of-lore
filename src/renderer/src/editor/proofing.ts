// Controllo del testo nell'editor: parole sbagliate sottolineate in rosso, forme da correggere in blu,
// nomi del Mondo colorati secondo il tipo (Ctrl+clic apre la scheda). La parola che si sta scrivendo
// non si segna finché il cursore non la lascia.

import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, type DecorationAttrs, DecorationSet } from '@tiptap/pm/view'
import type { Node as PmNode } from '@tiptap/pm/model'
import { type WorldIndex, grammarHints, tokenize } from '@shared/proofing'
import { type StyleKind, type StyleOptions, styleHints } from '@shared/style'
import { TYPE_BY_ID } from '@shared/schema'
import type { TicKind, TicMatcher } from '@shared/tics'
import { onTicsChange } from '../ticsStore'
import { isDictWord, isKnown, onLexiconChange, worldIndex } from '../spell/lexicon'
import { vault } from '../store'

export interface ProofingOptions {
  /** Sottolinea errori (rosso) e forme da correggere (blu). */
  spell: () => boolean
  /** Accenti che dipendono dalla frase (lì, è, ha…), in blu. */
  accents?: () => boolean
  /** Forma della frase (articoli, maiuscole, spazi), in blu. */
  sentences?: () => boolean
  /** Casi dubbi, tratteggiati. */
  doubts?: () => boolean
  /** Consigli di stile (frasi difficili, avverbi…); null se spenti. */
  style?: () => StyleOptions | null
  /** Tic di scrittura del libro (null se spenti o non ancora pronti). */
  tics?: () => TicMatcher | null
  /** Colora i nomi del Mondo. */
  world: () => boolean
  /** Nomi del Mondo solo con le maiuscole giuste. */
  worldCase?: () => boolean
  /** Ctrl+clic su un nome del Mondo. */
  onOpen: (path: string, newTab: boolean) => void
}

/** Cosa c'è sotto una sottolineatura o un nome colorato. */
export type ProofSpec =
  | { kind: 'spell'; word: string }
  | { kind: 'gram'; fix: string | null; why: string; soft?: boolean }
  | { kind: 'style'; style: StyleKind; why: string; fix?: string }
  | { kind: 'world'; path: string }
  | { kind: 'tic'; tic: TicKind; id: string; label: string; why: string }

interface ProofState {
  decos: DecorationSet
  /** Posizione del cursore mentre si scrive: la parola lì non si segna ancora. */
  typing: number | null
}

export const proofKey = new PluginKey<ProofState>('proofing')

/**
 * Chiede all'editor di rifare le sottolineature (preferenze, nomi o tic cambiati: i paragrafi si ricontrollano
 * solo se le impostazioni sono davvero diverse). Con `forget` si ricontrolla tutto: serve quando cambia il
 * dizionario, perché le stesse parole ora possono essere giuste o sbagliate.
 */
export const refreshMeta = (state: EditorState, forget = false) => state.tr.setMeta(proofKey, forget ? 'forget' : 'refresh')

/** Le sottolineature e i nomi sotto una posizione del testo. */
export function proofAt(state: EditorState, pos: number): { from: number; to: number; spec: ProofSpec }[] {
  const st = proofKey.getState(state)
  if (!st) return []
  return st.decos.find(pos, pos).map((d) => ({ from: d.from, to: d.to, spec: d.spec as ProofSpec }))
}

/**
 * Il testo di un paragrafo con un carattere per ogni posizione: i collegamenti [[…]] e gli a capo
 * contano uno (￼), anche se Tiptap li leggerebbe col loro testo (e le posizioni dopo slitterebbero).
 * Con `senzaLingue` anche il testo nelle lingue inventate diventa ￼: il correttore lo salta.
 */
export function blockText(node: PmNode, senzaLingue = false): string {
  let out = ''
  node.forEach((child) => {
    const straniero = senzaLingue && child.isText && child.marks.some((m) => m.type.name === 'lingua')
    out += child.isText && !straniero ? child.text! : '￼'.repeat(child.nodeSize)
  })
  return out
}

/** Una segnalazione dentro un paragrafo, con le posizioni contate dall'inizio del paragrafo. */
interface BlockMark {
  from: number
  to: number
  attrs: DecorationAttrs
  spec: ProofSpec
  /** Non si mostra mentre il cursore ci sta dentro (la parola che si sta scrivendo). */
  live?: boolean
}

/** Le impostazioni di un calcolo: se cambiano, i paragrafi già controllati vanno ricontrollati. */
interface Context {
  spell: boolean
  accents: boolean
  sentences: boolean
  doubts: boolean
  style: StyleOptions | null
  styleKey: string
  tics: TicMatcher | null
  idx: WorldIndex | null
  worldCase: boolean
}

function contextOf(o: ProofingOptions): Context | null {
  const spell = o.spell()
  const style = o.style?.() ?? null
  const tics = o.tics?.() ?? null
  const idx = o.world() ? worldIndex() : null
  if (!spell && !idx && !style && !tics?.size) return null
  return {
    spell,
    accents: o.accents?.() ?? false,
    sentences: o.sentences?.() ?? false,
    doubts: o.doubts?.() ?? false,
    style,
    styleKey: JSON.stringify(style),
    tics: tics?.size ? tics : null,
    idx: idx?.size ? idx : null,
    worldCase: o.worldCase?.() ?? true
  }
}

const sameContext = (a: Context | null, b: Context | null): boolean =>
  !!a &&
  !!b &&
  a.spell === b.spell &&
  a.accents === b.accents &&
  a.sentences === b.sentences &&
  a.doubts === b.doubts &&
  a.styleKey === b.styleKey &&
  a.tics === b.tics &&
  a.idx === b.idx &&
  a.worldCase === b.worldCase

/** Tutte le segnalazioni di un paragrafo. */
function checkBlock(node: PmNode, c: Context): BlockMark[] {
  const text = blockText(node, true)
  const tokens = tokenize(text)
  const out: BlockMark[] = []
  const named: [number, number][] = []
  if (c.idx)
    for (const m of c.idx.find(text, tokens, isDictWord, c.worldCase)) {
      const t = TYPE_BY_ID.get(m.entry.typeId)
      named.push([m.from, m.to])
      out.push({
        from: m.from,
        to: m.to,
        // il colore viene dalla classe wc-<tipo> (editorPrefs.ts): cambiarlo non ricalcola il testo
        attrs: {
          class: `lore-name wc-${m.entry.typeId}`,
          title: `${t ? `${t.icon} ${t.singular}: ` : ''}${vault.notes.get(m.entry.path)?.title ?? m.entry.name} — Ctrl+clic per aprire`
        },
        spec: { kind: 'world', path: m.entry.path }
      })
    }
  if (c.spell) {
    const hints = grammarHints(text, tokens, { accents: c.accents, sentences: c.sentences, doubts: c.doubts, isWord: isDictWord })
    for (const t of tokens) {
      if (named.some(([a, b]) => t.from >= a && t.to <= b)) continue
      // già sottolineata in blu con la correzione (perchè → perché)
      if (hints.some((h) => h.fix !== null && !h.soft && t.from >= h.from && t.to <= h.to)) continue
      if (isKnown(t.text) === false) out.push({ from: t.from, to: t.to, attrs: { class: 'sp-err' }, spec: { kind: 'spell', word: t.text }, live: true })
    }
    for (const h of hints)
      out.push({
        from: h.from,
        to: h.to,
        attrs: { class: h.soft ? 'sp-maybe' : 'sp-gram', title: h.why },
        spec: { kind: 'gram', fix: h.fix, why: h.why, soft: h.soft },
        live: true
      })
  }
  if (c.style)
    for (const h of styleHints(text, tokens, { ...c.style, isWord: isDictWord, skip: named }))
      out.push({
        from: h.from,
        to: h.to,
        attrs: h.kind === 'troppiAvverbi' ? {} : { class: 'st-' + h.kind },
        spec: { kind: 'style', style: h.kind, why: h.why, fix: h.fix }
      })
  if (c.tics)
    for (const m of c.tics.match(text, tokens)) {
      if (named.some(([a, b]) => m.from < b && m.to > a)) continue
      out.push({
        from: m.from,
        to: m.to,
        attrs: { class: 'tc-' + m.tic.kind, title: m.tic.why },
        spec: { kind: 'tic', tic: m.tic.kind, id: m.tic.id, label: m.tic.label, why: m.tic.why }
      })
    }
  return out
}

/**
 * Controlla il testo un paragrafo alla volta. ProseMirror tiene lo stesso oggetto per i paragrafi che non
 * cambiano: a ogni tasto si ricontrolla solo quello toccato, gli altri si prendono dalla memoria.
 */
class Checker {
  private ctx: Context | null = null
  private blocks = new WeakMap<PmNode, BlockMark[]>()

  constructor(private o: ProofingOptions) {}

  /** Dimentica i paragrafi già controllati (il dizionario è cambiato). */
  reset(): void {
    this.ctx = null
  }

  /** Le impostazioni sono cambiate dall'ultimo controllo. */
  changed(): boolean {
    return !sameContext(contextOf(this.o), this.ctx)
  }

  build(doc: PmNode, typing: number | null): DecorationSet {
    const c = contextOf(this.o)
    if (!sameContext(c, this.ctx)) this.blocks = new WeakMap()
    this.ctx = c
    if (!c) return DecorationSet.empty
    const decos: Decoration[] = []
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true
      if (node.type.spec.code) return false
      let marks = this.blocks.get(node)
      if (!marks) this.blocks.set(node, (marks = checkBlock(node, c)))
      const start = pos + 1
      for (const m of marks) {
        if (m.live && typing !== null && start + m.from <= typing && typing <= start + m.to) continue
        decos.push(Decoration.inline(start + m.from, start + m.to, m.attrs, m.spec))
      }
      return false
    })
    return DecorationSet.create(doc, decos)
  }
}

export const Proofing = Extension.create<ProofingOptions>({
  name: 'proofing',

  addOptions() {
    return { spell: () => false, world: () => false, onOpen: () => {} }
  },

  addProseMirrorPlugins() {
    const o = this.options
    const checker = new Checker(o)
    return [
      new Plugin<ProofState>({
        key: proofKey,
        state: {
          init: (_, state) => ({ decos: checker.build(state.doc, null), typing: null }),
          apply: (tr, old, _oldState, state) => {
            if (tr.docChanged) {
              const typing = state.selection.empty && tr.getMeta('uiEvent') !== 'paste' ? state.selection.head : null
              return { decos: checker.build(state.doc, typing), typing }
            }
            const meta = tr.getMeta(proofKey)
            if (meta) {
              if (meta === 'forget') checker.reset()
              // per esempio è cambiato un colore: le sottolineature restano quelle
              else if (!checker.changed()) return old
              return { decos: checker.build(state.doc, old.typing), typing: old.typing }
            }
            // il cursore ha lasciato la parola che si stava scrivendo: ora si controlla
            if (old.typing !== null && tr.selectionSet && state.selection.head !== old.typing)
              return { decos: checker.build(state.doc, null), typing: null }
            return old
          }
        },
        props: {
          decorations: (state) => proofKey.getState(state)?.decos,
          handleClick: (view, pos, event) => {
            if (!(event.ctrlKey || event.metaKey)) return false
            const w = proofAt(view.state, pos).find((p) => p.spec.kind === 'world')
            if (!w || w.spec.kind !== 'world') return false
            o.onOpen(w.spec.path, event.shiftKey)
            return true
          }
        },
        view: (view) => {
          let frame = 0
          let forget = false
          const refresh = (all = false): void => {
            forget ||= all
            if (frame) return
            frame = requestAnimationFrame(() => {
              frame = 0
              if (!view.isDestroyed) view.dispatch(refreshMeta(view.state, forget))
              forget = false
            })
          }
          const offLex = onLexiconChange(() => refresh(true))
          // elenco dei tic del libro ricalcolato
          const offTics = onTicsChange(() => refresh())
          // schede del Mondo nuove o rinominate: si ricontrolla solo se cambiano i nomi, non a ogni salvataggio
          let names = worldIndex()
          const offVault = vault.subscribe(() => {
            if (worldIndex() === names) return
            names = worldIndex()
            refresh()
          })
          return {
            destroy: () => {
              offLex()
              offTics()
              offVault()
              cancelAnimationFrame(frame)
            }
          }
        }
      })
    ]
  }
})
