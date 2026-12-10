// Menu ☰ in alto a destra nell'editor: accende e spegne i controlli e i consigli di stile,
// ed elenca le segnalazioni del testo; un clic porta alla frase.

import { useEffect, useRef, useState } from 'react'
import type { Editor as TiptapEditor } from '@tiptap/core'
import { useEditorState } from '@tiptap/react'
import { tokenize } from '@shared/proofing'
import { gulpeaseLabel, readability } from '@shared/style'
import type { EditorPrefs } from '@shared/autocorrect'
import { setEditorPrefs, useEditorPrefs } from '../editorPrefs'
import { blockText, proofKey, type ProofSpec } from './proofing'
import { TIC_CATEGORIES, type TicKind, type TicSettings } from '@shared/tics'
import { bookOf } from '@shared/manuscript'
import { bookPath } from '../ticsStore'
import { openTicReport } from '../ticReport'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../shortcuts'

type BoolPref = { [K in keyof EditorPrefs]: EditorPrefs[K] extends boolean ? K : never }[keyof EditorPrefs]

interface Group {
  id: string
  label: string
  /** Classe CSS del campione di colore. */
  swatch: string
  /** La preferenza che accende il controllo (se c'è). */
  pref?: BoolPref
  match: (s: ProofSpec) => boolean
}

const CHECK_GROUPS: Group[] = [
  { id: 'spell', label: 'Ortografia', swatch: 'sw-err', pref: 'ortografia', match: (s) => s.kind === 'spell' },
  { id: 'gram', label: 'Correzioni (accenti, frase)', swatch: 'sw-gram', match: (s) => s.kind === 'gram' && !s.soft },
  { id: 'maybe', label: 'Da controllare', swatch: 'sw-maybe', pref: 'dubbi', match: (s) => s.kind === 'gram' && !!s.soft }
]

const STYLE_GROUPS: Group[] = [
  { id: 'mdiff', label: 'Frasi molto difficili', swatch: 'st-moltoDifficile', pref: 'stileFrasi', match: (s) => s.kind === 'style' && s.style === 'moltoDifficile' },
  { id: 'diff', label: 'Frasi difficili', swatch: 'st-difficile', pref: 'stileFrasi', match: (s) => s.kind === 'style' && s.style === 'difficile' },
  { id: 'adv', label: 'Avverbi', swatch: 'st-avverbio', pref: 'stileAvverbi', match: (s) => s.kind === 'style' && s.style === 'avverbio' },
  { id: 'raff', label: 'Rafforzativi', swatch: 'st-rafforzativo', pref: 'stileAvverbi', match: (s) => s.kind === 'style' && s.style === 'rafforzativo' },
  { id: 'advs', label: 'Frasi con troppi avverbi', swatch: 'st-avverbio', pref: 'stileAvverbi', match: (s) => s.kind === 'style' && s.style === 'troppiAvverbi' },
  { id: 'simple', label: 'Parole più semplici', swatch: 'st-semplice', pref: 'stileSemplici', match: (s) => s.kind === 'style' && s.style === 'semplice' },
  { id: 'pass', label: 'Forma passiva', swatch: 'st-passivo', pref: 'stilePassivo', match: (s) => s.kind === 'style' && s.style === 'passivo' },
  { id: 'rip', label: 'Ripetizioni nel paragrafo', swatch: 'st-ripetizione', pref: 'stileRipetizioni', match: (s) => s.kind === 'style' && s.style === 'ripetizione' }
]

const TIC_GROUPS: Group[] = [
  { id: 'tc-lista', label: 'Tic della tua lista', swatch: 'tc-lista', match: (s) => s.kind === 'tic' && s.tic === 'lista' },
  ...TIC_CATEGORIES.map((c) => ({ id: 'tc-' + c.id, label: 'Tic: ' + c.label.toLowerCase(), swatch: 'tc-' + c.id, match: (s: ProofSpec) => s.kind === 'tic' && s.tic === (c.id as TicKind) }))
]

interface Found {
  from: number
  to: number
  spec: ProofSpec
}

const MAX_LIST = 200

export function CheckMenu({ editor, worldNames, path }: { editor: TiptapEditor; worldNames: boolean; path?: string }): React.JSX.Element {
  const p = useEditorPrefs()
  const [open, setOpen] = useState(false)
  const [section, setSection] = useState<string | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // aperto, l'elenco delle segnalazioni segue il testo; chiuso, il menu non si ridisegna a ogni tasto
  useEditorState({ editor, selector: ({ transactionNumber }) => (open ? transactionNumber : 0) })

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent): void => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const found: Found[] = open
    ? (proofKey.getState(editor.state)?.decos.find() ?? []).map((d) => ({ from: d.from, to: d.to, spec: d.spec as ProofSpec })).sort((a, b) => a.from - b.from)
    : []

  const goTo = (f: Found): void => {
    setOpen(false)
    editor.chain().focus().setTextSelection({ from: f.from, to: f.to }).scrollIntoView().run()
  }

  const snippet = (f: Found): React.JSX.Element => {
    const doc = editor.state.doc
    const text = doc.textBetween(f.from, f.to, ' ', '￼')
    if (text.length > 30) return <span className="cm-snip">{text.length > 90 ? text.slice(0, 88) + '…' : text}</span>
    const before = doc.textBetween(Math.max(0, f.from - 28), f.from, ' ', '￼').replace(/^\S*\s/, '')
    const after = doc.textBetween(f.to, Math.min(doc.content.size, f.to + 28), ' ', '￼').replace(/\s\S*$/, '')
    return (
      <span className="cm-snip">
        …{before}
        <b>{text.trim() || '␣'}</b>
        {after}…
      </span>
    )
  }

  const toggle = (key: BoolPref, label: string, swatch?: string, count?: number): React.JSX.Element => (
    <label className="cm-check">
      <input type="checkbox" checked={!!p[key]} onChange={(e) => setEditorPrefs({ [key]: e.target.checked })} />
      {swatch && <span className={'cm-swatch ' + swatch} />}
      <span>{label}</span>
      {count !== undefined && <span className="cm-count">{count}</span>}
    </label>
  )

  const list = (g: Group): React.JSX.Element | null => {
    const items = found.filter((f) => g.match(f.spec))
    if (!items.length) return null
    const isOpen = section === g.id
    return (
      <div className="cm-group" key={g.id}>
        <button type="button" className="cm-group-head" aria-expanded={isOpen} onClick={() => setSection(isOpen ? null : g.id)}>
          <span className={'cm-swatch ' + g.swatch} />
          <span>{g.label}</span>
          <span className="cm-count">{items.length}</span>
          <span className="cm-caret">{isOpen ? '▾' : '▸'}</span>
        </button>
        {isOpen && (
          <ul className="cm-list">
            {items.slice(0, MAX_LIST).map((f, k) => (
              <li key={k}>
                <button type="button" onClick={() => goTo(f)} title={'why' in f.spec ? f.spec.why : undefined}>
                  {snippet(f)}
                </button>
              </li>
            ))}
            {items.length > MAX_LIST && <li className="cm-more">…e altre {items.length - MAX_LIST}</li>}
          </ul>
        )}
      </div>
    )
  }

  const setTics = (v: Partial<TicSettings>): void => setEditorPrefs({ tics: { ...p.tics, ...v } })
  const ticMode = (m: TicSettings['modo'], label: string): React.JSX.Element => (
    <label className="cm-check">
      <input type="radio" name="cm-tic-modo" checked={p.tics.modo === m} onChange={() => setTics({ modo: m })} />
      <span>{label}</span>
    </label>
  )

  /** Leggibilità del testo intero (indice Gulpease). */
  const readable = (): React.JSX.Element | null => {
    if (!p.stile) return null
    const paras: { text: string; tokens: ReturnType<typeof tokenize> }[] = []
    editor.state.doc.descendants((node) => {
      if (!node.isTextblock) return true
      const text = blockText(node)
      paras.push({ text, tokens: tokenize(text) })
      return false
    })
    const r = readability(paras)
    if (!r.words) return null
    return (
      <p className="cm-read" title="Indice Gulpease: da 0 (difficilissimo) a 100 (facilissimo)">
        Leggibilità <b>{r.gulpease}</b>/100 · {gulpeaseLabel(r.gulpease)} · {r.sentences} frasi, in media {Math.round(r.words / Math.max(1, r.sentences))} parole
      </p>
    )
  }

  return (
    <div className="check-menu" ref={box}>
      <button
        type="button"
        className={'cm-button' + (open ? ' on' : '')}
        title={titleWith(BS.checks, 'Controlli e consigli di stile')}
        {...buttonAttrs(BS.checks)}
        aria-haspopup="true"
        aria-expanded={open}
        onMouseDown={(e) => {
          e.preventDefault()
          setOpen(!open)
        }}
      >
        ☰
      </button>
      {open && (
        <div className="cm-panel" role="dialog" aria-label="Controlli del testo">
          <h3>Controlli</h3>
          {toggle('ortografia', 'Errori e correzioni', 'sw-err')}
          {p.ortografia && (
            <div className="cm-indent">
              {toggle('accenti', 'Accenti (lì, è, ha…)', 'sw-gram')}
              {toggle('frasi', 'Forma della frase', 'sw-gram')}
              {toggle('dubbi', 'Casi dubbi', 'sw-maybe')}
            </div>
          )}
          {worldNames && toggle('mondo', 'Nomi del Mondo')}

          <h3>Stile</h3>
          {toggle('stile', 'Consigli di stile')}
          {p.stile && (
            <div className="cm-indent">
              {toggle('stileFrasi', 'Frasi difficili', 'st-difficile')}
              {toggle('stileAvverbi', 'Avverbi e rafforzativi', 'st-avverbio')}
              {toggle('stileSemplici', 'Parole più semplici', 'st-semplice')}
              {toggle('stilePassivo', 'Forma passiva', 'st-passivo')}
              {toggle('stileRipetizioni', 'Ripetizioni nel paragrafo', 'st-ripetizione')}
            </div>
          )}
          {readable()}

          {path && bookOf(path) && (
            <>
              <h3>Tic di scrittura</h3>
              {toggle('tic', 'Evidenzia i tic', p.tics.modo === 'lista' ? 'tc-lista' : 'tc-parole')}
              {p.tic && (
                <div className="cm-indent">
                  {ticMode('automatica', 'Ricerca automatica')}
                  {p.tics.modo === 'automatica' && (
                    <div className="cm-indent">
                      {TIC_CATEGORIES.map((c) => (
                        <label className="cm-check" key={c.id}>
                          <input type="checkbox" checked={p.tics.categorie[c.id]} onChange={(e) => setTics({ categorie: { ...p.tics.categorie, [c.id]: e.target.checked } })} />
                          <span className={'cm-swatch tc-' + c.id} />
                          <span>{c.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {ticMode('lista', 'Lista di tic')}
                </div>
              )}
              <button
                type="button"
                className="link-button cm-report"
                onClick={() => {
                  setOpen(false)
                  const b = bookPath(path)
                  if (b) openTicReport({ path: b, name: bookOf(path)! })
                }}
              >
                🔎 Rapporto tic del libro
              </button>
            </>
          )}

          <h3>Segnalazioni</h3>
          {(() => {
            const groups = [
              ...CHECK_GROUPS.filter((g) => p.ortografia && (!g.pref || p[g.pref])),
              ...(p.stile ? STYLE_GROUPS.filter((g) => !g.pref || p[g.pref]) : []),
              ...(p.tic ? TIC_GROUPS : [])
            ]
            const shown = groups.map(list).filter(Boolean)
            return shown.length ? shown : <p className="cm-empty">Niente da segnalare.</p>
          })()}
        </div>
      )}
    </div>
  )
}
