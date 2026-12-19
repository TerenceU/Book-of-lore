import { useEffect, useRef, useState } from 'react'
import { useEditorState } from '@tiptap/react'
import type { Editor } from '@tiptap/core'
import { EDITOR_SHORTCUTS, matches } from '../shortcuts'
import { closeFind, findStep, getFind, replaceAll, replaceCurrent, setFindQuery } from './findReplace'
import { useDialogs } from '../ui/dialogs'

/** La barra di Trova e sostituisci, sopra il testo (Ctrl+F). */
export function FindBar({ editor, apos }: { editor: Editor; apos: (t: string) => string }): React.JSX.Element | null {
  const dialogs = useDialogs()
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const f = getFind(e.state)
      return { open: f.open, query: f.query, opts: f.opts, count: f.matches.length, current: f.current, focus: f.focus }
    },
    equalityFn: (a, b) =>
      !!b &&
      a.open === b.open &&
      a.query === b.query &&
      a.opts === b.opts &&
      a.count === b.count &&
      a.current === b.current &&
      a.focus === b.focus
  })
  const [replacement, setReplacement] = useState('')
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!s.open) return
    input.current?.focus()
    input.current?.select()
  }, [s.open, s.focus])

  if (!s.open) return null

  const close = (): void => {
    closeFind(editor)
    editor.commands.focus()
  }
  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') close()
    else if (matches(e.nativeEvent, EDITOR_SHORTCUTS.find.combo)) {
      input.current?.focus()
      input.current?.select()
    } else return
    e.preventDefault()
    e.stopPropagation()
  }
  const toggle = (k: 'caseSensitive' | 'wholeWord'): void => setFindQuery(editor, s.query, { ...s.opts, [k]: !s.opts[k] })
  const doReplace = (): void => void replaceCurrent(editor, apos(replacement))
  const doReplaceAll = (): void => {
    const n = replaceAll(editor, apos(replacement))
    dialogs.toast(n ? `${n === 1 ? 'Sostituita 1 volta' : `Sostituite ${n} volte`} · Ctrl+Z per annullare` : 'Niente da sostituire')
  }

  return (
    <div className="find-bar" role="search" aria-label="Trova e sostituisci" onKeyDown={onKey}>
      <div className="find-row">
        <input
          ref={input}
          type="text"
          aria-label="Trova"
          placeholder="Trova nel testo"
          value={s.query}
          onChange={(e) => setFindQuery(editor, e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            findStep(editor, e.shiftKey ? -1 : 1)
          }}
        />
        <span className="find-count" aria-live="polite">
          {s.query ? (s.count ? `${s.current + 1} di ${s.count}` : 'Nessuna') : ''}
        </span>
        <button type="button" title="Precedente (Maiusc+Invio)" disabled={!s.count} onClick={() => findStep(editor, -1)}>
          ↑
        </button>
        <button type="button" title="Seguente (Invio)" disabled={!s.count} onClick={() => findStep(editor, 1)}>
          ↓
        </button>
        <button
          type="button"
          title="Maiuscole e minuscole devono essere uguali"
          aria-pressed={s.opts.caseSensitive}
          className={s.opts.caseSensitive ? 'on' : ''}
          onClick={() => toggle('caseSensitive')}
        >
          Aa
        </button>
        <button
          type="button"
          title="Solo parole intere («re» non trova «regno»)"
          aria-pressed={s.opts.wholeWord}
          className={s.opts.wholeWord ? 'on' : ''}
          onClick={() => toggle('wholeWord')}
        >
          <u>ab</u>
        </button>
        <button type="button" title="Chiudi (Esc)" aria-label="Chiudi" onClick={close}>
          ✕
        </button>
      </div>
      <div className="find-row">
        <input
          type="text"
          aria-label="Sostituisci con"
          placeholder="Sostituisci con"
          value={replacement}
          onChange={(e) => setReplacement(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            if (e.ctrlKey || e.metaKey) doReplaceAll()
            else doReplace()
          }}
        />
        <button type="button" title="Sostituisci questa e passa alla prossima (Invio)" disabled={!s.count} onClick={doReplace}>
          Sostituisci
        </button>
        <button type="button" title="Sostituisci tutte (Ctrl+Invio)" disabled={!s.count} onClick={doReplaceAll}>
          Tutte
        </button>
      </div>
    </div>
  )
}
