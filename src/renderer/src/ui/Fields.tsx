// Modulo dei campi di una scheda (frontmatter), generato dallo schema del tipo.

import { useId, useState } from 'react'
import { FieldDef, SYSTEM_KEYS, TypeDef, fieldsOf } from '@shared/schema'
import { parseWikiLink } from '@shared/links'
import { Frontmatter } from '@shared/note'
import { vault } from '../store'
import { useCalendar } from '../calendarStore'
import { formatDate, parseDate, yearsBetween } from '@shared/calendar'
import { DATE_PAIRS } from '@shared/timeline'

interface Props {
  type?: TypeDef
  fm: Frontmatter
  onChange: (fm: Frontmatter) => void
  onOpenLink: (target: string, newTab: boolean) => void
}

interface Hint {
  text: string
  bad?: boolean
}

const asList = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => String(x)) : v == null || v === '' ? [] : [String(v)]

export function Fields({ type, fm, onChange, onOpenLink }: Props): React.JSX.Element {
  const defs = fieldsOf(type)
  const known = new Set([...defs.map((d) => d.key), ...SYSTEM_KEYS])
  const extra = Object.keys(fm).filter((k) => !known.has(k))
  const set = (key: string, v: unknown): void => onChange({ ...fm, [key]: v })
  const cal = useCalendar()

  /** Come è stata capita una data, ed età o durata per i campi di fine. */
  const dateHint = (d: FieldDef): Hint | undefined => {
    if (d.kind !== "date") return undefined
    const raw = fm[d.key]
    if (raw == null || raw === "") return undefined
    const parsed = parseDate(raw, cal)
    if (!parsed) return { text: "data non compresa: non comparirà nella linea del tempo", bad: true }
    let text = parsed.ongoing ? "in corso" : formatDate(parsed, cal, { eraName: true })
    const pair = type ? DATE_PAIRS[type.id] : undefined
    if (pair && pair.end === d.key) {
      const start = parseDate(fm[pair.start], cal)
      const y = start && yearsBetween(start, parsed, cal)
      if (y !== undefined && y !== null) text += type!.id === "personaggi" ? ` · età alla morte: ${y} anni` : ` · durata ${y} anni`
    }
    return { text }
  }

  const [showAll, setShowAll] = useState(false)
  const filled = (d: FieldDef): boolean => {
    const v = fm[d.key]
    return !(v == null || v === '' || v === false || (Array.isArray(v) && !v.length))
  }
  // i campi comuni vuoti si nascondono, per non affollare la scheda
  const common = new Set(['ordine', 'categoria', 'finito', 'minore', 'morto', 'colore', 'sfondo'])
  const visible = defs.filter((d) => showAll || !common.has(d.key) || filled(d))
  const hidden = defs.length - visible.length

  return (
    <div className="fields">
      {visible.map((d) => (
        <Field key={d.key} def={d} value={fm[d.key]} onChange={(v) => set(d.key, v)} onOpenLink={onOpenLink} hint={dateHint(d)} />
      ))}
      {extra.map((k) => (
        <Field
          key={k}
          def={guessDef(k, fm[k])}
          value={fm[k]}
          onChange={(v) => set(k, v)}
          onOpenLink={onOpenLink}
          extra
        />
      ))}
      {(hidden > 0 || showAll) && (
        <button type="button" className="link-button" onClick={() => setShowAll(!showAll)}>
          {showAll ? 'Nascondi i campi vuoti' : `Altri campi (${hidden})…`}
        </button>
      )}
    </div>
  )
}

/** Campo non previsto dallo schema: lo si mostra nel modo più ragionevole. */
function guessDef(key: string, v: unknown): FieldDef {
  if (typeof v === 'boolean') return { key, label: key, kind: 'bool' }
  if (typeof v === 'number') return { key, label: key, kind: 'number' }
  const list = asList(v)
  if (list.length && list.every((x) => parseWikiLink(x))) return { key, label: key, kind: 'relation' }
  if (Array.isArray(v)) return { key, label: key, kind: 'list' }
  return { key, label: key, kind: 'text' }
}

function Field({
  def,
  value,
  onChange,
  onOpenLink,
  extra,
  hint
}: {
  def: FieldDef
  value: unknown
  onChange: (v: unknown) => void
  onOpenLink: (target: string, newTab: boolean) => void
  extra?: boolean
  hint?: Hint
}): React.JSX.Element {
  const id = useId()
  const label = (
    <label htmlFor={id} className={'field-label' + (extra ? ' extra' : '')} title={extra ? 'Campo non previsto dal tipo' : undefined}>
      {def.label}
    </label>
  )
  switch (def.kind) {
    case 'bool':
      return (
        <div className="field field-bool">
          <input id={id} type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} />
          {label}
        </div>
      )
    case 'number':
      return (
        <div className="field">
          {label}
          <input
            id={id}
            type="number"
            value={typeof value === 'number' || typeof value === 'string' ? String(value) : ''}
            onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))}
          />
        </div>
      )
    case 'list':
    case 'multi':
      return (
        <div className="field">
          {label}
          <Chips id={id} values={asList(value)} onChange={onChange} options={def.options} />
        </div>
      )
    case 'relation':
      return (
        <div className="field">
          {label}
          <Relation id={id} def={def} value={value} onChange={onChange} onOpenLink={onOpenLink} />
        </div>
      )
    default: {
      const listId = def.options ? `${id}-opts` : undefined
      return (
        <div className="field">
          {label}
          <input
            id={id}
            list={listId}
            value={typeof value === 'string' || typeof value === 'number' ? String(value) : value == null ? '' : JSON.stringify(value)}
            placeholder={def.kind === 'date' ? 'es. Anno 1441, Era 4' : undefined}
            onChange={(e) => onChange(e.target.value)}
          />
          {hint && <span className={"date-hint" + (hint.bad ? " bad" : "")}>{hint.text}</span>}
          {def.options && (
            <datalist id={listId}>
              {def.options.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          )}
        </div>
      )
    }
  }
}

function Chips({
  id,
  values,
  onChange,
  options,
  render,
  placeholder
}: {
  id: string
  values: string[]
  onChange: (v: string[]) => void
  options?: string[]
  render?: (v: string) => React.ReactNode
  placeholder?: string
}): React.JSX.Element {
  const [text, setText] = useState('')
  const listId = options ? `${id}-opts` : undefined
  const add = (raw: string): void => {
    const v = raw.trim()
    if (v && !values.includes(v)) onChange([...values, v])
    setText('')
  }
  return (
    <div className="chips">
      {values.map((v, i) => (
        <span key={v + i} className="chip">
          {render ? render(v) : v}
          <button
            type="button"
            className="chip-x"
            aria-label={`Togli ${v}`}
            onClick={() => onChange(values.filter((_, j) => j !== i))}
          >
            ×
          </button>
        </span>
      ))}
      <input
        id={id}
        list={listId}
        value={text}
        placeholder={placeholder ?? 'Aggiungi…'}
        onChange={(e) => {
          const v = e.target.value
          // scelta da un elenco: si aggiunge subito
          if (options?.includes(v)) add(v)
          else setText(v)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add(text)
          } else if (e.key === 'Backspace' && !text && values.length) onChange(values.slice(0, -1))
        }}
        onBlur={() => text && add(text)}
      />
      {options && (
        <datalist id={listId}>
          {options.filter((o) => !values.includes(o)).map((o) => (
            <option key={o} value={o} />
          ))}
        </datalist>
      )}
    </div>
  )
}

function Relation({
  id,
  def,
  value,
  onChange,
  onOpenLink
}: {
  id: string
  def: FieldDef
  value: unknown
  onChange: (v: unknown) => void
  onOpenLink: (target: string, newTab: boolean) => void
}): React.JSX.Element {
  const values = asList(value)
  // proposte: schede del tipo collegato (o tutte), con il testo di collegamento più corto
  const candidates = [...vault.notes.values()]
    .filter((n) => !def.target || n.type?.id === def.target)
    .map((n) => vault.linkTextFor(n.path))
    .sort((a, b) => a.localeCompare(b, 'it'))
  const toLink = (name: string): string => {
    const l = parseWikiLink(name)
    return l ? name : `[[${name.replace(/[[\]]/g, '')}]]`
  }
  const set = (list: string[]): void => {
    const links = list.map(toLink)
    onChange(def.single ? (links[links.length - 1] ?? '') : links)
  }
  return (
    <Chips
      id={id}
      values={values}
      options={candidates}
      placeholder={def.single && values.length ? 'Sostituisci…' : 'Collega…'}
      onChange={set}
      render={(v) => {
        const l = parseWikiLink(v)
        if (!l) return v
        const exists = !!vault.resolve(l.target)
        return (
          <a
            href="#"
            className={'wikilink' + (exists ? '' : ' missing')}
            title={exists ? l.target : `${l.target} (scheda inesistente)`}
            onClick={(e) => {
              e.preventDefault()
              onOpenLink(l.target, e.ctrlKey || e.metaKey)
            }}
          >
            {l.alias || l.target}
          </a>
        )
      }}
    />
  )
}
