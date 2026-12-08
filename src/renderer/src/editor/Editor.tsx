import { useEffect, useRef } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Placeholder from '@tiptap/extension-placeholder'
import { WikiLink } from './wikiLink'
import { WikiSuggest } from './wikiSuggest'
import { vault } from '../store'

interface Props {
  /** Markdown del corpo. */
  value: string
  onChange: (md: string) => void
  onOpenLink: (target: string, newTab: boolean) => void
  placeholder?: string
}

export function Editor({ value, onChange, onOpenLink, placeholder }: Props): React.JSX.Element {
  const last = useRef(value)
  const cb = useRef({ onChange, onOpenLink })
  cb.current = { onChange, onOpenLink }

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true, HTMLAttributes: { target: '_blank', rel: 'noopener' } },
        heading: { levels: [1, 2, 3, 4] }
      }),
      Markdown.configure({ markedOptions: { gfm: true } }),
      Placeholder.configure({ placeholder: placeholder ?? 'Scrivi qui… usa [[Nome]] per collegare un\'altra scheda.' }),
      WikiLink.configure({
        onOpen: (t, n) => cb.current.onOpenLink(t, n),
        exists: (t) => !!vault.resolve(t)
      }),
      WikiSuggest
    ],
    content: value,
    contentType: 'markdown',
    // il cursore non deve finire sotto la barra degli strumenti (in alto) o la barra di scrittura (in basso)
    editorProps: {
      scrollThreshold: { top: 80, bottom: 120, left: 0, right: 0 },
      scrollMargin: { top: 80, bottom: 120, left: 0, right: 0 }
    },
    shouldRerenderOnTransaction: true,
    onUpdate: ({ editor }) => {
      // un [[collegamento]] rimasto testo semplice non va salvato con i caratteri di escape
      const md = editor.getMarkdown().replace(/\\\[\\\[([^\n]+?)\\\]\\\]/g, (_, inner: string) => `[[${inner.replace(/\\([[\]|#])/g, '$1')}]]`)
      last.current = md
      cb.current.onChange(md)
    }
  })

  // cambiamento arrivato da fuori (file modificato da un altro programma)
  useEffect(() => {
    if (!editor || value === last.current) return
    last.current = value
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
  }, [editor, value])

  return (
    <div className="editor-wrap">
      {editor && <Toolbar editor={editor} />}
      <EditorContent editor={editor} className="editor" />
    </div>
  )
}

type Ed = NonNullable<ReturnType<typeof useEditor>>

function Toolbar({ editor }: { editor: Ed }): React.JSX.Element {
  const b = (label: string, title: string, active: boolean, run: () => void): React.JSX.Element => (
    <button
      type="button"
      title={title}
      className={active ? 'on' : ''}
      onMouseDown={(e) => {
        e.preventDefault()
        run()
      }}
    >
      {label}
    </button>
  )
  const c = (): ReturnType<Ed['chain']> => editor.chain().focus()
  return (
    <div className="toolbar" role="toolbar" aria-label="Formattazione">
      {b('G', 'Grassetto (Ctrl+B)', editor.isActive('bold'), () => c().toggleBold().run())}
      {b('C', 'Corsivo (Ctrl+I)', editor.isActive('italic'), () => c().toggleItalic().run())}
      {b('S', 'Barrato', editor.isActive('strike'), () => c().toggleStrike().run())}
      <span className="sep" />
      {b('T1', 'Titolo', editor.isActive('heading', { level: 1 }), () => c().toggleHeading({ level: 1 }).run())}
      {b('T2', 'Sezione', editor.isActive('heading', { level: 2 }), () => c().toggleHeading({ level: 2 }).run())}
      {b('T3', 'Sottosezione', editor.isActive('heading', { level: 3 }), () => c().toggleHeading({ level: 3 }).run())}
      <span className="sep" />
      {b('•', 'Elenco puntato', editor.isActive('bulletList'), () => c().toggleBulletList().run())}
      {b('1.', 'Elenco numerato', editor.isActive('orderedList'), () => c().toggleOrderedList().run())}
      {b('❝', 'Citazione', editor.isActive('blockquote'), () => c().toggleBlockquote().run())}
      {b('—', 'Linea divisoria', false, () => c().setHorizontalRule().run())}
      <span className="sep" />
      {b('↶', 'Annulla (Ctrl+Z)', false, () => c().undo().run())}
      {b('↷', 'Ripeti (Ctrl+Y)', false, () => c().redo().run())}
    </div>
  )
}
