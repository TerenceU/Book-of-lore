// Scheda che compare fermandosi col mouse su una parola (solo su PC): l'anteprima di un nome del Mondo o di un
// [[collegamento]], un pezzo in lingua inventata, una parola sbagliata o una segnalazione, con i pulsanti per agire.

import { useEffect, useRef } from 'react'
import type { Editor } from '@tiptap/core'
import type { EditorView } from '@tiptap/pm/view'
import { bookOf } from '@shared/manuscript'
import { vault } from '../store'
import { useDialogs } from '../ui/dialogs'
import { addToDictionary, ignoreWord } from '../spell/lexicon'
import { lingueDelMondo } from '../lingue/strumenti'
import { bookPath } from '../ticsStore'
import { openTicReport } from '../ticReport'
import { type Anchor, type CardAction, CardSection, FloatingCard, NoteSection, useHoverCard } from '../ui/PreviewCard'
import { azioniSegno } from './linguaAzioni'
import { type HoverTarget, hoverTargets, proofClass, targetsKey } from './hoverTargets'
import { fixLabel, linkName, replaceRange, unlink } from './wordActions'
import { disableCheckFor } from './disableCheck'
import { getEditorPrefs, setEditorPrefs } from '../editorPrefs'

interface Props {
  editor: Editor
  /** Il file della scena o della scheda (per il rapporto dei tic). */
  path?: string
  onOpenLink: (target: string, newTab: boolean) => void
  /** Correzioni proposte per una parola sbagliata, già pronte da mettere nel testo. */
  suggest: (word: string) => string[]
  /** Mette l'apostrofo tipografico se è scelto nelle preferenze. */
  apos: (text: string) => string
}

interface Shown {
  key: string
  targets: HoverTarget[]
  /** Il riquadro della parola sotto il mouse (sulla riga giusta, se va a capo). */
  anchor: Anchor
}

/** Quello che c'è sotto il mouse, o null. */
function under(view: EditorView, e: MouseEvent): Shown | null {
  const el = e.target instanceof Element ? e.target : null
  if (!el || !view.dom.contains(el) || el === view.dom) return null
  const hit = view.posAtCoords({ left: e.clientX, top: e.clientY })
  if (!hit) return null
  const classes = new Set<string>()
  for (let n: Element | null = el; n && n !== view.dom; n = n.parentElement) n.classList.forEach((c) => classes.add(c))
  const linkEl = el.closest('[data-wikilink]')
  let linkPos: number | null = null
  if (linkEl)
    for (const p of [hit.inside, hit.pos, hit.pos - 1])
      if (p >= 0 && view.state.doc.nodeAt(p)?.type.name === 'wikiLink') {
        linkPos = p
        break
      }
  const targets = hoverTargets(view.state, hit.pos, classes, linkPos, {
    linkText: (p) => vault.linkTextFor(p),
    pathOf: (t) => vault.resolve(t)?.path
  })
  if (!targets.length) return null
  const box = linkEl ?? el
  const rects = [...box.getClientRects()]
  const r =
    rects.find((q) => e.clientX >= q.left - 1 && e.clientX <= q.right + 1 && e.clientY >= q.top - 1 && e.clientY <= q.bottom + 1) ??
    box.getBoundingClientRect()
  return { key: targetsKey(targets), targets, anchor: { left: r.left, top: r.top, bottom: r.bottom } }
}

export function HoverCard(props: Props): React.JSX.Element | null {
  const { editor } = props
  const { shown, want, hideNow, cardEvents } = useHoverCard<Shown>()
  const p = useRef(props)
  p.current = props

  useEffect(() => {
    const view = editor.view
    const dom = view.dom
    let frame = 0
    let last: MouseEvent | null = null
    const onMove = (e: MouseEvent): void => {
      // con un tasto premuto si sta selezionando: niente schede
      if (e.buttons) return
      last = e
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          if (last && !editor.isDestroyed) want(under(view, last))
        })
    }
    const onLeave = (): void => {
      last = null
      want(null)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') hideNow()
    }
    dom.addEventListener('mousemove', onMove)
    dom.addEventListener('mouseleave', onLeave)
    dom.addEventListener('mousedown', hideNow)
    dom.addEventListener('keydown', hideNow)
    editor.on('update', hideNow)
    window.addEventListener('keydown', onKey)
    window.addEventListener('scroll', hideNow, true)
    window.addEventListener('blur', hideNow)
    return () => {
      cancelAnimationFrame(frame)
      dom.removeEventListener('mousemove', onMove)
      dom.removeEventListener('mouseleave', onLeave)
      dom.removeEventListener('mousedown', hideNow)
      dom.removeEventListener('keydown', hideNow)
      editor.off('update', hideNow)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', hideNow, true)
      window.removeEventListener('blur', hideNow)
    }
  }, [editor, want, hideNow])

  if (!shown) return null
  return (
    <FloatingCard anchor={shown.anchor} placement="below" label="Dettagli della parola" events={cardEvents}>
      {shown.targets.map((target) => (
        <Section key={`${target.kind}:${target.from}`} target={target} props={p.current} done={hideNow} />
      ))}
    </FloatingCard>
  )
}

const STYLE_LABEL: Record<string, string> = {
  avverbio: 'Avverbio',
  rafforzativo: 'Rafforzativo',
  semplice: 'Parola più semplice',
  passivo: 'Forma passiva',
  ripetizione: 'Ripetizione'
}

function Section({ target, props, done }: { target: HoverTarget; props: Props; done: () => void }): React.JSX.Element | null {
  const { editor, onOpenLink, apos } = props
  const dialogs = useDialogs()
  const act = (label: string, run: () => void, main = false): CardAction => ({ label, main, run })
  const { from, to } = target
  const actions: CardAction[] = []

  if (target.kind === 'note') {
    const note = target.path ? vault.notes.get(target.path) : undefined
    if (!note)
      return (
        <CardSection
          kicker={<span className="hc-kicker missing">Scheda inesistente</span>}
          title={target.target}
          actions={[act('＋ Crea la scheda', () => onOpenLink(target.target, false), true)]}
          done={done}
        >
          <p className="hc-text faint">Non c'è ancora una scheda con questo nome.</p>
        </CardSection>
      )
    actions.push(act('↗ Apri', () => onOpenLink(target.target, false), true))
    if (target.link) actions.push(act('Scollega', () => unlink(editor, from)))
    else actions.push(act('🔗 Collega', () => linkName(editor, from, to, target.target)))
    return <NoteSection note={note} actions={actions} done={done} />
  }

  if (target.kind === 'lingua') {
    const s = target.segno
    const lingua = lingueDelMondo().find((l) => l.nome.toLowerCase() === s.lingua.toLowerCase())
    for (const it of azioniSegno(editor, s, dialogs.toast)) if (it.action) actions.push(act(it.label, it.action, actions.length === 0))
    if (lingua) actions.push(act('↗ Apri la lingua', () => onOpenLink(vault.linkTextFor(lingua.path), false)))
    return (
      <CardSection kicker={<span className="hc-kicker lingua">🗣 Lingua</span>} title={s.lingua} actions={actions} done={done}>
        {s.it ? <p className="hc-text">«{s.it}»</p> : <p className="hc-text faint">L'italiano di questo pezzo non è salvato.</p>}
      </CardSection>
    )
  }

  const sp = target.spec
  // spegnere il controllo che ha trovato la segnalazione (si riaccende dal ☰); il pulsante va in fondo
  const disable = disableCheckFor(sp)
  const offAction = (): CardAction[] =>
    disable ? [act('⊘ Disattiva questo tipo', () => setEditorPrefs(disable.patch(getEditorPrefs())))] : []
  const offNote = disable ? <>«{disable.name}» si riattiva dal menu ☰ in alto a destra.</> : undefined
  const kicker = (label: string): React.JSX.Element => (
    <span className="hc-kicker">
      <span className={'cm-swatch ' + proofClass(sp)} /> {label}
    </span>
  )
  /** Il pulsante che mette la correzione nel testo. */
  const fixAction = (fix: string, label: (text: string) => string): void => {
    const text = apos(fix)
    actions.push(act(label(text), () => replaceRange(editor, from, to, text), true))
  }

  if (sp.kind === 'spell') {
    const sugg = props.suggest(sp.word)
    for (const s of sugg) actions.push(act(s, () => replaceRange(editor, from, to, s), true))
    actions.push(act('＋ Aggiungi al dizionario', () => addToDictionary(sp.word)))
    actions.push(act('Ignora', () => ignoreWord(sp.word)))
    return (
      <CardSection kicker={kicker('Ortografia')} title={sp.word} actions={[...actions, ...offAction()]} done={done} note={offNote}>
        <p className="hc-text faint">{sugg.length ? 'Non è nel dizionario. Forse:' : 'Non è nel dizionario, e non ci sono suggerimenti.'}</p>
      </CardSection>
    )
  }
  if (sp.kind === 'gram') {
    if (sp.fix !== null) fixAction(sp.fix, fixLabel)
    return (
      <CardSection kicker={kicker(sp.soft ? 'Da controllare' : 'Correzione')} actions={[...actions, ...offAction()]} done={done} note={offNote}>
        {sp.why.split('\n').map((line, i) => (
          <p className="hc-text" key={i}>
            {line}
          </p>
        ))}
      </CardSection>
    )
  }
  if (sp.kind === 'style') {
    if (sp.fix) fixAction(sp.fix, (text) => `✓ ${text}`)
    return (
      <CardSection kicker={kicker(`Stile · ${STYLE_LABEL[sp.style] ?? sp.style}`)} actions={[...actions, ...offAction()]} done={done} note={offNote}>
        <p className="hc-text">{sp.why}</p>
      </CardSection>
    )
  }
  const book = props.path ? bookPath(props.path) : null
  if (book) actions.push(act('🔎 Rapporto tic del libro', () => openTicReport({ path: book, name: bookOf(props.path!)! })))
  return (
    <CardSection kicker={kicker('Tic di scrittura')} title={`«${sp.label}»`} actions={[...actions, ...offAction()]} done={done} note={offNote}>
      <p className="hc-text">{sp.why}</p>
    </CardSection>
  )
}
