// Preferenze dell'editor di testo (correzione automatica, virgolette, ortografia): su questo dispositivo, per tutti i mondi.

import { useSyncExternalStore } from 'react'
import { type EditorPrefs, cleanEditorPrefs } from '@shared/autocorrect'

const KEY = 'bol-editor-preferenze'
let prefs: EditorPrefs = (() => {
  try {
    return cleanEditorPrefs(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
  } catch {
    return cleanEditorPrefs(null)
  }
})()
const listeners = new Set<() => void>()

export const getEditorPrefs = (): EditorPrefs => prefs

export function setEditorPrefs(p: Partial<EditorPrefs>): void {
  prefs = cleanEditorPrefs({ ...prefs, ...p })
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs))
  } catch {
    /* resta valido finché l'app è aperta */
  }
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
