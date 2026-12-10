// Correzione automatica nell'editor, come in Word. Ogni correzione si annulla con Backspace subito dopo.
// Le regole stanno in @shared/autocorrect; qui si leggono le preferenze a ogni carattere.
// Sul telefono la tastiera ha già le sue correzioni (e mentre compone una parola l'editor non interviene).

import { Extension, InputRule } from '@tiptap/core'
import { COMMON_FIXES, type EditorPrefs, fixWord, parseUserFixes, shouldCapitalize, singleQuote } from '@shared/autocorrect'
import { typedQuote } from '@shared/quotes'

/** Caratteri che chiudono una parola e fanno scattare la correzione degli errori comuni. */
const WORD_END = /[\s.,;:!?»”)\]…]$/u

export interface AutocorrectOptions {
  prefs: () => EditorPrefs
  /** Correzione di un errore di battitura dal dizionario (Coem → Come), o null. */
  typo?: (word: string) => string | null
}

let fixCache: { personali: string; correzioni: boolean; map: Record<string, string> } | null = null
function fixesFor(p: EditorPrefs): Record<string, string> {
  if (!fixCache || fixCache.personali !== p.personali || fixCache.correzioni !== p.correzioni)
    fixCache = { personali: p.personali, correzioni: p.correzioni, map: { ...(p.correzioni ? COMMON_FIXES : {}), ...parseUserFixes(p.personali) } }
  return fixCache.map
}

/** Una regola che sostituisce il testo trovato (compreso il carattere appena scritto). */
function rule(find: (text: string) => { index: number; text: string; data: { out: string } } | null): InputRule {
  return new InputRule({
    find: (text) => find(text),
    handler: ({ state, range, match }) => {
      state.tr.insertText((match.data as { out: string }).out, range.from, range.to)
    }
  })
}

export const Autocorrect = Extension.create<AutocorrectOptions>({
  name: 'autocorrect',

  addOptions() {
    return { prefs: () => ({}) as EditorPrefs }
  },

  addInputRules() {
    const p = (): EditorPrefs => this.options.prefs()
    const typed = (text: string): string => text.slice(-1)
    const at = (text: string, n: number, out: string) => ({ index: text.length - n, text: text.slice(-n), data: { out } })
    const apos = (s: string): string => (p().apostrofo ? s.replace(/'/g, '’') : s)
    return [
      // perchè → perché (alla fine della parola)
      rule((text) => {
        const pr = p()
        const end = typed(text)
        if (!WORD_END.test(end)) return null
        const m = /(?:^|[^\p{L}\p{N}'’])([\p{L}][\p{L}'’]*)$/u.exec(text.slice(0, -1))
        if (!m) return null
        let fix = fixWord(m[1], fixesFor(pr))
        // errore di battitura: con la maiuscola solo a inizio frase (in mezzo è probabilmente un nome)
        if (!fix && pr.battitura && this.options.typo && (/^\p{Ll}/u.test(m[1]) || shouldCapitalize(text.slice(0, -1 - m[1].length))))
          fix = this.options.typo(m[1])
        return fix ? at(text, m[1].length + 1, apos(fix) + end) : null
      }),
      // « e » da << e >>
      rule((text) => (text.endsWith('<<') ? at(text, 2, '«') : text.endsWith('>>') ? at(text, 2, '»') : null)),
      // " → « » o “ ” (dentro un dialogo aperto, quelle del livello dopo: «Mi disse “vieni”»)
      rule((text) => {
        if (typed(text) !== '"') return null
        const q = typedQuote(text.slice(0, -1), p().virgolette)
        return q ? at(text, 1, q) : null
      }),
      // E' → È, ' → ’
      rule((text) => {
        if (typed(text) !== "'" || !p().apostrofo) return null
        if (/(?:^|[^\p{L}\p{N}])E'$/u.test(text)) return at(text, 2, 'È')
        return at(text, 1, singleQuote(text.slice(-2, -1) || undefined))
      }),
      // ... → …   -- → —
      rule((text) => {
        if (!p().punteggiatura) return null
        if (text.endsWith('...')) return at(text, 3, '…')
        if (text.endsWith('--')) return at(text, 2, '—')
        return null
      }),
      // maiuscola a inizio frase
      rule((text) => {
        const ch = typed(text)
        if (!p().maiuscole || !/\p{Ll}/u.test(ch)) return null
        const before = text.slice(0, -1)
        if (/[\p{L}\p{N}'’￼]$/u.test(before) || !shouldCapitalize(before)) return null
        const up = ch.toUpperCase()
        return up === ch ? null : at(text, 1, up)
      })
    ]
  }
})
