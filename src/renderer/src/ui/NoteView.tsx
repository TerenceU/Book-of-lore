import { useEffect, useRef, useState } from 'react'
import { Frontmatter, serializeNote } from '@shared/note'
import { TYPES, incomingRelations } from '@shared/schema'
import { Note, vault } from '../store'
import { Editor } from '../editor/Editor'
import { Fields } from './Fields'
import { LinguaPanel } from './LinguaPanel'
import { LinguaView } from './lingue/LinguaView'
import { LinguaModo } from './lingue/LinguaModo'
import { useDialogs } from './dialogs'
import { ERA_KEY, eraNumberOf } from '@shared/ere'
import { eraOf } from '@shared/calendar'
import { currentEraPages, useCalendar } from '../calendarStore'
import { AGE_KEY, ageMatches, computedAge } from '@shared/timeline'
import { TIMELINE_TAB, revealEra } from './TimelineView'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../shortcuts'

interface Props {
  note: Note
  onOpenLink: (target: string, newTab: boolean) => void
  onOpenPath: (path: string, newTab: boolean) => void
  onRenamed: (oldPath: string, newPath: string) => void
}

const SAVE_DELAY = 700

export function NoteView({ note, onOpenLink, onOpenPath, onRenamed }: Props): React.JSX.Element {
  const dialogs = useDialogs()
  const [fm, setFm] = useState<Frontmatter>(note.fm)
  const [body, setBody] = useState(note.body)
  const [status, setStatus] = useState<'salvato' | 'modificato' | 'salvataggio' | 'errore'>('salvato')
  const pending = useRef<{ fm: Frontmatter; body: string } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const pathRef = useRef(note.path)
  /** Testo dell'ultimo salvataggio fatto da qui: non va ricaricato. */
  const mine = useRef(note.text)
  pathRef.current = note.path

  const flush = async (): Promise<void> => {
    window.clearTimeout(timer.current)
    const p = pending.current
    if (!p) return
    pending.current = null
    setStatus('salvataggio')
    mine.current = serializeNote(p.fm, p.body, note.fmError ? note.rawFm : undefined)
    try {
      await vault.save(pathRef.current, p.fm, p.body)
      if (!pending.current) setStatus('salvato')
    } catch (e) {
      setStatus('errore')
      dialogs.toast(`Salvataggio non riuscito: ${(e as Error).message}`)
    }
  }

  const schedule = (nfm: Frontmatter, nbody: string): void => {
    pending.current = { fm: nfm, body: nbody }
    setStatus('modificato')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, SAVE_DELAY)
  }

  // salva prima di cambiare scheda o chiudere
  useEffect(() => {
    const onUnload = (): void => void flush()
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      void flush()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // modifica arrivata da fuori: si ricarica se non ci sono modifiche in sospeso
  useEffect(() => {
    if (pending.current || note.text === mine.current) return
    mine.current = note.text
    setFm(note.fm)
    setBody(note.body)
  }, [note.text, note.fm, note.body])

  const rename = async (): Promise<void> => {
    const name = await dialogs.prompt('Rinomina la scheda', note.title, 'Rinomina')
    if (!name || name === note.title) return
    await flush()
    try {
      const old = note.path
      const np = await vault.renameNote(old, name)
      onRenamed(old, np)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const type = note.type
  const eraNum = eraNumberOf(fm)
  const cal = useCalendar()

  // l'età di un personaggio si calcola da Nascita e Morte: appena si apre la scheda e quando cambiano
  const age = type?.id === 'personaggi' && !note.fmError ? computedAge(fm, cal) : undefined
  useEffect(() => {
    if (age === undefined || ageMatches(fm[AGE_KEY], age)) return
    const nfm = { ...fm, [AGE_KEY]: String(age) }
    setFm(nfm)
    schedule(nfm, body)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [age])

  // una lingua senza id (scheda scritta a mano) ne riceve uno: serve a trovare il suo file
  useEffect(() => {
    if (type?.id === 'lingue' && !note.fmError && !(typeof fm.id === 'string' && fm.id)) {
      const nfm: Frontmatter = { id: crypto.randomUUID() }
      for (const [k, v] of Object.entries(fm)) if (k !== 'id') nfm[k] = v
      setFm(nfm)
      schedule(nfm, body)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type?.id, fm.id])

  const grid = (
    <div className="note-grid">
      <section className="note-body" aria-label="Testo">
        <Editor
          key={note.path}
          value={body}
          onChange={(md) => {
            setBody(md)
            schedule(fm, md)
          }}
          onOpenLink={onOpenLink}
          onRenamed={onRenamed}
          notePath={note.path}
        />
      </section>
      <aside className="note-side">
        <details open className="panel">
          <summary>Campi</summary>
          <Fields
            type={type}
            fm={fm}
            onChange={(nfm) => {
              setFm(nfm)
              schedule(nfm, body)
            }}
            onOpenLink={onOpenLink}
          />
        </details>
        {type?.id === 'lingue' && typeof fm.id === 'string' && fm.id && <LinguaPanel id={fm.id} />}
        <Connections note={note} onOpenPath={onOpenPath} />
      </aside>
    </div>
  )
  return (
    <article className="note">
      <header className="note-head">
        {type?.id === 'lingue' && typeof fm.id === 'string' && fm.id && (
          <div className="note-head-destra">
            <LinguaModo id={fm.id} />
          </div>
        )}
        <div className="note-crumbs" title={note.path}>
          {note.path.split('/').slice(0, -1).join(' › ')}
        </div>
        <h1 className="note-title">
          <span className="note-icon" aria-hidden>
            {type?.icon ?? '📄'}
          </span>
          <button type="button" className="title-button" title={titleWith(BS.rename)} {...buttonAttrs(BS.rename)} onClick={rename}>
            {note.title}
          </button>
        </h1>
        <div className="note-meta">
          <select
            aria-label="Tipo di scheda"
            value={typeof fm.tipo === 'string' ? fm.tipo : (type?.id ?? '')}
            onChange={(e) => {
              const nfm = { ...fm, tipo: e.target.value || undefined }
              setFm(nfm)
              schedule(nfm, body)
            }}
          >
            <option value="">— nessun tipo —</option>
            {TYPES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.icon} {t.singular}
              </option>
            ))}
          </select>
          <span className={'save-status ' + status}>
            {status === 'salvato' ? 'Salvato' : status === 'salvataggio' ? 'Salvataggio…' : status === 'errore' ? 'Errore!' : 'Modificato'}
          </span>
        </div>
        {eraNum !== undefined && (
          <EraBanner
            path={note.path}
            numero={eraNum}
            onOpenPath={onOpenPath}
            onNumber={(n) => {
              const nfm = { ...fm, [ERA_KEY]: n }
              setFm(nfm)
              schedule(nfm, body)
            }}
          />
        )}
        {note.fmError && (
          <p className="warning">
            Il frontmatter di questo file non è YAML valido ({note.fmError}). Il testo viene salvato, i campi no: correggilo con un editor
            di testo.
          </p>
        )}
      </header>
      {type?.id === 'lingue' && typeof fm.id === 'string' && fm.id ? <LinguaView id={fm.id} nome={note.title} scheda={grid} /> : grid}
    </article>
  )
}

/**
 * Sulla pagina di un'era: il suo numero (si cambia da qui, e le ere si riordinano), gli anni e il ritorno alla
 * sua sezione nella linea del tempo. Avvisa se un'altra pagina dice lo stesso numero.
 */
function EraBanner({
  path,
  numero,
  onOpenPath,
  onNumber
}: {
  path: string
  numero: number
  onOpenPath: (p: string, newTab: boolean) => void
  onNumber: (n: number) => void
}): React.JSX.Element {
  const era = eraOf(useCalendar(), numero)
  const [text, setText] = useState(String(numero))
  useEffect(() => setText(String(numero)), [numero])
  const others = currentEraPages().filter((p) => p.numero === numero && p.path !== path)
  const commit = (): void => {
    const n = Number(text)
    if (text.trim() && Number.isInteger(n) && n >= 0 && n !== numero) onNumber(n)
    else setText(String(numero))
  }
  const years = era ? `anni ${era.inizio ?? 0} – ${era.fine ?? 'in corso'}` : 'non ancora nel calendario'
  return (
    <p className="era-banner">
      ⏳ <b>Era</b>{' '}
      <input
        className="era-number"
        inputMode="numeric"
        aria-label="Numero dell'era (cambiarlo riordina le ere)"
        title="Numero dell'era: cambiarlo riordina le ere nella linea del tempo. Le date già scritte nelle altre schede non cambiano."
        value={text}
        size={Math.max(text.length, 1) + 1}
        onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commit()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setText(String(numero))
          }
        }}
      />{' '}
      della linea del tempo · {years}{' '}
      <button
        type="button"
        className="link-button"
        onClick={(e) => {
          revealEra(numero)
          onOpenPath(TIMELINE_TAB, e.ctrlKey || e.metaKey)
        }}
      >
        vai alla linea del tempo
      </button>
      {others.length > 0 && (
        <span className="era-clash">
          {' '}
          ⚠ Anche {others.map((o) => `«${o.title}»`).join(', ')} dice Era {numero}: finché non cambi uno dei numeri le ere non si
          aggiornano.
        </span>
      )}
    </p>
  )
}

/** Relazioni inverse (calcolate) e menzioni nel testo di altre schede. */
function Connections({ note, onOpenPath }: { note: Note; onOpenPath: (p: string, newTab: boolean) => void }): React.JSX.Element | null {
  const refs = vault.incoming(note.path)
  if (!refs.length) return null
  const inverse = new Map(
    incomingRelations(note.type?.id ?? '').map(({ from, field }) => [`${from.id}.${field.key}`, field.inverse ?? field.label])
  )
  const groups = new Map<string, string[]>()
  for (const r of refs) {
    const from = vault.notes.get(r.from)
    const label = r.key ? (inverse.get(`${from?.type?.id}.${r.key}`) ?? 'Citato nei campi di') : 'Citato in'
    const list = groups.get(label) ?? []
    if (!list.includes(r.from)) list.push(r.from)
    groups.set(label, list)
  }
  const sorted = [...groups.entries()].sort(([a], [b]) => (a === 'Citato in' ? 1 : b === 'Citato in' ? -1 : a.localeCompare(b)))
  return (
    <details open className="panel">
      <summary>Collegamenti</summary>
      {sorted.map(([label, paths]) => (
        <div key={label} className="conn-group">
          <h3>{label}</h3>
          <ul>
            {paths.map((p) => {
              const n = vault.notes.get(p)
              return (
                <li key={p}>
                  <a
                    href="#"
                    className="wikilink"
                    onClick={(e) => {
                      e.preventDefault()
                      onOpenPath(p, e.ctrlKey || e.metaKey)
                    }}
                  >
                    {n?.type?.icon} {n?.title ?? p}
                  </a>
                  {label === 'Citato in' &&
                    vault.mentions(p, note.path).map((segs, i) => (
                      <div key={i} className="conn-snippet">
                        {segs.map((s, j) => (s.mark ? <mark key={j}>{s.text}</mark> : <span key={j}>{s.text}</span>))}
                      </div>
                    ))}
                </li>
              )
            })}
          </ul>
        </div>
      ))}
    </details>
  )
}
