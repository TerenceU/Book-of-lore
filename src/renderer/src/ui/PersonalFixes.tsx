// Correzioni personali: per ogni parola giusta, i modi sbagliati in cui ti capita di scriverla.
// Mentre scrivi, ognuno di quelli diventa da solo la parola giusta (Backspace subito dopo annulla).
// Si apre da Opzioni › Manoscritto › Correzioni › Correzioni personali, o dal tasto destro su una parola.

import { useEffect, useRef, useState } from 'react'
import { type UserFix, addUserFix, formatUserFixes, userFixList } from '@shared/autocorrect'
import { getEditorPrefs, setEditorPrefs } from '../editorPrefs'
import { Modal } from './dialogs'

interface Row extends UserFix {
  id: number
}

/** Da dove si apre col tasto destro: una parola giusta, o una sbagliata da correggere. */
export interface FixFocus {
  word: string
  wrong: boolean
}

let nextId = 1

export function PersonalFixesEditor({ start }: { start?: FixFocus }): React.JSX.Element {
  const [rows, setRows] = useState<Row[]>(() => {
    const list: Row[] = userFixList(getEditorPrefs().personali).map((f) => ({ ...f, id: nextId++ }))
    if (!start) return list
    const w = start.word.toLowerCase()
    if (start.wrong) {
      // parola sbagliata: se è già in un gruppo si apre quello, sennò una riga nuova da completare con la giusta
      const i = list.findIndex((r) => r.wrongs.some((x) => x.toLowerCase() === w))
      list.unshift(i >= 0 ? list.splice(i, 1)[0] : { id: nextId++, word: '', wrongs: [start.word] })
    } else {
      // parola giusta: in cima, con un posto libero per un modo sbagliato nuovo
      const i = list.findIndex((r) => r.word.toLowerCase() === w)
      const row = i >= 0 ? list.splice(i, 1)[0] : { id: nextId++, word: start.word, wrongs: [] }
      list.unshift({ ...row, wrongs: [...row.wrongs, ''] })
    }
    return list
  })
  const [filter, setFilter] = useState('')
  /** Quale campo prendere a fuoco dopo il prossimo disegno: [riga, sbagliata] (-1 = la parola giusta). */
  const focus = useRef<[number, number] | null>(
    start && rows[0] ? [rows[0].id, start.wrong ? (rows[0].word ? 0 : -1) : rows[0].wrongs.length - 1] : null
  )
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!focus.current) return
    const [id, i] = focus.current
    focus.current = null
    box.current?.querySelector<HTMLInputElement>(`[data-row="${id}"][data-wrong="${i}"]`)?.focus()
  })

  const update = (next: Row[]): void => {
    setRows(next)
    setEditorPrefs({ personali: formatUserFixes(next) })
  }
  const patch = (id: number, fn: (r: Row) => Row): void => update(rows.map((r) => (r.id === id ? fn(r) : r)))
  const addWrong = (r: Row): void => {
    focus.current = [r.id, r.wrongs.length]
    patch(r.id, (x) => ({ ...x, wrongs: [...x.wrongs, ''] }))
  }

  const addWord = (): void => {
    const r: Row = { id: nextId++, word: filter.trim(), wrongs: [''] }
    focus.current = [r.id, r.word ? 0 : -1]
    setFilter('')
    update([r, ...rows])
  }

  const f = filter.trim().toLowerCase()
  const shown = f ? rows.filter((r) => r.word.toLowerCase().includes(f) || r.wrongs.some((x) => x.toLowerCase().includes(f))) : rows
  /** Lo stesso modo sbagliato in due parole giuste: vince l'ultima, va segnalato. */
  const clash = (r: Row, w: string): boolean =>
    !!w.trim() && rows.some((o) => o.id !== r.id && o.wrongs.some((x) => x.trim().toLowerCase() === w.trim().toLowerCase()))

  return (
    <div className="pfix" ref={box}>
      <p className="pref-text">
        A sinistra la parola <b>giusta</b>, a destra i modi <b>sbagliati</b> in cui ti capita di scriverla. Mentre scrivi, ognuno
        diventa da solo la parola giusta (con la maiuscola se lo scrivi maiuscolo); Backspace subito dopo annulla.
      </p>
      <div className="pfix-bar">
        <input
          className="pfix-search"
          value={filter}
          placeholder="Cerca, o scrivi una parola giusta nuova…"
          aria-label="Cerca nelle correzioni personali"
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && filter.trim() && !shown.length) addWord()
          }}
        />
        <button type="button" className="primary" onClick={addWord}>
          + Nuova parola
        </button>
      </div>

      {!rows.length && <p className="dict-note">Nessuna correzione personale. Comode per i nomi del tuo mondo: Pavonir ← pavonr, pavnoir.</p>}
      {rows.length > 0 && !shown.length && <p className="dict-note">Nessuna parola con «{filter}». Invio per aggiungerla.</p>}

      <ul className="pfix-list">
        {shown.map((r) => (
          <li key={r.id} className="pfix-row">
            <div className="pfix-word">
              <input
                data-row={r.id}
                data-wrong={-1}
                value={r.word}
                placeholder="giusto"
                aria-label="Parola giusta"
                onChange={(e) => patch(r.id, (x) => ({ ...x, word: e.target.value }))}
              />
            </div>
            <span className="pfix-arrow" aria-hidden="true">
              ←
            </span>
            <div className="pfix-fixes">
              {r.wrongs.map((w, i) => (
                <div className="pfix-fix" key={i}>
                  <input
                    data-row={r.id}
                    data-wrong={i}
                    value={w}
                    placeholder="sbagliato"
                    aria-label={`Modo sbagliato ${i + 1}`}
                    className={clash(r, w) ? 'pfix-dup' : ''}
                    title={clash(r, w) ? 'Questa forma sbagliata è anche sotto un’altra parola giusta' : undefined}
                    onChange={(e) => patch(r.id, (x) => ({ ...x, wrongs: x.wrongs.map((y, j) => (j === i ? e.target.value.replace(/\s+/g, '') : y)) }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addWrong(r)
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="pfix-del"
                    title="Togli questa forma sbagliata"
                    aria-label={`Togli ${w || 'forma sbagliata'}`}
                    onClick={() => patch(r.id, (x) => ({ ...x, wrongs: x.wrongs.filter((_, j) => j !== i) }))}
                  >
                    ✕
                  </button>
                </div>
              ))}
              <button type="button" className="link-button pfix-add" onClick={() => addWrong(r)}>
                + aggiungi forma sbagliata
              </button>
            </div>
            <button type="button" className="pfix-remove" title="Togli la parola" aria-label={`Togli ${r.word || 'la parola'}`} onClick={() => update(rows.filter((x) => x.id !== r.id))}>
              🗑
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Dal tasto destro su una parola sbagliata: si cerca la parola giusta tra quelle già inserite, o la si crea,
 * e la parola sbagliata finisce sotto di lei. onDone riceve la parola giusta scelta (null: annullato).
 */
export function PersonalFixPicker({ wrong, suggestions, onDone }: { wrong: string; suggestions: string[]; onDone: (right: string | null) => void }): React.JSX.Element {
  const list = userFixList(getEditorPrefs().personali)
  const now = list.find((f) => f.wrongs.some((w) => w.toLowerCase() === wrong.toLowerCase()))
  const [query, setQuery] = useState('')
  const [sel, setSel] = useState(0)
  const q = query.trim()
  const ql = q.toLowerCase()
  const found = (ql ? list.filter((f) => f.word.toLowerCase().includes(ql) || f.wrongs.some((w) => w.toLowerCase().includes(ql))) : list).slice(0, 50)
  const exact = list.some((f) => f.word.toLowerCase() === ql)
  // le scelte nell'ordine in cui si scorrono con le frecce: prima «crea», poi quelle che ci sono
  const choices: { right: string; create: boolean; wrongs?: string[] }[] = [
    ...(q && !exact ? [{ right: q, create: true }] : []),
    ...found.map((f) => ({ right: f.word, create: false, wrongs: f.wrongs })),
    ...(!q ? suggestions.filter((s) => !list.some((f) => f.word.toLowerCase() === s.toLowerCase())).map((s) => ({ right: s, create: true })) : [])
  ]
  const pick = (right: string): void => {
    setEditorPrefs({ personali: addUserFix(getEditorPrefs().personali, wrong, right) })
    onDone(right)
  }
  const cur = Math.min(sel, choices.length - 1)

  return (
    <Modal title={`Aggiungi «${wrong}» alle correzioni`} onClose={() => onDone(null)}>
      <p className="pref-text">
        Cerca la parola <b>giusta</b> tra quelle che hai già, o scrivila per crearla: «{wrong}» diventerà sempre lei mentre scrivi.
        {now && (
          <>
            {' '}
            Ora diventa «<b>{now.word}</b>».
          </>
        )}
      </p>
      <input
        className="modal-input"
        autoFocus
        value={query}
        placeholder="Cerca o scrivi la parola giusta…"
        aria-label="Parola giusta"
        onChange={(e) => {
          setQuery(e.target.value)
          setSel(0)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') setSel(Math.min(cur + 1, choices.length - 1))
          else if (e.key === 'ArrowUp') setSel(Math.max(cur - 1, 0))
          else if (e.key === 'Enter' && choices[cur]) pick(choices[cur].right)
          else return
          e.preventDefault()
        }}
      />
      <ul className="pfix-pick" role="listbox" aria-label="Parole giuste">
        {choices.map((c, i) => (
          <li key={(c.create ? '+' : '') + c.right} role="option" aria-selected={i === cur}>
            <button type="button" className={i === cur ? 'on' : ''} onMouseEnter={() => setSel(i)} onClick={() => pick(c.right)}>
              {c.create ? (
                <>
                  <span className="pfix-pick-new">+ Crea</span> «{c.right}»{!q && <small> dal dizionario</small>}
                </>
              ) : (
                <>
                  <b>{c.right}</b>
                  <small> ← {c.wrongs!.join(', ')}</small>
                </>
              )}
            </button>
          </li>
        ))}
        {!choices.length && <li className="dict-note">Nessuna parola giusta ancora: scrivila qui sopra.</li>}
      </ul>
      <div className="modal-buttons">
        <button type="button" onClick={() => onDone(null)}>
          Annulla
        </button>
        <button type="button" className="primary" disabled={!choices[cur]} onClick={() => choices[cur] && pick(choices[cur].right)}>
          {choices[cur] ? `Aggiungi a «${choices[cur].right}»` : 'Aggiungi'}
        </button>
      </div>
    </Modal>
  )
}
