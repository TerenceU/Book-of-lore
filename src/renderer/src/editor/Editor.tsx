import { memo, useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import Placeholder from '@tiptap/extension-placeholder'
import { WikiLink } from './wikiLink'
import { WikiSuggest } from './wikiSuggest'
import { LinguaMark } from './linguaMark'
import { vociLingue } from './linguaAzioni'
import { Autocorrect } from './autocorrect'
import { Shortcuts, EDITOR_ACTIONS } from './shortcuts'
import { AlignedHeading, AlignedParagraph, TextAlign } from './textAlign'
import { BUTTON_SHORTCUTS, EDITOR_SHORTCUTS, type EditorShortcutId, buttonAttrs, keyAttrs, titleWith } from '../shortcuts'
import { Proofing, blockText, proofAt, refreshMeta } from './proofing'
import { DictionaryPanel, type DictionaryTarget } from '../ui/DictionaryPanel'
import { matchCase } from '@shared/thesaurus'
import { CheckMenu } from './CheckMenu'
import { fixLabel, linkName } from './wordActions'
import { HoverCard } from './HoverCard'
import { HOVER_DEVICE } from '../ui/PreviewCard'
import { addToDictionary, ignoreWord, isKnown, suggestions } from '../spell/lexicon'
import { autoFixFor } from '@shared/proofing'
import { parseUserFixes } from '@shared/autocorrect'
import { PersonalFixPicker } from '../ui/PersonalFixes'
import { typeFolder, vault } from '../store'
import { buildTree, findFolder, folderMenu } from '../tree'
import { getEditorPrefs, onEditorPrefsChange, setEditorPrefs } from '../editorPrefs'
import { disableCheckFor } from './disableCheck'
import { forgetEditor, rememberEditor } from './activeEditor'
import { type MenuItem, useDialogs } from '../ui/dialogs'
import { TYPES, type TypeDef } from '@shared/schema'
import { dirName } from '@shared/links'
import { ticMatcherFor } from '../ticsStore'
import { onReveal, takeReveal } from './reveal'
import { FindReplace } from './findReplace'
import { FindBar } from './FindBar'
import { draggedNote, droppedItem, isTreeDrag } from '../ui/drag'
import { insertItems } from '../ui/insertMenu'
import { TextSelection } from '@tiptap/pm/state'

interface Props {
  /** Markdown del corpo. */
  value: string
  onChange: (md: string) => void
  onOpenLink: (target: string, newTab: boolean) => void
  placeholder?: string
  /** Colora i nomi del Mondo (nel manoscritto). */
  worldNames?: boolean
  /** Il file della scena: per i tic del suo libro e per mostrare un tic scelto nel rapporto. */
  path?: string
  /** Una scheda ha cambiato percorso (es. diventata nota cartella per fare da contenitore): per le linguette aperte. */
  onRenamed?: (oldPath: string, newPath: string) => void
  /** La scheda del Mondo aperta qui: non si può scegliere come contenitore mentre la si scrive. */
  notePath?: string
}

export function Editor({
  value,
  onChange,
  onOpenLink,
  placeholder,
  worldNames = false,
  path,
  onRenamed,
  notePath
}: Props): React.JSX.Element {
  const dialogs = useDialogs()
  const last = useRef(value)
  /** Pannello Dizionario aperto: cosa si cerca e dove sta il testo da sostituire. */
  /** Finestra delle correzioni personali aperta su questa parola. */
  const [fixFor, setFixFor] = useState<{ from: number; to: number; word: string; suggestions: string[] } | null>(null)
  const [dict, setDict] = useState<{ from: number; to: number; target: DictionaryTarget } | null>(null)
  const cb = useRef({ onChange, onOpenLink, path, dialogs })
  cb.current = { onChange, onOpenLink, path, dialogs }
  const self = useRef<ReturnType<typeof useEditor>>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true, HTMLAttributes: { target: '_blank', rel: 'noopener' } },
        // paragrafi e titoli arrivano sotto, con l'allineamento nel Markdown
        paragraph: false,
        heading: false
      }),
      AlignedParagraph,
      AlignedHeading.configure({ levels: [1, 2, 3, 4] }),
      TextAlign,
      Markdown.configure({ markedOptions: { gfm: true } }),
      Placeholder.configure({ placeholder: placeholder ?? "Scrivi qui… usa [[Nome]] per collegare un'altra scheda." }),
      WikiLink.configure({
        onOpen: (t, n) => cb.current.onOpenLink(t, n),
        exists: (t) => !!vault.resolve(t)
      }),
      WikiSuggest,
      LinguaMark,
      Shortcuts,
      FindReplace,
      Autocorrect.configure({
        prefs: getEditorPrefs,
        typo: (w) => (isKnown(w) === false ? autoFixFor(w, suggestions(w, 1)[0]) : null)
      }),
      Proofing.configure({
        spell: () => getEditorPrefs().ortografia,
        accents: () => getEditorPrefs().accenti,
        sentences: () => getEditorPrefs().frasi,
        doubts: () => getEditorPrefs().dubbi,
        style: () => {
          const p = getEditorPrefs()
          return p.stile
            ? {
                frasi: p.stileFrasi,
                avverbi: p.stileAvverbi,
                semplici: p.stileSemplici,
                passivo: p.stilePassivo,
                ripetizioni: p.stileRipetizioni,
                ripetizioniAmbito: p.ripetizioniAmbito
              }
            : null
        },
        tics: () => (cb.current.path && getEditorPrefs().tic ? ticMatcherFor(cb.current.path) : null),
        world: () => worldNames && getEditorPrefs().mondo,
        worldCase: () => getEditorPrefs().nomiEsatti,
        onOpen: (path, newTab) => cb.current.onOpenLink(vault.linkTextFor(path), newTab)
      })
    ],
    content: value,
    contentType: 'markdown',
    // il cursore non deve finire sotto la barra degli strumenti (in alto) o la barra di scrittura (in basso)
    editorProps: {
      // il controllo lo fa il nostro dizionario (uguale su PC e telefono), non quello del sistema
      attributes: { spellcheck: 'false', lang: 'it' },
      scrollThreshold: { top: 80, bottom: 120, left: 0, right: 0 },
      scrollMargin: { top: 80, bottom: 120, left: 0, right: 0 },
      // una voce trascinata dall'elenco (Mondo o Manoscritto): il cursore va dove la si lascia e si sceglie cosa inserire
      handleDrop: (view, event) => {
        if (!isTreeDrag(event.dataTransfer)) return false
        const item = droppedItem(event.dataTransfer!)
        const note = item && draggedNote(item)
        event.preventDefault()
        if (!note) return true
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
        if (at) view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(at.pos))))
        view.focus()
        if (self.current) rememberEditor(self.current)
        const { dialogs: d } = cb.current
        d.menu(event.clientX, event.clientY, insertItems(note, d.toast))
        return true
      }
    },
    // a ogni tasto non si ridisegna tutto: la barra segue lo stato del testo con useEditorState
    shouldRerenderOnTransaction: false,
    onUpdate: ({ editor }) => {
      // un [[collegamento]] rimasto testo semplice non va salvato con i caratteri di escape
      const md = editor
        .getMarkdown()
        .replace(/\\\[\\\[([^\n]+?)\\\]\\\]/g, (_, inner: string) => `[[${inner.replace(/\\([[\]|#])/g, '$1')}]]`)
      last.current = md
      cb.current.onChange(md)
    }
  })

  self.current = editor

  // l'ultimo testo usato riceve quello che si inserisce da fuori (tasto destro sull'elenco del Mondo)
  useEffect(() => {
    if (!editor) return
    rememberEditor(editor, true)
    const onFocus = (): void => rememberEditor(editor)
    editor.on('focus', onFocus)
    return () => {
      editor.off('focus', onFocus)
      forgetEditor(editor)
    }
  }, [editor])

  // cambiamento arrivato da fuori (file modificato da un altro programma)
  useEffect(() => {
    if (!editor || value === last.current) return
    last.current = value
    editor.commands.setContent(value, { contentType: 'markdown', emitUpdate: false })
  }, [editor, value])

  // un punto da mostrare (un tic scelto nel rapporto, una parola trovata con «Cerca nel mondo»): si seleziona nel testo
  const revealPath = path ?? notePath
  useEffect(() => {
    if (!editor || !revealPath) return
    const show = (): void => {
      const locate = takeReveal(revealPath)
      if (!locate || editor.isDestroyed) return
      const { from, to } = locate(editor.state.doc)
      if (from < 0) return
      editor.chain().focus().setTextSelection({ from, to }).scrollIntoView().run()
    }
    // l'editor appena aperto: si aspetta che il testo sia al suo posto
    const t = window.setTimeout(show, 60)
    const off = onReveal(show)
    return () => {
      window.clearTimeout(t)
      off()
    }
  }, [editor, revealPath])

  // opzioni cambiate (controlli accesi o spenti, nomi del Mondo): si ricontrolla, senza ridisegnare l'editor
  useEffect(() => {
    if (!editor) return
    return onEditorPrefsChange(() => {
      if (!editor.isDestroyed) editor.view.dispatch(refreshMeta(editor.state))
    })
  }, [editor])

  const onMenu = (e: React.MouseEvent): void => {
    if (!editor) return
    const { from, to, empty } = editor.state.selection
    const selected = empty ? '' : editor.state.doc.textBetween(from, to, ' ').replace(/\s+/g, ' ').trim()
    // sottolineature e nomi sotto il puntatore (sul telefono: la parola selezionata col tocco lungo)
    const at = editor.view.posAtCoords({ left: e.clientX, top: e.clientY })
    let marks = at ? proofAt(editor.state, at.pos) : []
    if (!marks.length && !empty) marks = proofAt(editor.state, from)
    // sul telefono il menu della tastiera resta; il nostro serve per correzioni e «Crea nel Mondo»
    const sentenceLevel = (s: (typeof marks)[number]['spec']): boolean =>
      s.kind === 'style' && (s.style === 'difficile' || s.style === 'moltoDifficile' || s.style === 'troppiAvverbi')
    if (window.lore.platform === 'android' && !selected && marks.every((m) => sentenceLevel(m.spec))) return
    e.preventDefault()
    const items: MenuItem[] = []
    const apos = aposText
    const put = (a: number, b: number, t: string) => () => editor.chain().focus().insertContentAt({ from: a, to: b }, t).run()

    const offShown = new Set<string>()
    for (const m of marks) {
      const sp = m.spec
      if (sp.kind === 'gram') {
        const fix = sp.fix
        if (fix !== null)
          items.push({
            label: fixLabel(apos(fix)),
            action: put(m.from, m.to, apos(fix))
          })
        for (const line of sp.why.split('\n')) items.push({ label: line, disabled: true })
      } else if (sp.kind === 'style') {
        if (sp.fix) items.push({ label: `✓ ${apos(sp.fix)}`, action: put(m.from, m.to, apos(sp.fix)) })
        items.push({ label: sp.why, disabled: true })
      } else if (sp.kind === 'tic') {
        items.push({ label: `Tic: «${sp.label}»`, disabled: true })
        items.push({ label: sp.why, disabled: true })
      } else if (sp.kind === 'spell') {
        // prima le correzioni personali di questa parola, poi quelle del dizionario
        const sugg = [...new Set([...ownFixes(sp.word), ...suggestions(sp.word)])].slice(0, 8)
        for (const sg of sugg) items.push({ label: apos(sg), action: put(m.from, m.to, apos(sg)) })
        if (!sugg.length) items.push({ label: 'Nessun suggerimento', disabled: true })
        items.push({ label: `Aggiungi «${sp.word}» al dizionario`, action: () => addToDictionary(sp.word) })
        items.push({ label: 'Ignora', action: () => ignoreWord(sp.word) })
      } else {
        const note = vault.notes.get(sp.path)
        if (!note) continue
        const target = vault.linkTextFor(sp.path)
        items.push({ label: `${note.type?.icon ?? '📄'} Apri «${note.title}»`, action: () => cb.current.onOpenLink(target, false) })
        items.push({
          label: 'Trasforma in collegamento',
          action: () => linkName(editor, m.from, m.to, target)
        })
      }
      // come nella scheda al passaggio del mouse: spegnere il controllo che l'ha trovata (una volta sola)
      const off = disableCheckFor(sp)
      if (off && !offShown.has(off.name)) {
        offShown.add(off.name)
        items.push({
          label: `⊘ Disattiva questo tipo («${off.name}»)`,
          action: () => {
            setEditorPrefs(off.patch(getEditorPrefs()))
            dialogs.toast(`«${off.name}» disattivato: si riattiva dal menu ☰ in alto a destra`)
          }
        })
        items.push({ label: 'Si riattiva dal menu ☰ in alto a destra', disabled: true })
      }
      items.push({ label: '', separator: true })
    }

    const dictWord = selected ? null : at ? wordAt(at.pos) : null
    // una parola sola (sotto il puntatore o selezionata): le sue correzioni personali
    const oneWord: [number, number, string] | null = dictWord ?? (selected && /^[\p{L}'’]+$/u.test(selected) ? [from, to, selected] : null)
    if (oneWord && !marks.some((m) => m.spec.kind === 'spell')) {
      // parola giusta per il dizionario ma con correzioni personali: le si propone lo stesso
      for (const fx of ownFixes(oneWord[2])) items.push({ label: apos(fx), action: put(oneWord[0], oneWord[1], apos(fx)) })
    }
    if ((selected && selected.length <= 120) || dictWord) {
      const [a, b, q] = selected ? [from, to, selected] : dictWord!
      items.push({ label: '📖 Dizionario', action: () => openDictionary(a, b, q) })
    }
    if (oneWord) {
      // la parola scritta male va sotto una parola giusta (scelta o nuova) delle correzioni personali
      const w = oneWord[2].replace(/['’]+$/, '')
      items.push({
        label: `✎ Aggiungi «${w}» alle correzioni…`,
        action: () => setFixFor({ from: oneWord[0], to: oneWord[0] + w.length, word: w, suggestions: suggestions(w, 4) })
      })
    }
    if (dictWord) items.push({ label: '', separator: true })
    if (selected && selected.length <= 120) {
      // per ogni tipo si può scegliere dove crearla: una cartella o qualsiasi scheda, che diventa contenitore
      const tree = buildTree()
      items.push({
        label: 'Crea nel Mondo',
        children: TYPES.filter((t) => t.id !== 'capitoli').map((t) => {
          const label = `${t.icon} ${t.singular}`
          const pick = (where: string, isNote = false): void => void createFromSelection(t, where, from, to, selected, isNote)
          const root = findFolder(tree, typeFolder(t))
          return root ? folderMenu(root, label, pick, notePath) : { label, action: () => pick(typeFolder(t)) }
        })
      })
      items.push({ label: '', separator: true })
    }
    // testo in una lingua inventata: tradurre, segnare, ritradurre
    if (selected || editor.isActive('lingua')) {
      items.push({ label: '🗣 Lingue', children: vociLingue(editor, dialogs.toast) })
      items.push({ label: '', separator: true })
    }
    if (window.lore.platform !== 'android') {
      if (selected) {
        items.push({ label: 'Taglia', action: () => (editor.commands.focus(), document.execCommand('cut')) })
        items.push({ label: 'Copia', action: () => (editor.commands.focus(), document.execCommand('copy')) })
      }
      if (window.lore.paste) items.push({ label: 'Incolla', action: () => (editor.commands.focus(), void window.lore.paste!()) })
    }
    while (items.length && items[items.length - 1].separator) items.pop()
    if (items.length) dialogs.menu(e.clientX, e.clientY, items)
  }

  /** La correzione personale di una parola sbagliata (lista vuota se non c'è), con la maiuscola come scritta. */
  const ownFixes = (word: string): string[] => {
    const fix = parseUserFixes(getEditorPrefs().personali)[word.replace(/’/g, "'").toLowerCase()]
    if (!fix) return []
    const out = /^\p{Lu}/u.test(word) ? fix[0].toUpperCase() + fix.slice(1) : fix
    return out === word ? [] : [out]
  }

  /** La parola sotto il puntatore: [da, a, parola]. */
  const wordAt = (pos: number): [number, number, string] | null => {
    if (!editor) return null
    const $p = editor.state.doc.resolve(pos)
    if (!$p.parent.isTextblock) return null
    const text = blockText($p.parent)
    const off = $p.parentOffset
    const isW = (c: string | undefined): boolean => !!c && /[\p{L}'’]/u.test(c)
    let a = off
    let b = off
    while (a > 0 && isW(text[a - 1])) a--
    while (b < text.length && isW(text[b])) b++
    const w = text.slice(a, b).replace(/^['’]+|['’]+$/g, '')
    if (w.length < 2) return null
    const lead = text.slice(a, b).length - text.slice(a, b).replace(/^['’]+/, '').length
    const start = $p.start() + a + lead
    return [start, start + w.length, w]
  }

  const openDictionary = (from: number, to: number, text: string): void => {
    const sel = editor?.state.doc.textBetween(from, to, ' ') ?? ''
    // si sostituisce solo un pezzo su una riga sola
    const replaceable = !!sel && editor?.state.doc.resolve(from).parent === editor?.state.doc.resolve(to).parent
    setDict({ from, to, target: { query: text, current: replaceable ? sel : null, original: replaceable ? sel : null } })
  }

  /** Mette la parola scelta nel Dizionario al posto del testo selezionato. */
  const pickFromDictionary = (word: string): void => {
    if (!editor || !dict || dict.target.current === null) return
    const now =
      dict.from <= editor.state.doc.content.size && dict.to <= editor.state.doc.content.size
        ? editor.state.doc.textBetween(dict.from, dict.to, ' ')
        : ''
    if (now !== dict.target.current) {
      dialogs.toast('Il testo è cambiato: seleziona di nuovo le parole e riapri il Dizionario')
      setDict({ ...dict, target: { ...dict.target, current: null } })
      return
    }
    let t = word === dict.target.original ? word : matchCase(word, dict.target.current)
    if (getEditorPrefs().apostrofo) t = t.replace(/'/g, '’')
    editor
      .chain()
      .focus()
      .insertContentAt({ from: dict.from, to: dict.to }, t)
      .setTextSelection({ from: dict.from, to: dict.from + t.length })
      .run()
    setDict({ from: dict.from, to: dict.from + t.length, target: { ...dict.target, current: t } })
  }

  /** Crea una scheda del Mondo col testo selezionato come nome, e al suo posto mette il collegamento. */
  /** `where`: la cartella, o la scheda (`isNote`) che diventa nota cartella e fa da contenitore. */
  const createFromSelection = async (
    type: TypeDef,
    where: string,
    from: number,
    to: number,
    text: string,
    isNote = false
  ): Promise<void> => {
    if (!editor) return
    const name = text.replace(/[[\]|#]/g, '').trim()
    if (!name) return
    try {
      const existing = vault.resolve(name)
      let folder = where
      if (!existing && isNote) {
        const np = await vault.makeFolderNote(where)
        if (np !== where) onRenamed?.(where, np)
        folder = dirName(np)
      }
      const path = existing ? existing.path : await vault.createNote(folder, name, type)
      const target = vault.linkTextFor(path)
      editor
        .chain()
        .focus()
        .insertContentAt({ from, to }, { type: 'wikiLink', attrs: { target, alias: target === text ? null : text, heading: null } })
        .run()
      dialogs.toast(existing ? `«${name}» c'era già: ora è collegata` : `Creata la scheda «${name}» in ${dirName(path) || type.plural}`)
    } catch (err) {
      dialogs.toast((err as Error).message)
    }
  }

  return (
    <div className="editor-wrap" onContextMenu={onMenu}>
      {editor && (
        <div className="editor-top">
          <Toolbar editor={editor} worldNames={worldNames} path={path} />
          <FindBar editor={editor} apos={aposText} />
        </div>
      )}
      <EditorContent editor={editor} className="editor" />
      {editor && HOVER_DEVICE && (
        <HoverCard
          editor={editor}
          path={path}
          onOpenLink={(t, n) => cb.current.onOpenLink(t, n)}
          suggest={(w) => [...new Set([...ownFixes(w), ...suggestions(w, 4)])].slice(0, 3).map(aposText)}
          apos={aposText}
        />
      )}
      {fixFor !== null && (
        <PersonalFixPicker
          wrong={fixFor.word}
          suggestions={fixFor.suggestions}
          onDone={(right) => {
            setFixFor(null)
            if (!editor) return
            const { from, to, word } = fixFor
            // la parola sbagliata nel testo diventa subito quella giusta (se nel frattempo non è cambiata)
            const still = to <= editor.state.doc.content.size && editor.state.doc.textBetween(from, to) === word
            if (right && still) {
              const out = /^\p{Lu}/u.test(word) ? right[0].toUpperCase() + right.slice(1) : right
              editor.chain().focus().insertContentAt({ from, to }, out).run()
            } else editor.commands.focus()
            if (right) dialogs.toast(`«${word}» ora diventa da sola «${right}»`)
          }}
        />
      )}
      {dict && (
        <DictionaryPanel
          target={dict.target}
          onPick={pickFromDictionary}
          onClose={() => {
            setDict(null)
            editor?.commands.focus()
          }}
        />
      )}
    </div>
  )
}

/** L'apostrofo tipografico (’) se è scelto nelle preferenze. */
function aposText(t: string): string {
  return getEditorPrefs().apostrofo ? t.replace(/'/g, '’') : t
}

type Ed = NonNullable<ReturnType<typeof useEditor>>

const Toolbar = memo(function Toolbar({ editor, worldNames, path }: { editor: Ed; worldNames: boolean; path?: string }): React.JSX.Element {
  const dialogs = useDialogs()
  // si ridisegna solo quando cambia uno di questi (il grassetto sotto il cursore…), non a ogni lettera
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      strike: e.isActive('strike'),
      h1: e.isActive('heading', { level: 1 }),
      h2: e.isActive('heading', { level: 2 }),
      h3: e.isActive('heading', { level: 3 }),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      blockquote: e.isActive('blockquote'),
      alignLeft: e.isActive({ textAlign: 'left' }),
      alignCenter: e.isActive({ textAlign: 'center' }),
      alignRight: e.isActive({ textAlign: 'right' }),
      alignJustify: e.isActive({ textAlign: 'justify' }),
      lingua: e.isActive('lingua')
    })
  })
  /** Un pulsante legato a una scorciatoia: stesso comando, e il tasto si vede tenendo premuto Ctrl. */
  const b = (label: React.ReactNode, id: EditorShortcutId, active: boolean): React.JSX.Element => (
    <button
      type="button"
      title={titleWith(EDITOR_SHORTCUTS[id])}
      className={active ? 'on' : ''}
      {...keyAttrs(EDITOR_SHORTCUTS[id])}
      onMouseDown={(e) => {
        e.preventDefault()
        EDITOR_ACTIONS[id](editor)
      }}
    >
      {label}
    </button>
  )
  return (
    <div className="toolbar" role="toolbar" aria-label="Formattazione">
      {b('G', 'bold', on.bold)}
      {b('C', 'italic', on.italic)}
      {b('S', 'strike', on.strike)}
      <span className="sep" />
      {b('T1', 'h1', on.h1)}
      {b('T2', 'h2', on.h2)}
      {b('T3', 'h3', on.h3)}
      <span className="sep" />
      {b('•', 'bulletList', on.bulletList)}
      {b('1.', 'orderedList', on.orderedList)}
      {b('❝', 'blockquote', on.blockquote)}
      {b('—', 'rule', false)}
      <span className="sep" />
      {b(<AlignIcon kind="left" />, 'alignLeft', on.alignLeft)}
      {b(<AlignIcon kind="center" />, 'alignCenter', on.alignCenter)}
      {b(<AlignIcon kind="right" />, 'alignRight', on.alignRight)}
      {b(<AlignIcon kind="justify" />, 'alignJustify', on.alignJustify)}
      <span className="sep" />
      {b('↶', 'undo', false)}
      {b('↷', 'redo', false)}
      {b('⌕', 'find', false)}
      <span className="sep" />
      <button
        type="button"
        title={titleWith(BUTTON_SHORTCUTS.langMenu, 'Lingue: traduci la selezione o segnala come scritta in una lingua')}
        className={on.lingua ? 'on' : ''}
        {...buttonAttrs(BUTTON_SHORTCUTS.langMenu)}
        onMouseDown={(e) => {
          e.preventDefault()
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
          dialogs.menu(r.left, r.bottom, vociLingue(editor, dialogs.toast))
        }}
      >
        🗣
      </button>
      <CheckMenu editor={editor} worldNames={worldNames} path={path} />
    </div>
  )
})

/** Quattro righe come nei programmi di scrittura: dove stanno dice l'allineamento. */
function AlignIcon({ kind }: { kind: 'left' | 'center' | 'right' | 'justify' }): React.JSX.Element {
  const lines = [14, 9, 14, 9]
  return (
    <svg className="align-icon" viewBox="0 0 14 12" width="14" height="12" aria-hidden="true">
      {lines.map((w, i) => {
        const len = kind === 'justify' ? 14 : w
        const x = kind === 'center' ? (14 - len) / 2 : kind === 'right' ? 14 - len : 0
        return <rect key={i} x={x} y={i * 3 + 0.5} width={len} height="1.5" rx="0.5" fill="currentColor" />
      })}
    </svg>
  )
}
