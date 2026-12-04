import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, eraLabel, eraOf, formatDate, parseDate } from '@shared/calendar'
import { useDialogs } from './dialogs'
import { DATE_PAIRS, TimelineItem, buildTimeline, groupByEra } from '@shared/timeline'
import { TYPE_BY_ID } from '@shared/schema'
import { fold } from '@shared/search'
import { vault, useVault } from '../store'
import { useCalendar } from '../calendarStore'

export const TIMELINE_TAB = '::linea-del-tempo'

const SHOWN_KEY = 'bol-timeline-types'

export function TimelineView({
  onOpen,
  onEditCalendar
}: {
  onOpen: (path: string, newTab: boolean) => void
  onEditCalendar: () => void
}): React.JSX.Element {
  const version = useVault()
  const cal = useCalendar()
  const [shown, setShown] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '') as string[])
    } catch {
      return new Set(['eventi', 'personaggi', 'luoghi'])
    }
  })
  const [filter, setFilter] = useState('')
  /** Voce appena corretta: dopo il riordino la si porta in vista e la si evidenzia. */
  const [flash, setFlash] = useState<string | null>(null)
  const onSaved = (path: string, field: string): void => setFlash(entryId(path, field))
  useEffect(() => {
    if (!flash) return
    document.getElementById(flash)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const t = window.setTimeout(() => setFlash(null), 1800)
    return () => window.clearTimeout(t)
  }, [flash, version])

  const toggle = (t: string): void =>
    setShown((s) => {
      const n = new Set(s)
      if (n.has(t)) n.delete(t)
      else n.add(t)
      localStorage.setItem(SHOWN_KEY, JSON.stringify([...n]))
      return n
    })

  const timeline = useMemo(
    () =>
      buildTimeline(
        [...vault.notes.values()].map((n) => ({ path: n.path, title: n.title, type: n.type?.id, fm: n.fm })),
        cal,
        shown
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, cal, shown]
  )
  const f = fold(filter.trim())
  const items = f ? timeline.items.filter((i) => fold(i.title).includes(f)) : timeline.items
  const groups = groupByEra(items)

  const open = (e: React.MouseEvent, path: string): void => {
    e.preventDefault()
    onOpen(path, e.ctrlKey || e.metaKey)
  }

  return (
    <article className="note timeline">
      <header className="note-head">
        <h1 className="note-title">
          <span className="note-icon" aria-hidden>
            ⏳
          </span>
          Linea del tempo
        </h1>
        <div className="timeline-controls">
          {Object.keys(DATE_PAIRS).map((t) => {
            const def = TYPE_BY_ID.get(t)
            return (
              <label key={t} className={'toggle' + (shown.has(t) ? ' on' : '')}>
                <input type="checkbox" checked={shown.has(t)} onChange={() => toggle(t)} />
                {def?.icon} {def?.plural}
              </label>
            )
          })}
          <input
            type="search"
            className="timeline-filter"
            placeholder="Filtra per nome…"
            aria-label="Filtra la linea del tempo per nome"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <button type="button" onClick={onEditCalendar}>
            📅 Calendario…
          </button>
        </div>
      </header>

      {cal.ere.length > 0 && <EraBand cal={cal} counts={countByEra(items)} />}

      {groups.length === 0 && (
        <p className="empty-note">
          Nessuna data trovata. Le date si leggono dai campi Inizio e Fine degli eventi, Nascita e Morte dei personaggi,
          Fondazione e Fine dei luoghi. Si possono scrivere come «Anno 1441, Era 4», «12 Gero 1441 Era 4» o «1441 E4».
        </p>
      )}

      {groups.map((g, gi) => (
        <section key={gi} className="era" id={g.era !== undefined ? `era-${g.era}` : 'era-nessuna'}>
          <h2 className="era-title">
            {eraLabel(cal, g.era)}
            <EraRange cal={cal} era={g.era} />
          </h2>
          <ol className="events">
            {g.items.map((it, i) => (
              <Entry
                key={`${it.path}-${it.field}-${i}`}
                it={it}
                cal={cal}
                open={open}
                flash={flash === entryId(it.path, it.field)}
                onSaved={onSaved}
              />
            ))}
          </ol>
        </section>
      ))}

      {timeline.undated.length > 0 && (
        <details className="panel timeline-extra">
          <summary>Eventi senza data ({timeline.undated.length})</summary>
          <ul>
            {timeline.undated.map((u) => (
              <li key={u.path}>
                <a href="#" className="wikilink" onClick={(e) => open(e, u.path)}>
                  {u.title}
                </a>{' '}
                —{' '}
                <DateEdit path={u.path} field={u.field} raw={u.raw ?? ''} label={`Inizio di ${u.title}`} cal={cal} onSaved={onSaved}>
                  {u.raw ? `«${u.raw}»` : 'aggiungi una data'}
                </DateEdit>
              </li>
            ))}
          </ul>
        </details>
      )}
      {timeline.unreadable.length > 0 && (
        <details className="panel timeline-extra">
          <summary>Date non comprese ({timeline.unreadable.length})</summary>
          <ul>
            {timeline.unreadable.map((u, i) => (
              <li key={i}>
                <a href="#" className="wikilink" onClick={(e) => open(e, u.path)}>
                  {u.title}
                </a>{' '}
                — {u.field}:{' '}
                <DateEdit path={u.path} field={u.field} raw={u.raw} label={`${u.field} di ${u.title}`} cal={cal} onSaved={onSaved}>
                  «{u.raw}»
                </DateEdit>
              </li>
            ))}
          </ul>
        </details>
      )}
    </article>
  )
}

const entryId = (path: string, field: string): string => `ev:${path}|${field}`

function Entry({
  it,
  cal,
  open,
  flash,
  onSaved
}: {
  it: TimelineItem
  cal: Calendar
  open: (e: React.MouseEvent, p: string) => void
  flash: boolean
  onSaved: (path: string, field: string) => void
}): React.JSX.Element {
  const icon = it.type ? TYPE_BY_ID.get(it.type)?.icon : '📄'
  const when = formatDate({ ...it.date, era: undefined }, cal) || '—'
  const label = `${it.label} di ${it.title}`
  return (
    <li
      id={entryId(it.path, it.field)}
      className={'event' + (it.isEnd ? ' is-end' : '') + (it.type ? ` t-${it.type}` : '') + (flash ? ' flash' : '')}
    >
      <div className="event-date">
        <DateEdit path={it.path} field={it.field} raw={it.raw} label={label} cal={cal} onSaved={onSaved}>
          {when}
        </DateEdit>
      </div>
      <div className="event-dot" aria-hidden />
      <div className="event-card">
        <span className="event-label">{it.label}</span>{' '}
        <a href="#" className="wikilink event-title" onClick={(e) => open(e, it.path)}>
          {icon} {it.title}
        </a>
        {it.end && it.endField && (
          <div className="event-span">
            →{' '}
            <DateEdit
              path={it.path}
              field={it.endField}
              raw={it.endRaw ?? ''}
              label={`Fine di ${it.title}`}
              cal={cal}
              onSaved={onSaved}
            >
              {it.end.ongoing ? 'in corso' : formatDate(it.end, cal)}
            </DateEdit>
            {it.years !== undefined && ` · ${it.years} ${it.years === 1 ? 'anno' : 'anni'}`}
          </div>
        )}
      </div>
    </li>
  )
}

/** Data che si corregge sul posto: clic, si scrive, Invio salva nella scheda, Esc annulla. */
export function DateEdit({
  path,
  field,
  raw,
  label,
  cal,
  onSaved,
  children
}: {
  path: string
  field: string
  raw: string
  label: string
  cal: Calendar
  onSaved: (path: string, field: string) => void
  children: React.ReactNode
}): React.JSX.Element {
  const dialogs = useDialogs()
  const [text, setText] = useState<string | null>(null)
  const done = useRef(false)

  const start = (): void => {
    done.current = false
    setText(raw)
  }
  const save = async (): Promise<void> => {
    if (done.current || text === null) return
    done.current = true
    const value = text.trim()
    setText(null)
    if (value === raw.trim()) return
    const n = vault.notes.get(path)
    if (!n) return
    const fm = { ...n.fm }
    if (value) fm[field] = value
    else delete fm[field]
    try {
      await vault.save(path, fm, n.body)
      onSaved(path, field)
    } catch (e) {
      dialogs.toast(`Data non salvata: ${(e as Error).message}`)
    }
  }

  if (text === null)
    return (
      <button type="button" className="date-edit" title={`${raw || 'nessuna data'} — clic per correggere`} aria-label={`${label}: ${raw || 'nessuna data'}. Modifica`} onClick={start}>
        {children}
      </button>
    )

  const parsed = text.trim() ? parseDate(text, cal) : undefined
  const hint = !text.trim()
    ? 'vuoto: la data verrà tolta'
    : !parsed
      ? 'data non compresa'
      : parsed.ongoing
        ? 'in corso'
        : formatDate(parsed, cal, { eraName: true })
  return (
    <span className="date-editor">
      <input
        autoFocus
        aria-label={label}
        value={text}
        placeholder="es. 12 Gero 1441 Era 4"
        onChange={(e) => setText(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            void save()
          } else if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            done.current = true
            setText(null)
          }
        }}
        onBlur={() => void save()}
      />
      <small className={'date-hint' + (text.trim() && !parsed ? ' bad' : '')}>{hint}</small>
    </span>
  )
}

function EraRange({ cal, era }: { cal: Calendar; era: number | undefined }): React.JSX.Element | null {
  const e = eraOf(cal, era)
  if (!e || (e.inizio === undefined && e.fine === undefined)) return null
  return (
    <small>
      {' '}
      anni {e.inizio ?? 0}–{e.fine ?? '…'}
    </small>
  )
}

function countByEra(items: TimelineItem[]): Map<number | undefined, number> {
  const m = new Map<number | undefined, number>()
  for (const i of items) m.set(i.date.era, (m.get(i.date.era) ?? 0) + 1)
  return m
}

/** Barra con le ere, larghe in proporzione (radice quadrata) alla loro durata; clic per andarci. */
function EraBand({ cal, counts }: { cal: Calendar; counts: Map<number | undefined, number> }): React.JSX.Element {
  const known = cal.ere.map((e) => (e.fine !== undefined ? e.fine - (e.inizio ?? 0) + 1 : undefined))
  const avg = known.filter((x): x is number => !!x).reduce((a, b) => a + b, 0) / Math.max(known.filter(Boolean).length, 1) || 100
  return (
    <nav className="era-band" aria-label="Ere">
      {cal.ere.map((e, i) => {
        const len = known[i] ?? avg
        const n = counts.get(e.numero) ?? 0
        return (
          <button
            key={e.numero}
            type="button"
            className={'era-chip' + (n ? '' : ' empty')}
            style={{ flexGrow: Math.sqrt(len) }}
            title={`${eraLabel(cal, e.numero)}${known[i] ? ` · ${known[i]} anni` : ''} · ${n} voci`}
            onClick={() => document.getElementById(`era-${e.numero}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            <b>{e.numero}</b>
            {e.nome && <span>{e.nome}</span>}
            {n > 0 && <small>{n}</small>}
          </button>
        )
      })}
    </nav>
  )
}
