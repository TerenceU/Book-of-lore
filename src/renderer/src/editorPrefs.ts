// Preferenze dell'editor di testo (correzione automatica, virgolette, ortografia): su questo dispositivo, per tutti i mondi.

import { useSyncExternalStore } from 'react'
import { type EditorPrefs, cleanEditorPrefs } from '@shared/autocorrect'
import { marksCss } from '@shared/marks'

const KEY = 'bol-editor-preferenze'
/** Attesa prima di scrivere su disco: un selettore di colore trascinato cambia il valore decine di volte al secondo. */
const WRITE_DELAY = 400

let prefs: EditorPrefs = (() => {
  try {
    return cleanEditorPrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return cleanEditorPrefs(null)
  }
})()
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

let writeTimer: ReturnType<typeof setTimeout> | undefined

function writeNow(): void {
  clearTimeout(writeTimer)
  writeTimer = undefined
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* resta valido finché l'app è aperta */
  }
}
if (typeof window !== 'undefined') window.addEventListener('beforeunload', () => writeTimer !== undefined && writeNow())

export const getEditorPrefs = (): EditorPrefs => prefs

export function setEditorPrefs(p: Partial<EditorPrefs>): void {
  prefs = cleanEditorPrefs({ ...prefs, ...p })
  clearTimeout(writeTimer)
  writeTimer = setTimeout(writeNow, WRITE_DELAY)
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
