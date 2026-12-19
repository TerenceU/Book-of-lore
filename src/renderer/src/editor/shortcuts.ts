// Le scorciatoie di formattazione nell'editor (Ctrl+I corsivo, Ctrl+1 titolo…).
// Passano prima di quelle di Tiptap e guardano il tasto fisico: Ctrl+Maiusc+8 va
// anche se sulla tastiera italiana Maiusc+8 è «(».

import { Extension, type Editor } from '@tiptap/core'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { openFind } from './findReplace'
import { EDITOR_SHORTCUTS, type EditorShortcutId, matches } from '../shortcuts'

/** Cosa fa ogni scorciatoia. */
export const EDITOR_ACTIONS: Record<EditorShortcutId, (ed: Editor) => boolean> = {
  bold: (ed) => ed.chain().focus().toggleBold().run(),
  italic: (ed) => ed.chain().focus().toggleItalic().run(),
  underline: (ed) => ed.chain().focus().toggleUnderline().run(),
  strike: (ed) => ed.chain().focus().toggleStrike().run(),
  paragraph: (ed) => ed.chain().focus().setParagraph().run(),
  h1: (ed) => ed.chain().focus().toggleHeading({ level: 1 }).run(),
  h2: (ed) => ed.chain().focus().toggleHeading({ level: 2 }).run(),
  h3: (ed) => ed.chain().focus().toggleHeading({ level: 3 }).run(),
  bulletList: (ed) => ed.chain().focus().toggleBulletList().run(),
  orderedList: (ed) => ed.chain().focus().toggleOrderedList().run(),
  blockquote: (ed) => ed.chain().focus().toggleBlockquote().run(),
  rule: (ed) => ed.chain().focus().setHorizontalRule().run(),
  alignLeft: (ed) => ed.chain().focus().toggleTextAlign('left').run(),
  alignCenter: (ed) => ed.chain().focus().toggleTextAlign('center').run(),
  alignRight: (ed) => ed.chain().focus().toggleTextAlign('right').run(),
  alignJustify: (ed) => ed.chain().focus().toggleTextAlign('justify').run(),
  undo: (ed) => ed.chain().focus().undo().run(),
  redo: (ed) => ed.chain().focus().redo().run(),
  find: (ed) => openFind(ed)
}

const ids = Object.keys(EDITOR_SHORTCUTS) as EditorShortcutId[]

export const Shortcuts = Extension.create({
  name: 'bolShortcuts',
  // prima delle scorciatoie delle altre estensioni
  priority: 1000,

  addProseMirrorPlugins() {
    const editor = this.editor
    return [
      new Plugin({
        key: new PluginKey('bolShortcuts'),
        props: {
          handleKeyDown: (_view, event) => {
            if (!(event.ctrlKey || event.metaKey)) return false
            const id = ids.find((i) => matches(event, EDITOR_SHORTCUTS[i].combo))
            if (!id) return false
            EDITOR_ACTIONS[id](editor)
            // la combinazione è nostra anche quando non cambia niente (es. Annulla senza storia)
            event.preventDefault()
            return true
          }
        }
      })
    ]
  }
})
