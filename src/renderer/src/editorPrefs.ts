// Preferenze dell'editor di testo (correzione automatica, virgolette, ortografia, colori): del mondo aperto,
// in .bookoflore/preferenze.json (voce «editor»). La scrittura su disco aspetta un attimo (vedi worldPrefs).

import { useSyncExternalStore } from 'react'
import { type EditorPrefs, cleanEditorPrefs } from '@shared/autocorrect'
import { marksCss } from '@shared/marks'
import { getPref, onWorldPrefsChange, setPref } from './worldPrefs'

/** Il valore del file da cui vengono le preferenze in memoria: se non cambia, non si ricalcola niente. */
let source: unknown = getPref('editor')
let prefs: EditorPrefs = cleanEditorPrefs(source ?? null)
const listeners = new Set<() => void>()

/** Colori dei nomi del Mondo per tipo (classi wc-<tipo> messe dal controllo del testo). */
const typeColorsCss = (colors: Record<string, string>): string =>
  Object.entries(colors)
    .filter(([id]) => /^[a-z0-9-]+$/.test(id))
    .map(([id, c]) => `.ProseMirror .lore-name.wc-${id}, .hover-card .wc-${id} { --wc: ${c}; }`)
    .join('\n')

/** Colori e sottolineature delle segnalazioni (Opzioni › Correzioni) e colori dei nomi del Mondo. */
function applyCss(): void {
  if (typeof document === 'undefined') return
  let el = document.getElementById('bol-marks-css')
  if (!el) {
    el = document.createElement('style')
    el.id = 'bol-marks-css'
    document.head.appendChild(el)
  }
  const css = marksCss(prefs.aspetto) + '\n' + typeColorsCss(prefs.colori)
  // riscrivere il foglio di stile ricalcola l'aspetto di tutta la pagina: solo se è cambiato davvero
  if (el.textContent !== css) el.textContent = css
}
applyCss()

// un altro mondo aperto (o le preferenze appena lette dal file): si riparte da quelle
onWorldPrefsChange(() => {
  const raw = getPref('editor')
  if (raw === source) return
  source = raw
  prefs = cleanEditorPrefs(raw ?? null)
  applyCss()
  listeners.forEach((fn) => fn())
})

export const getEditorPrefs = (): EditorPrefs => prefs

export function setEditorPrefs(p: Partial<EditorPrefs>): void {
  prefs = cleanEditorPrefs({ ...prefs, ...p })
  source = prefs
  setPref('editor', prefs)
  applyCss()
  listeners.forEach((fn) => fn())
}

/** Avvisa quando cambiano le preferenze (per chi non deve ridisegnarsi, come l'editor). */
export function onEditorPrefsChange(fn: () => void): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

export function useEditorPrefs(): EditorPrefs {
  return useSyncExternalStore(onEditorPrefsChange, () => prefs)
}
