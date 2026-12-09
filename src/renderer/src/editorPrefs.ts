// Preferenze dell'editor di testo (correzione automatica, virgolette, ortografia): su questo dispositivo, per tutti i mondi.

import { useSyncExternalStore } from 'react'
import { type EditorPrefs, cleanEditorPrefs } from '@shared/autocorrect'
import { marksCss } from '@shared/marks'

const KEY = 'bol-editor-preferenze'
let prefs: EditorPrefs = (() => {
  try {
    return cleanEditorPrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return cleanEditorPrefs(null)
  }
})()
const listeners = new Set<() => void>()

/** Colori e sottolineature delle segnalazioni scelti nelle Opzioni › Correzioni. */
function applyMarksCss(): void {
  if (typeof document === 'undefined') return
  let el = document.getElementById('bol-marks-css')
  if (!el) {
    el = document.createElement('style')
    el.id = 'bol-marks-css'
    document.head.appendChild(el)
  }
  el.textContent = marksCss(prefs.aspetto)
}
applyMarksCss()

export const getEditorPrefs = (): EditorPrefs => prefs

export function setEditorPrefs(p: Partial<EditorPrefs>): void {
  prefs = cleanEditorPrefs({ ...prefs, ...p })
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* resta valido finché l'app è aperta */
  }
  applyMarksCss()
  listeners.forEach((fn) => fn())
}

export function useEditorPrefs(): EditorPrefs {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => prefs
  )
}
