import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, Month, eraLabel, eraOf, formatDate, monthsFor, parseDate, withEra } from '@shared/calendar'
import { useDialogs } from './dialogs'
import { DATE_PAIRS, TimelineItem, buildTimeline, groupByEra } from '@shared/timeline'
import { TYPE_BY_ID } from '@shared/schema'
import { fold } from '@shared/search'
import { type Note, vault, useVault } from '../store'
import { currentEraNotes, saveCalendar, useCalendar } from '../calendarStore'
import { ERA_KEY, type EraNote, eraNumberOf, eraTitle } from '@shared/ere'
import { DRAG_TYPE, type DragItem, droppedItem } from './drag'
import { baseName } from '@shared/links'
import { inLibri } from '../libri'
import { DatesDialog } from './DatesDialog'
import { getPref, setPref } from '../worldPrefs'

const toNum = (s: string): number | undefined => (s.trim() === '' || !Number.isFinite(Number(s)) ? undefined : Number(s))

export const TIMELINE_TAB = '::linea-del-tempo'


// ---- portare in vista un'era (dalla sua pagina in Eventi) ----

let wantedEra: number | null = null
const revealListeners = new Set<() => void>()

/** Chiede alla linea del tempo (già aperta o che si sta per aprire) di scorrere fino a un'era. */
export function revealEra(numero: number): void {
  wantedEra = numero
  revealListeners.forEach((fn) => fn())
}

export function TimelineView({ onOpen }: { onOpen: (path: string, newTab: boolean) => void }): React.JSX.Element {
  const version = useVault()
  const cal = useCalendar()
  // tipi nascosti (così un tipo che compare per la prima volta si vede subito)
  const [hidden, setHidden] = useState<Set<string>>(() => {
    const saved = getPref('lineaTempoNascosti')
    return new Set(Array.isArray(saved) ? saved.filter((x): x is string => typeof x === 'string') : [])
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

  useEffect(() => {
    const go = (): void => {
      if (wantedEra === null) return
      const id = `era-${wantedEra}`
      wantedEra = null
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    }
    go()
    revealListeners.add(go)
    return () => void revealListeners.delete(go)
  }, [])

  const toggle = (t: string): void =>
    setHidden((s) => {
      const n = new Set(s)
      if (n.has(t)) n.delete(t)
      else n.add(t)
      setPref('lineaTempoNascosti', [...n])
      return n
    })

  const all = useMemo(
    () =>
      buildTimeline(
        [...vault.notes.values()].map((n) => ({ path: n.path, title: n.title, type: n.type?.id, fm: n.fm })),
        cal
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [version, cal]
  )
  // filtri solo per i tipi che hanno almeno una data
  const present = Object.keys(DATE_PAIRS).filter((t) => all.items.some((i) => i.type === t))
  const visible = (t?: string): boolean => !hidden.has(t ?? '')
  const timeline = {
    items: all.items.filter((i) => visible(i.type)),
    undated: all.undated.filter((u) => visible(u.type)),
    unreadable: all.unreadable.filter((u) => visible(u.type))
  }
  const f = fold(filter.trim())
  const items = f ? timeline.items.filter((i) => fold(i.title).includes(f)) : timeline.items
  const groups = groupByEra(items)
  // tutte le ere del calendario, anche vuote, più quelle usate dalle date ma non ancora descritte
  const byEra = new Map(groups.map((g) => [g.era, g.items]))
  const eraNums = [...new Set([...cal.ere.map((e) => e.numero), ...groups.map((g) => g.era).filter((n): n is number => n !== undefined)])].sort(
    (a, b) => a - b
  )
  const sections: { era: number | undefined; items: TimelineItem[] }[] = [
    ...(byEra.has(undefined) ? [{ era: undefined, items: byEra.get(undefined)! }] : []),
    ...eraNums.map((n) => ({ era: n, items: byEra.get(n) ?? [] }))
  ]

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const eraPages = useMemo(currentEraNotes, [version])

  const dialogs = useDialogs()
  /** Scheda trascinata dall'elenco e rilasciata su un'era: si chiedono le sue date. */
  const [dropped, setDropped] = useState<{ path: string; era: number | undefined } | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const dropProps = (key: string, era: number | undefined): React.HTMLAttributes<HTMLElement> => ({
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
      e.preventDefault()
      e.dataTransfer.dropEffect = 'link'
      if (over !== key) setOver(key)
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === key ? null : o))
    },
    onDrop: (e) => {
      setOver(null)
      const item = droppedItem(e.dataTransfer)
      if (!item) return
      e.preventDefault()
      void datedNoteOf(item).then(
        (path) => {
          const n = path ? vault.notes.get(path) : undefined
          if (!n) return dialogs.toast(`«${baseName(item.path)}» è una cartella: nella linea del tempo vanno le schede e i libri.`)
          accept(n, era)
        },
        (err: Error) => dialogs.toast(err.message)
      )
    }
  })
  const accept = (n: Note, era: number | undefined): void => {
    if (eraNumberOf(n.fm) !== undefined) return dialogs.toast(`«${n.title}» è la pagina di un'era: è già nella linea del tempo.`)
    if (!n.type || !DATE_PAIRS[n.type.id])
      return dialogs.toast(
        `«${n.title}» non ha date: nella linea del tempo vanno ${Object.keys(DATE_PAIRS)
          .map((t) => TYPE_BY_ID.get(t)?.plural.toLowerCase())
          .join(', ')}.`
      )
    setDropped({ path: n.path, era })
  }
  const droppedNote = dropped ? vault.notes.get(dropped.path) : undefined

  const save = (c: Calendar): void => {
    saveCalendar(c).catch((e) => dialogs.toast(`Calendario non salvato: ${(e as Error).message}`))
  }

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
          {present.map((t) => {
            const def = TYPE_BY_ID.get(t)
            return (
              <label key={t} className={'toggle' + (visible(t) ? ' on' : '')}>
                <input type="checkbox" checked={visible(t)} onChange={() => toggle(t)} />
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
          <label className="era-default">
            Date senza era:{' '}
            <select value={cal.eraPredefinita ?? ''} onChange={(e) => save({ ...cal, eraPredefinita: toNum(e.target.value) })}>
              <option value="">restano senza era</option>
              {cal.ere.map((e) => (
                <option key={e.numero} value={e.numero}>
                  {eraLabel(cal, e.numero)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      {cal.ere.length > 0 && <EraBand cal={cal} counts={countByEra(items)} />}

      {sections.length === 0 && (
        <div className={'era-drop' + (over === 'vuota' ? ' drop-over' : '')} {...dropProps('vuota', undefined)}>
          Trascina qui una scheda dall'elenco per darle le date.
        </div>
      )}

      {droppedNote && dropped && (
        <DatesDialog note={droppedNote} era={dropped.era} cal={cal} onClose={() => setDropped(null)} onSaved={onSaved} />
      )}

      {groups.length === 0 && (
        <p className="empty-note">
          Nessuna data trovata. Le date si leggono dai campi Inizio e Fine degli eventi, Nascita e Morte dei personaggi,
          Fondazione e Fine dei luoghi. Si possono scrivere come «Anno 1441, Era 4», «12 Gero 1441 Era 4» o «1441 E4».
        </p>
      )}

      {sections.map((s) => (
        <section
          key={s.era ?? 'nessuna'}
          className={'era' + (over === `era-${s.era}` ? ' drop-over' : '')}
          id={s.era !== undefined ? `era-${s.era}` : 'era-nessuna'}
          {...dropProps(`era-${s.era}`, s.era)}
        >
          {s.era === undefined ? (
            <h2 className="era-title">{eraLabel(cal, undefined)}</h2>
          ) : (
            <EraHead cal={cal} numero={s.era} count={s.items.length} save={save} page={eraPages.get(s.era)} onOpen={onOpen} />
          )}
          {s.items.length > 0 ? (
            <ol className="events">
              {s.items.map((it, i) => (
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
          ) : (
            <p className="era-empty">Nessuna voce in quest'era.</p>
          )}
        </section>
      ))}

      <button
        type="button"
        className="era-add"
        onClick={() => {
          const next = Math.max(0, ...sections.map((s) => s.era ?? 0)) + 1
          const prev = eraOf(cal, next - 1)
          save(withEra(cal, next, { nome: '', inizio: prev?.fine !== undefined ? prev.fine + 1 : 0 }))
        }}
      >
        + Aggiungi un'era
      </button>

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

/**
 * La scheda da mettere nella linea del tempo per ciò che si è trascinato. Una cartella vale per la sua nota
 * cartella: un libro (o atto, capitolo) di Mondo › Libri la riceve se non l'ha ancora. Null: cartella e basta.
 */
export async function datedNoteOf(item: DragItem): Promise<string | null> {
  if (item.kind === 'note') return item.path
  const own = `${item.path}/${baseName(item.path)}.md`
  if (vault.notes.has(own)) return own
  if (!inLibri(item.path)) return null
  return vault.createNote(item.path, baseName(item.path), undefined, { body: '' })
}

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

/** Intestazione di un'era, con nome, anni e mesi modificabili sul posto. */
function EraHead({
  cal,
  numero,
  count,
  save,
  page,
  onOpen
}: {
  cal: Calendar
  numero: number
  count: number
  save: (c: Calendar) => void
  /** La scheda dell'era in Eventi/Ere. */
  page?: EraNote
  onOpen: (path: string, newTab: boolean) => void
}): React.JSX.Element {
  const dialogs = useDialogs()
  const era = eraOf(cal, numero)
  const len = era?.fine !== undefined ? era.fine - (era.inizio ?? 0) + 1 : undefined
  const note = page ? vault.notes.get(page.path) : undefined
  const written = !!note?.body.trim()

  /** Il nome dell'era è il titolo della sua scheda: si rinomina quella, e il calendario la segue. */
  const rename = async (nome: string): Promise<void> => {
    if (!page) return save(withEra(cal, numero, { nome }))
    try {
      await vault.renameNote(page.path, eraTitle({ numero, nome }))
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  const remove = async (): Promise<void> => {
    const ok = await dialogs.confirm(
      `Togliere l'era ${numero}?`,
      `Si tolgono dal calendario il nome, gli anni e i mesi dell'era. Le date scritte nelle schede non cambiano${count ? ` (${count} voci restano in «Era ${numero}»)` : ''}.` +
        (note
          ? written
            ? ` La sua scheda «${note.title}» resta in Eventi come evento normale.`
            : ` La sua scheda vuota «${note.title}» va nel cestino.`
          : ''),
      'Togli',
      true
    )
    if (!ok) return
    try {
      // prima la scheda, poi il calendario: altrimenti la scheda rimetterebbe l'era
      if (note && written) {
        const fm = { ...note.fm }
        delete fm[ERA_KEY]
        await vault.save(note.path, fm, note.body)
      } else if (note) await vault.trash(note.path)
    } catch (e) {
      return dialogs.toast((e as Error).message)
    }
    save({ ...cal, ere: cal.ere.filter((e) => e.numero !== numero), eraPredefinita: cal.eraPredefinita === numero ? undefined : cal.eraPredefinita })
  }
  return (
    <header className="era-head">
      <h2 className="era-title">
        <span className="era-num">Era {numero}</span>
        <Inline value={era?.nome} placeholder="dai un nome a quest'era" label={`Nome dell'era ${numero}`} onCommit={(v) => void rename(v)} />
      </h2>
      <div className="era-meta">
        <span>
          anni{' '}
          <Inline numeric value={era?.inizio} placeholder="0" label={`Primo anno dell'era ${numero}`} onCommit={(v) => save(withEra(cal, numero, { inizio: toNum(v) }))} />
          {' – '}
          <Inline numeric value={era?.fine} placeholder="in corso" label={`Ultimo anno dell'era ${numero}`} onCommit={(v) => save(withEra(cal, numero, { fine: toNum(v) }))} />
          {len !== undefined && len > 0 && <span className="era-len"> · {len} anni</span>}
        </span>
        {page && (
          <button type="button" className="link-button era-page" title="La scheda dell'era in Eventi (Ctrl+clic: accanto)" onClick={(e) => onOpen(page.path, e.ctrlKey || e.metaKey)}>
            📄 apri la pagina dell'era
          </button>
        )}
        {era && (
          <button type="button" className="link-button era-remove" onClick={remove}>
            togli l'era
          </button>
        )}
      </div>
      <Months cal={cal} numero={numero} save={save} />
    </header>
  )
}

/** Mesi dell'era. Se l'era usa quelli comuni, la prima modifica le dà una copia tutta sua. */
function Months({ cal, numero, save }: { cal: Calendar; numero: number; save: (c: Calendar) => void }): React.JSX.Element {
  const own = eraOf(cal, numero)?.mesi
  const list = monthsFor(cal, numero)
  const common = !own?.length && list.length > 0
  const setList = (mesi: Month[]): void => save(withEra(cal, numero, { mesi }))
  const setMonth = (i: number, patch: Partial<Month>): void => setList(list.map((m, j) => (j === i ? { ...m, ...patch } : m)))
  return (
    <div className="era-months">
      <span className="era-months-label" title={common ? 'Mesi comuni a tutte le ere che non hanno i propri' : undefined}>
        Mesi{common ? ' (comuni)' : ''}
      </span>
      {list.map((m, i) => (
        <span key={i} className="month">
          <span className="month-n">{i + 1}</span>
          <Inline
            value={m.nome}
            placeholder="nome"
            label={`Nome del mese ${i + 1}`}
            onCommit={(v) => (v ? setMonth(i, { nome: v }) : setList(list.filter((_, j) => j !== i)))}
          />
          <Inline
            numeric
            value={m.giorni}
            placeholder="30"
            suffix=" g"
            label={`Giorni di ${m.nome}`}
            onCommit={(v) => setMonth(i, { giorni: toNum(v) ?? m.giorni })}
          />
          <button type="button" className="chip-x" aria-label={`Togli il mese ${m.nome}`} onClick={() => setList(list.filter((_, j) => j !== i))}>
            ×
          </button>
        </span>
      ))}
      <AddMonths onAdd={(names) => setList([...list, ...names.map((nome) => ({ nome, giorni: list[list.length - 1]?.giorni ?? 30 }))])} />
    </div>
  )
}

/** "+ mese": si scrive un nome (o più, separati da virgola) e Invio; resta aperto per il successivo. */
function AddMonths({ onAdd }: { onAdd: (names: string[]) => void }): React.JSX.Element {
  const [text, setText] = useState<string | null>(null)
  const add = (): void => {
    const names = (text ?? '')
      .split(/[,;]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (names.length) onAdd(names)
    setText('')
  }
  if (text === null)
    return (
      <button type="button" className="month-add" onClick={() => setText('')}>
        + mese
      </button>
    )
  return (
    <input
      autoFocus
      className="month-input"
      aria-label="Nuovo mese (più nomi separati da virgola)"
      placeholder="nome del mese, Invio"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          add()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          setText(null)
        }
      }}
      onBlur={() => {
        if (text.trim()) add()
        setText(null)
      }}
    />
  )
}

/** Testo che diventa un campo al clic: Invio o clic fuori salva, Esc annulla. */
function Inline({
  value,
  placeholder,
  label,
  numeric,
  suffix,
  onCommit
}: {
  value: string | number | undefined
  placeholder: string
  label: string
  numeric?: boolean
  suffix?: string
  onCommit: (v: string) => void
}): React.JSX.Element {
  const [text, setText] = useState<string | null>(null)
  const done = useRef(false)
  const shown = value === undefined || value === '' ? undefined : String(value)
  if (text === null)
    return (
      <button
        type="button"
        className={'inline-edit' + (shown ? '' : ' empty')}
        aria-label={`${label}: ${shown ?? 'vuoto'}. Modifica`}
        onClick={() => {
          done.current = false
          setText(shown ?? '')
        }}
      >
        {shown !== undefined ? shown + (suffix ?? '') : placeholder}
      </button>
    )
  const commit = (): void => {
    if (done.current) return
    done.current = true
    const v = text.trim()
    setText(null)
    if (v !== (shown ?? '')) onCommit(v)
  }
  return (
    <input
      autoFocus
      className="inline-input"
      inputMode={numeric ? 'numeric' : undefined}
      size={Math.max(text.length, placeholder.length, numeric ? 4 : 8) + 1}
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit()
        } else if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          done.current = true
          setText(null)
        }
      }}
      onBlur={commit}
    />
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
