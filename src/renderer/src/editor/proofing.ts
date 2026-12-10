// Controllo del testo nell'editor: parole sbagliate sottolineate in rosso, forme da correggere in blu,
// nomi del Mondo colorati secondo il tipo (Ctrl+clic apre la scheda). La parola che si sta scrivendo
// non si segna finché il cursore non la lascia.

import { Extension } from '@tiptap/core'
import { Plugin, PluginKey, type EditorState } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as PmNode } from '@tiptap/pm/model'
import { grammarHints, tokenize } from '@shared/proofing'
import { type StyleKind, type StyleOptions, styleHints } from '@shared/style'
import { TYPES } from '@shared/schema'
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
  /** Colore per id del tipo. */
  colors: () => Record<string, string>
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

const REFRESH = 'refresh'

/** Chiede all'editor di ricalcolare sottolineature e colori (preferenze o dizionario cambiati). */
export const refreshMeta = (state: EditorState) => state.tr.setMeta(proofKey, REFRESH)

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

function build(doc: PmNode, o: ProofingOptions, typing: number | null): DecorationSet {
  const spellOn = o.spell()
  const worldOn = o.world()
  const style = o.style?.() ?? null
  const tics = o.tics?.() ?? null
  if (!spellOn && !worldOn && !style && !tics?.size) return DecorationSet.empty
  const idx = worldOn ? worldIndex() : null
  const colors = o.colors()
  const decos: Decoration[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    if (node.type.spec.code) return false
    const text = blockText(node, true)
    const start = pos + 1
    const tokens = tokenize(text)
    const named: [number, number][] = []
    if (idx && idx.size) {
      for (const m of idx.find(text, tokens, isDictWord, o.worldCase?.() ?? true)) {
        const t = TYPES.find((x) => x.id === m.entry.typeId)
        named.push([m.from, m.to])
        decos.push(
          Decoration.inline(
            start + m.from,
            start + m.to,
            {
              class: 'lore-name',
              style: `--wc: ${colors[m.entry.typeId] ?? 'currentColor'}`,
              title: `${t ? `${t.icon} ${t.singular}: ` : ''}${vault.notes.get(m.entry.path)?.title ?? m.entry.name} — Ctrl+clic per aprire`
            },
            { kind: 'world', path: m.entry.path } satisfies ProofSpec
          )
        )
      }
    }
    if (spellOn) {
      const hints = grammarHints(text, tokens, {
        accents: o.accents?.() ?? false,
        sentences: o.sentences?.() ?? false,
        doubts: o.doubts?.() ?? false,
        isWord: isDictWord
      })
      for (const t of tokens) {
        if (typing !== null && start + t.from <= typing && typing <= start + t.to) continue
        if (named.some(([a, b]) => t.from >= a && t.to <= b)) continue
        // già sottolineata in blu con la correzione (perchè → perché)
        if (hints.some((h) => h.fix !== null && !h.soft && t.from >= h.from && t.to <= h.to)) continue
        if (isKnown(t.text) === false)
          decos.push(
            Decoration.inline(start + t.from, start + t.to, { class: 'sp-err' }, { kind: 'spell', word: t.text } satisfies ProofSpec)
          )
      }
      for (const h of hints) {
        if (typing !== null && start + h.from <= typing && typing <= start + h.to) continue
        decos.push(
          Decoration.inline(start + h.from, start + h.to, { class: h.soft ? 'sp-maybe' : 'sp-gram', title: h.why }, {
            kind: 'gram',
            fix: h.fix,
            why: h.why,
            soft: h.soft
          } satisfies ProofSpec)
        )
      }
    }
    if (style)
      for (const h of styleHints(text, tokens, { ...style, isWord: isDictWord, skip: named }))
        decos.push(
          Decoration.inline(start + h.from, start + h.to, h.kind === 'troppiAvverbi' ? {} : { class: 'st-' + h.kind }, {
            kind: 'style',
            style: h.kind,
            why: h.why,
            fix: h.fix
          } satisfies ProofSpec)
        )
    if (tics?.size)
      for (const m of tics.match(text, tokens)) {
        if (named.some(([a, b]) => m.from < b && m.to > a)) continue
        decos.push(
          Decoration.inline(start + m.from, start + m.to, { class: 'tc-' + m.tic.kind, title: m.tic.why }, {
            kind: 'tic',
            tic: m.tic.kind,
            id: m.tic.id,
            label: m.tic.label,
            why: m.tic.why
          } satisfies ProofSpec)
        )
      }
    return false
  })
  return DecorationSet.create(doc, decos)
}

export const Proofing = Extension.create<ProofingOptions>({
  name: 'proofing',

  addOptions() {
    return { spell: () => false, world: () => false, colors: () => ({}), onOpen: () => {} }
  },

  addProseMirrorPlugins() {
    const o = this.options
    return [
      new Plugin<ProofState>({
        key: proofKey,
        state: {
          init: (_, state) => ({ decos: build(state.doc, o, null), typing: null }),
          apply: (tr, old, _oldState, state) => {
            if (tr.docChanged) {
              const typing = state.selection.empty && tr.getMeta('uiEvent') !== 'paste' ? state.selection.head : null
              return { decos: build(state.doc, o, typing), typing }
            }
            if (tr.getMeta(proofKey) === REFRESH) return { decos: build(state.doc, o, old.typing), typing: old.typing }
            // il cursore ha lasciato la parola che si stava scrivendo: ora si controlla
            if (old.typing !== null && tr.selectionSet && state.selection.head !== old.typing)
              return { decos: build(state.doc, o, null), typing: null }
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
          const refresh = (): void => {
            if (frame) return
            frame = requestAnimationFrame(() => {
              frame = 0
              if (!view.isDestroyed) view.dispatch(refreshMeta(view.state))
            })
          }
          const offLex = onLexiconChange(refresh)
          // elenco dei tic del libro ricalcolato
          const offTics = onTicsChange(refresh)
          // schede del Mondo nuove o rinominate
          let names = vault.version
          const offVault = vault.subscribe(() => {
            if (!o.world() || names === vault.version) return
            names = vault.version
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
