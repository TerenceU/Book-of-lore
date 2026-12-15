// Dizionario di una lingua: tabella modificabile, importazione ed esportazione, vocabolario di base.
import { Fragment, useEffect, useId, useMemo, useRef, useState } from 'react'
import type { Voce } from '@shared/lingue/lingua'
import { leggiLingua, scriviLingua, type Lingua } from '@shared/lingue/lingua'
import {
  CAMPI_VOCE,
  indovinaMappa,
  leggiTabella,
  righeInVoci,
  unisciVoci,
  vociInCsv,
  type Mappa,
  type Tabella
} from '@shared/lingue/importa'
import { generaVoce, paroleUsate, vocabolarioDiBase } from '@shared/lingue/generatore'
import { idMadre, preparaMadre, strumentiPer } from '../../lingue/strumenti'
import { togliAccenti } from '@shared/lingue/trascrivi'
import { Modal, useDialogs } from '../dialogs'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'
import { vociInXlsx } from '@shared/lingue/excel'
import { sceltaDaViaggio, viaggioVoce } from '@shared/lingue/viaggio'
import type { Motore, SceltaVoce } from '@shared/lingue/fusione'
import type { Vocabolario } from '@shared/lingue/generatore'
import { ViaggioParola, type ChiaveTappa } from './ViaggioParola'

/** In Excel le voci in ordine alfabetico d'italiano. */
const ordinaPerItaliano = (voci: Voce[]): Voce[] => [...voci].sort((a, b) => a.it.localeCompare(b.it, 'it', { sensitivity: 'base' }))
import type { Contesto } from './LinguaView'

const PAGINA = 200
const cerca = (s: string): string => togliAccenti(s.toLowerCase())

export function LinguaDizionario({
  ctx,
  evidenzia,
  nuova,
  onFatto,
  onForgia
}: {
  ctx: Contesto
  evidenzia: number | null
  /** Parola italiana per cui aprire una voce nuova (lingue manuali). */
  nuova: string | null
  onFatto: () => void
  onForgia: (it: string) => void
}): React.JSX.Element {
  const { lingua, s, voc } = ctx
  const dialogs = useDialogs()
  const auto = lingua.modo === 'automatica'
  const [q, setQ] = useState('')
  const [campo, setCampo] = useState('')
  const [quante, setQuante] = useState(PAGINA)
  const [importa, setImporta] = useState<{ nome: string; testo: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const tabRef = useRef<HTMLTableSectionElement>(null)
  const daFocus = useRef<number | null>(null)
  /** Voci selezionate (indici nel dizionario) e l'ultima cliccata, per selezionare un intervallo con Maiusc. */
  const [sel, setSel] = useState<Set<number>>(new Set())
  const ultimoClic = useRef<number | null>(null)
  useEffect(() => setSel(new Set()), [lingua.voci.length])
  /** Righe aperte con la freccetta: sotto si vede il viaggio della parola. */
  const [aperte, setAperte] = useState<Set<number>>(new Set())
  useEffect(() => setAperte(new Set()), [lingua.voci.length])
  const apriChiudi = (i: number): void => {
    const n = new Set(aperte)
    n.has(i) ? n.delete(i) : n.add(i)
    setAperte(n)
  }

  const campi = useMemo(() => [...new Set(lingua.voci.map((v) => v.campo).filter((x): x is string => !!x))].sort(), [lingua.voci])
  const righe = useMemo(() => {
    const k = cerca(q.trim())
    return lingua.voci
      .map((v, i) => ({ v, i }))
      .filter(
        ({ v }) => (!campo || v.campo === campo) && (!k || cerca(`${v.it} ${v.parola} ${v.origine ?? ''} ${v.note ?? ''}`).includes(k))
      )
  }, [lingua.voci, q, campo])

  /** La riga della parola che si sta scrivendo: lì si vede la forma grezza, così le regole non la cambiano sotto le dita. */
  const [inModifica, setInModifica] = useState<number | null>(null)
  const cambia = (i: number, patch: Partial<Voce>): void => {
    const voci = [...lingua.voci]
    voci[i] = { ...voci[i], ...patch }
    ctx.salva({ ...lingua, voci })
  }
  const aggiungiVoce = (it = ''): void => {
    setQ('')
    setCampo('')
    daFocus.current = 0
    ctx.salva({ ...lingua, voci: [{ it, parola: '' }, ...lingua.voci] })
  }

  // dalla traduzione: una voce da mostrare, o una parola nuova da scrivere
  useEffect(() => {
    if (evidenzia !== null) {
      setQ('')
      setCampo('')
      daFocus.current = evidenzia
      onFatto()
    } else if (nuova) {
      aggiungiVoce(nuova)
      onFatto()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [evidenzia, nuova])

  useEffect(() => {
    const i = daFocus.current
    if (i === null) return
    const pos = righe.findIndex((r) => r.i === i)
    if (pos >= quante) {
      setQuante(pos + 1)
      return
    }
    daFocus.current = null
    const tr = tabRef.current?.querySelector<HTMLTableRowElement>(`tr[data-i="${i}"]`)
    if (!tr) return
    tr.scrollIntoView({ block: 'center' })
    tr.classList.add('evidenzia')
    window.setTimeout(() => tr.classList.remove('evidenzia'), 2000)
    tr.querySelector<HTMLInputElement>(lingua.voci[i]?.it ? 'input[data-campo="parola"]' : 'input')?.focus()
  })

  const scambia = (i: number): void => {
    const v = lingua.voci[i]
    if (!v.alt?.length) return
    const usate = new Set(lingua.voci.filter((_, j) => j !== i).map((x) => cerca(x.parola)))
    const alt = [...v.alt]
    let cur = { parola: v.parola, origine: v.origine ?? '' }
    for (let n = 0; n < alt.length; n++) {
      const a = alt.shift()!
      alt.push(cur)
      cur = a
      if (!usate.has(cerca(a.parola))) {
        cambia(i, { parola: a.parola, grezza: undefined, origine: a.origine, alt, scelta: undefined })
        ctx.toast(`${v.it.split('|')[0]} → ${a.parola}`)
        return
      }
    }
    ctx.toast('Tutte le alternative sono già usate da altre parole')
  }

  const elimina = (i: number): void => {
    const v = lingua.voci[i]
    ctx.salva({ ...lingua, voci: lingua.voci.filter((_, j) => j !== i) })
    ctx.toast(`Eliminata: ${v.parola || v.it}`)
  }

  const scegli = (i: number, on: boolean, shift: boolean): void => {
    const n = new Set(sel)
    const da = ultimoClic.current
    if (shift && da !== null) {
      // tutte le righe visibili tra l'ultima cliccata e questa
      const a = righe.findIndex((r) => r.i === da)
      const b = righe.findIndex((r) => r.i === i)
      if (a >= 0 && b >= 0) for (const r of righe.slice(Math.min(a, b), Math.max(a, b) + 1)) on ? n.add(r.i) : n.delete(r.i)
    } else on ? n.add(i) : n.delete(i)
    ultimoClic.current = i
    setSel(n)
  }
  const tutteScelte = righe.length > 0 && righe.every((r) => sel.has(r.i))

  const eliminaScelte = async (): Promise<void> => {
    if (!sel.size) return
    const ok = await dialogs.confirm('Eliminare le parole?', `Elimini ${sel.size} parole dal dizionario.`, 'Elimina', true)
    if (!ok) return
    const n = sel.size
    ctx.salva({ ...lingua, voci: lingua.voci.filter((_, j) => !sel.has(j)) })
    ctx.toast(`Eliminate ${n} parole`)
  }

  /** Rifà le parole selezionate con le regole di adesso (dalle stesse parole vere, se la voce le ricorda). */
  const rigeneraScelte = (): void => {
    if (!s.motore || !voc || !sel.size) return
    const voci = [...lingua.voci]
    const usate = paroleUsate(
      voci.filter((_, j) => !sel.has(j)),
      s.riservate
    )
    let cambiate = 0
    const fallite: string[] = []
    for (const i of [...sel].sort((a, b) => a - b)) {
      const v = voci[i]
      const nuova = rifaiVoce(v, s.motore, voc, usate)
      if (!nuova) {
        fallite.push(v.it.split('|')[0].trim())
        usate.add(v.parola.toLowerCase())
        continue
      }
      if ((nuova.grezza ?? nuova.parola) !== (v.grezza ?? v.parola)) cambiate++
      voci[i] = nuova
      usate.add(nuova.parola.toLowerCase())
    }
    ctx.salva({ ...lingua, voci })
    ctx.toast(
      [
        `Rigenerate ${sel.size - fallite.length} parole (${cambiate} cambiate)`,
        fallite.length ? `non trovo il significato di: ${fallite.join(', ')}` : ''
      ]
        .filter(Boolean)
        .join(' · ')
    )
  }

  /** Rifà una parola sola (dal viaggio aperto); `automatica`: dimentica le scelte fatte a mano. */
  const rifaiUna = (i: number, automatica = false): void => {
    if (!s.motore || !voc) return
    const v = automatica ? { ...lingua.voci[i], scelta: undefined } : lingua.voci[i]
    const usate = paroleUsate(
      lingua.voci.filter((_, j) => j !== i),
      s.riservate
    )
    const nuova = rifaiVoce(v, s.motore, voc, usate)
    if (!nuova) return ctx.toast(`Non trovo il significato di «${v.it.split('|')[0]}»`)
    cambia(i, nuova)
    ctx.toast((nuova.grezza ?? nuova.parola) === (v.grezza ?? v.parola) ? 'Con le regole di adesso nasce uguale' : `${v.parola} → rifatta`)
  }

  /** Usa un'alternativa della voce: la parola di adesso prende il suo posto fra le alternative. */
  const usaAlternativa = (i: number, k: number): void => {
    const v = lingua.voci[i]
    const a = v.alt?.[k]
    if (!a) return
    const alt = [...v.alt!]
    alt.splice(k, 1, { parola: v.grezza ?? v.parola, origine: v.origine ?? '' })
    cambia(i, { parola: a.parola, grezza: undefined, origine: a.origine, alt, scelta: undefined })
  }

  /** Per ogni voce selezionata, la prima fusione alternativa non ancora usata. */
  const altraScelte = (): void => {
    const voci = [...lingua.voci]
    const usate = new Set(voci.map((x) => cerca(x.parola)))
    let n = 0
    for (const i of sel) {
      const v = voci[i]
      if (!v.alt?.length) continue
      const alt = [...v.alt]
      let cur = { parola: v.parola, origine: v.origine ?? '' }
      for (let k = 0; k < alt.length; k++) {
        const a = alt.shift()!
        alt.push(cur)
        cur = a
        if (!usate.has(cerca(a.parola))) {
          usate.delete(cerca(v.parola))
          usate.add(cerca(a.parola))
          voci[i] = { ...v, parola: a.parola, grezza: undefined, origine: a.origine, alt, scelta: undefined }
          n++
          break
        }
      }
    }
    ctx.salva({ ...lingua, voci })
    ctx.toast(n ? `Cambiate ${n} parole` : 'Nessuna alternativa libera per le parole selezionate')
  }

  const base = async (): Promise<void> => {
    if (!s.motore || !voc) return
    const ok = await dialogs.confirm(
      'Creare il vocabolario di base?',
      'Aggiunge parole grammaticali, numeri e circa mille parole comuni, generate con le regole di questa lingua. Le parole che ci sono già restano come sono.',
      'Crea'
    )
    if (!ok) return
    // lingua figlia: il vocabolario di base nasce prima nella madre
    const sf = idMadre(lingua) && (await preparaMadre(lingua, 'base', ctx.toast)) ? strumentiPer(lingua) : s
    if (!sf.motore) return
    const nuove = vocabolarioDiBase(voc, sf.motore, lingua.voci, sf.riservate)
    ctx.salva({ ...lingua, voci: [...lingua.voci, ...nuove] })
    ctx.toast(`Aggiunte ${nuove.length} parole`)
  }

  const esporta = (e: React.MouseEvent): void => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
    const salva = async (nome: string, testo: string | (() => Promise<ArrayBuffer>)): Promise<void> => {
      try {
        const dati = typeof testo === 'string' ? (new TextEncoder().encode(testo).buffer as ArrayBuffer) : await testo()
        const dove = await window.lore.saveExport(nome, dati)
        if (dove) ctx.toast(`Salvato: ${dove}`)
      } catch (err) {
        ctx.toast((err as Error).message)
      }
    }
    dialogs.menu(r.left, r.bottom, [
      {
        label: 'Dizionario in Excel (.xlsx)',
        action: () => void salva(`${ctx.nome} - dizionario.xlsx`, () => vociInXlsx(ordinaPerItaliano(lingua.voci), ctx.nome))
      },
      { label: 'Dizionario come testo (.csv)', action: () => void salva(`${ctx.nome} - dizionario.csv`, vociInCsv(lingua.voci)) },
      { label: 'Tutta la lingua, regole comprese (.json)', action: () => void salva(`${ctx.nome}.json`, scriviLingua(lingua)) }
    ])
  }

  return (
    <div className="lingua-diz">
      <div className="lingua-riga">
        <input
          className="lingua-cerca"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cerca in italiano o nella lingua…"
          aria-label="Cerca nel dizionario"
        />
        {campi.length > 0 && (
          <select value={campo} onChange={(e) => setCampo(e.target.value)} aria-label="Gruppo">
            <option value="">Tutti i gruppi</option>
            {campi.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
        <button type="button" title={titleWith(BS.langAdd, 'Nuova voce')} {...buttonAttrs(BS.langAdd)} onClick={() => aggiungiVoce()}>
          + Nuova voce
        </button>
        <button type="button" title={titleWith(BS.langImport)} {...buttonAttrs(BS.langImport)} onClick={() => fileRef.current?.click()}>
          Importa…
        </button>
        <button
          type="button"
          title={titleWith(BS.langExport)}
          {...buttonAttrs(BS.langExport)}
          disabled={!lingua.voci.length}
          onClick={esporta}
        >
          Esporta…
        </button>
        {auto && (
          <button
            type="button"
            title={titleWith(BS.langGenerate, 'Crea il vocabolario di base')}
            {...buttonAttrs(BS.langGenerate)}
            disabled={!voc}
            onClick={() => void base()}
          >
            ✦ Vocabolario di base
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          hidden
          accept=".csv,.tsv,.txt,.json,.js,text/csv,text/plain,application/json,text/javascript"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setImporta({ nome: f.name, testo: await f.text() })
          }}
        />
      </div>
      {sel.size > 0 && (
        <div className="lingua-riga lingua-selezione">
          <strong>{sel.size} selezionate</strong>
          {auto && (
            <button
              type="button"
              title={titleWith(BS.langRegen, 'Rifai le parole con le regole di adesso')}
              {...buttonAttrs(BS.langRegen)}
              disabled={!voc}
              onClick={rigeneraScelte}
            >
              ✦ Rigenera
            </button>
          )}
          {auto && (
            <button
              type="button"
              title={titleWith(BS.langAlt, 'Prova la fusione successiva')}
              {...buttonAttrs(BS.langAlt)}
              onClick={altraScelte}
            >
              ↻ Altra fusione
            </button>
          )}
          <button type="button" title={titleWith(BS.langDelete)} {...buttonAttrs(BS.langDelete)} onClick={() => void eliminaScelte()}>
            ✕ Elimina
          </button>
          <button type="button" className="piccolo" onClick={() => setSel(new Set())}>
            Deseleziona
          </button>
        </div>
      )}
      {!lingua.voci.length ? (
        <p className="muted">
          Il dizionario è vuoto. Aggiungi le parole una per una, importale da un file (Excel/CSV, JSON)
          {auto ? ' o crea il vocabolario di base' : ''}.
        </p>
      ) : (
        <div className="lingua-tabella">
          <table>
            <thead>
              <tr>
                <th className="lingua-apri" />
                <th className="lingua-sel">
                  <input
                    type="checkbox"
                    checked={tutteScelte}
                    aria-label="Seleziona tutte le parole mostrate"
                    title="Seleziona tutte le parole mostrate (anche quelle nelle pagine dopo)"
                    onChange={(e) => setSel(e.target.checked ? new Set([...sel, ...righe.map((r) => r.i)]) : new Set())}
                  />
                </th>
                <th>Italiano (forme separate da |)</th>
                <th>Parola</th>
                <th>{auto ? 'Origine' : 'Note'}</th>
                <th />
              </tr>
            </thead>
            <tbody ref={tabRef}>
              {righe.slice(0, quante).map(({ v, i }) => (
                <Fragment key={i}>
                <tr data-i={i} className={[sel.has(i) ? 'scelta' : '', aperte.has(i) ? 'aperta' : ''].filter(Boolean).join(' ') || undefined}>
                  <td className="lingua-apri">
                    <button
                      type="button"
                      className="piccolo lingua-freccia"
                      aria-expanded={aperte.has(i)}
                      aria-label={`Come è nata «${v.parola || v.it}»`}
                      title={aperte.has(i) ? 'Chiudi il viaggio della parola' : 'Come è nata questa parola'}
                      onClick={() => apriChiudi(i)}
                    >
                      {aperte.has(i) ? '▾' : '▸'}
                    </button>
                  </td>
                  <td className="lingua-sel">
                    <input
                      type="checkbox"
                      checked={sel.has(i)}
                      aria-label={`Seleziona ${v.it}`}
                      onClick={(e) => scegli(i, (e.target as HTMLInputElement).checked, e.shiftKey)}
                      onChange={() => {}}
                    />
                  </td>
                  <td>
                    <input data-campo="it" value={v.it} aria-label="Italiano" onChange={(e) => cambia(i, { it: e.target.value })} />
                  </td>
                  <td className="lingua-parola">
                    <input
                      data-campo="parola"
                      value={inModifica === i ? (v.grezza ?? v.parola) : v.parola}
                      aria-label="Parola"
                      title={v.grezza ? `Nata come «${v.grezza}», cambiata dalle regole sulla parola finale` : undefined}
                      onFocus={() => setInModifica(i)}
                      onBlur={() => setInModifica(null)}
                      onChange={(e) => cambia(i, { parola: e.target.value, grezza: e.target.value })}
                    />
                    {v.grezza && <div className="lingua-campo">da {v.grezza}</div>}
                  </td>
                  <td>
                    {auto ? (
                      <input value={v.origine ?? ''} aria-label="Origine" onChange={(e) => cambia(i, { origine: e.target.value })} />
                    ) : (
                      <input value={v.note ?? ''} aria-label="Note" onChange={(e) => cambia(i, { note: e.target.value })} />
                    )}
                    {v.campo && <div className="lingua-campo">{v.campo}</div>}
                  </td>
                  <td className="lingua-azioni">
                    {!!v.alt?.length && (
                      <button
                        type="button"
                        className="piccolo"
                        title={`Prova un'altra fusione (${v.alt.length} disponibili)`}
                        onClick={() => scambia(i)}
                      >
                        ↻
                      </button>
                    )}
                    {auto && (
                      <button
                        type="button"
                        className="piccolo"
                        title="Apri nella Forgia"
                        disabled={!v.it.trim()}
                        onClick={() => onForgia(v.it)}
                      >
                        ⚒
                      </button>
                    )}
                    <button type="button" className="piccolo" title="Elimina" onClick={() => elimina(i)}>
                      ✕
                    </button>
                  </td>
                </tr>
                {aperte.has(i) && (
                  <tr className="lingua-viaggio-riga">
                    <td colSpan={6}>
                      <ViaggioRiga
                        v={v}
                        motore={s.motore}
                        voc={voc}
                        ctx={ctx}
                        usata={(p) => lingua.voci.some((x, j) => j !== i && cerca(x.parola) === cerca(p))}
                        onRifai={() => rifaiUna(i, true)}
                        onCambia={(patch) => cambia(i, patch)}
                        onAlternativa={(k) => usaAlternativa(i, k)}
                      />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
          {righe.length > quante && (
            <button type="button" className="lingua-altre" onClick={() => setQuante(quante + PAGINA)}>
              Mostra altre ({righe.length - quante})
            </button>
          )}
        </div>
      )}
      {importa && (
        <Importa
          file={importa}
          onClose={() => setImporta(null)}
          onImporta={(nuove, sostituisci, regole) => {
            const r = unisciVoci(lingua.voci, nuove, sostituisci)
            // da un file di lingua intero si possono prendere anche le regole (tipo, grammatica, fusione)
            ctx.salva({ ...(regole ?? lingua), voci: r.voci })
            if (regole) ctx.toast('Regole della lingua importate')
            setImporta(null)
            ctx.toast(
              sostituisci ? `Dizionario sostituito: ${r.aggiunte} parole` : `Aggiunte ${r.aggiunte} parole, aggiornate ${r.aggiornate}`
            )
          }}
        />
      )}
    </div>
  )
}

/** Finestra di importazione: anteprima, quale colonna è cosa, aggiungere o sostituire. */
function Importa({
  file,
  onClose,
  onImporta
}: {
  file: { nome: string; testo: string }
  onClose: () => void
  onImporta: (voci: Voce[], sostituisci: boolean, regole: Lingua | null) => void
}): React.JSX.Element {
  const csv = !/\.(json|js)$/i.test(file.nome) && !/^\s*[[{]/.test(file.testo)
  const [titoli, setTitoli] = useState<boolean | 'auto'>('auto')
  const lettura = useMemo((): { t: Tabella } | { errore: string } => {
    try {
      return { t: leggiTabella(file.nome, file.testo, titoli) }
    } catch (e) {
      return { errore: (e as Error).message }
    }
  }, [file, titoli])
  const [mappa, setMappa] = useState<Mappa | null>(null)
  const [sostituisci, setSostituisci] = useState(false)
  /** Il file è una lingua intera esportata da Book Of Lore: se ne possono prendere anche le regole. */
  const intera = useMemo(() => {
    try {
      const j: unknown = JSON.parse(file.testo.replace(/^\uFEFF/, ''))
      return j && typeof j === 'object' && 'modo' in j && 'grammatica' in j ? leggiLingua(file.testo.replace(/^\uFEFF/, '')) : null
    } catch {
      return null
    }
  }, [file])
  const [prendiRegole, setPrendiRegole] = useState(true)
  const t = 't' in lettura ? lettura.t : null
  const m = mappa ?? (t ? indovinaMappa(t.colonne) : null)
  const voci = t && m ? righeInVoci(t.righe, m) : []
  return (
    <Modal title={`Importa «${file.nome}»`} onClose={onClose} wide>
      {'errore' in lettura ? (
        <p className="warning">Non riesco a leggere il file: {lettura.errore}</p>
      ) : (
        <>
          {csv && (
            <label className="lingua-check">
              <input
                type="checkbox"
                checked={titoli === 'auto' ? lettura.t.colonne[0] !== 'Colonna 1' : titoli}
                onChange={(e) => {
                  setTitoli(e.target.checked)
                  setMappa(null)
                }}
              />
              La prima riga contiene i nomi delle colonne
            </label>
          )}
          <div className="lingua-mappa">
            {CAMPI_VOCE.map((c) => (
              <label key={c.id}>
                <span>{c.label}</span>
                <select value={m?.[c.id] ?? ''} onChange={(e) => setMappa({ ...m!, [c.id]: e.target.value })}>
                  <option value="">—</option>
                  {lettura.t.colonne.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <p className="muted">
            {voci.length} parole da importare su {lettura.t.righe.length} righe. Servono almeno la colonna dell'italiano e quella della
            parola.
          </p>
          {voci.length > 0 && (
            <table className="lingua-anteprima">
              <tbody>
                {voci.slice(0, 6).map((v, i) => (
                  <tr key={i}>
                    <td>{v.it}</td>
                    <td className="lingua-parola">{v.parola}</td>
                    <td className="muted">{v.origine ?? v.note ?? ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {intera && (
            <label className="lingua-check">
              <input type="checkbox" checked={prendiRegole} onChange={(e) => setPrendiRegole(e.target.checked)} />
              Prendi anche le regole di questa lingua ({intera.modo === 'automatica' ? 'automatica' : 'manuale'}, grammatica
              {intera.modo === 'automatica' ? ', fusione e trascrizioni' : ''}): sostituiscono quelle di adesso
            </label>
          )}
          <label className="lingua-check">
            <input type="checkbox" checked={sostituisci} onChange={(e) => setSostituisci(e.target.checked)} />
            Sostituisci tutto il dizionario (altrimenti le parole si aggiungono, e quelle con lo stesso italiano si aggiornano)
          </label>
        </>
      )}
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Annulla
        </button>
        <button
          type="button"
          className="primary"
          disabled={!voci.length && !(intera && prendiRegole)}
          onClick={() => onImporta(voci, sostituisci, intera && prendiRegole ? intera : null)}
        >
          Importa
        </button>
      </div>
    </Modal>
  )
}

/**
 * Rifà una voce con le regole di adesso: se è fatta a mano, dalle sue scelte; se no dalle sue parole vere se le
 * ricorda, o dal significato. Null se non si può.
 */
export function rifaiVoce(v: Voce, motore: Motore, voc: Vocabolario, usate: Set<string>): Voce | null {
  if (v.scelta && v.fonti) {
    const r = motore.componi(v.fonti, v.scelta)
    if (r) return { ...v, parola: r.parola, grezza: undefined, origine: r.origine }
  }
  const it = v.it.split('|')[0].trim()
  if (v.fonti && Object.keys(v.fonti).length) {
    const g = motore.genera({ it, ...v.fonti }, v.lex ?? '', usate, it, v.lex === 'grammatica' || v.lex === 'noun.quantity')
    if (g) return { ...v, parola: g.parola, grezza: undefined, origine: g.origine, alt: g.alt, scelta: undefined }
  }
  const g = generaVoce(voc, motore, it, usate)
  return g ? { ...v, parola: g.voce.parola, grezza: undefined, origine: g.voce.origine ?? '', alt: g.voce.alt, scelta: undefined } : null
}

/** Sotto la riga aperta: il viaggio della parola (le tappe si aprono e si cambiano), le alternative e «rifai». */
function ViaggioRiga({
  v,
  motore,
  voc,
  ctx,
  usata,
  onRifai,
  onAlternativa,
  onCambia
}: {
  v: Voce
  motore: Motore | null
  voc: Vocabolario | null
  ctx: Contesto
  usata: (parola: string) => boolean
  onRifai: () => void
  onAlternativa: (k: number) => void
  onCambia: (patch: Partial<Voce>) => void
}): React.JSX.Element {
  const regole = ctx.lingua.grammatica.ritocchi
  const tappe = useMemo(() => viaggioVoce(v, motore, regole), [v, motore, regole])
  const auto = ctx.lingua.modo === 'automatica'
  const scelta = useMemo(
    () => (auto && motore && v.fonti ? (v.scelta ?? sceltaDaViaggio(tappe, motore.lettere)) : null),
    [auto, motore, v.fonti, v.scelta, tappe]
  )
  const applica = (n: SceltaVoce): void => {
    if (!motore || !v.fonti) return
    const r = motore.componi(v.fonti, n)
    if (!r) return ctx.toast('Così non resta nessuna lettera')
    onCambia({ parola: r.parola, grezza: undefined, origine: r.origine, scelta: n })
  }
  const pannello = (k: ChiaveTappa): React.ReactNode => {
    if (!scelta || !motore || !v.fonti) return null
    if (k === 'lingue')
      return (
        <>
          <SceltaLingue scelta={scelta} motore={motore} fonti={v.fonti} onScelta={applica} />
          {scelta.pezzi.length === 1 && <SceltaTaglio scelta={scelta} motore={motore} fonti={v.fonti} onScelta={applica} />}
        </>
      )
    if (k === 'unione' || k === 'taglio' || k === 'mischia')
      return (
        <>
          {scelta.pezzi.length > 1 && <SceltaUnione scelta={scelta} onScelta={applica} />}
          <SceltaTaglio scelta={scelta} motore={motore} fonti={v.fonti} onScelta={applica} />
        </>
      )
    return null
  }
  const doppia = !!v.parola && usata(v.parola)
  return (
    <div className="lingua-viaggio">
      <ViaggioParola tappe={tappe} regole={regole} pannello={scelta ? pannello : undefined} />
      {scelta && <p className="vg-aiuto">Clicca una tappa per vedere perché è andata così e cambiarla (solo per questa parola).</p>}
      {doppia && <p className="vg-attenzione">«{v.parola}» c’è già nel dizionario per un’altra parola.</p>}
      <div className="lingua-viaggio-azioni">
        {auto && (
          <button
            type="button"
            className="piccolo"
            disabled={!motore || !voc}
            title={v.scelta ? 'Dimentica le scelte fatte a mano e rifai la parola da sola' : 'Rifai questa parola con le regole di adesso'}
            onClick={onRifai}
          >
            {v.scelta ? '↺ Torna automatica' : '✦ Rifai'}
          </button>
        )}
        {v.scelta && <span className="vg-nota">fatta a mano</span>}
        {!!v.alt?.length && (
          <span className="lingua-alternative">
            <span className="vg-etichetta">Altre fusioni</span>
            {v.alt.map((a, k) => {
              const presa = usata(a.parola)
              return (
                <button
                  type="button"
                  key={k}
                  className="piccolo"
                  disabled={presa}
                  title={presa ? `«${a.parola}» è già usata da un'altra parola` : a.origine || `Usa «${a.parola}»`}
                  onClick={() => onAlternativa(k)}
                >
                  {a.parola}
                </button>
              )
            })}
          </span>
        )}
      </div>
    </div>
  )
}

const RUOLI_PEZZI = [['tutta'], ['inizio', 'fine'], ['inizio', 'mezzo', 'fine']] as const
const NOMI_RUOLI: Record<string, string> = { tutta: 'tutta la parola', inizio: "l'inizio", mezzo: 'il mezzo', fine: 'la fine' }

/**
 * Lettere da scegliere con due clic (la prima e l'ultima); `scelte` [da, a] contando da 1.
 * `classe`: come si vedono le scelte (prese o tolte).
 */
function Tessere({
  lettere,
  scelte,
  classe,
  etichetta,
  onScegli
}: {
  lettere: string[]
  scelte: [number, number] | null
  classe: 'presa' | 'tolta'
  etichetta: string
  onScegli: (da: number, a: number) => void
}): React.JSX.Element {
  const [ancora, setAncora] = useState<number | null>(null)
  return (
    <span className="vg-tessere" role="group" aria-label={etichetta}>
      {lettere.map((l, k) => {
        const n = k + 1
        const dentro = !!scelte && n >= Math.min(...scelte) && n <= Math.max(...scelte)
        return (
          <button
            type="button"
            key={k}
            className={`vg-tessera${dentro ? ` ${classe}` : ''}${ancora === n ? ' ancora' : ''}`}
            title={ancora === null ? `Dalla ${n}ª lettera…` : `…alla ${n}ª`}
            onClick={() => {
              if (ancora === null) {
                setAncora(n)
                onScegli(n, n)
              } else {
                onScegli(Math.min(ancora, n), Math.max(ancora, n))
                setAncora(null)
              }
            }}
          >
            {l}
          </button>
        )
      })}
    </span>
  )
}

/** Le lingue della parola, una riga ciascuna: quale lingua, quali lettere prendere (con un clic o a sillabe). */
function SceltaLingue({
  scelta,
  motore,
  fonti,
  onScelta
}: {
  scelta: SceltaVoce
  motore: Motore
  fonti: Record<string, string>
  onScelta: (s: SceltaVoce) => void
}): React.JSX.Element {
  const lingue = motore.lingueDi(fonti)
  const ruoli = RUOLI_PEZZI[scelta.pezzi.length - 1]
  const scritta = (codice: string): string => lingue.find((l) => l.codice === codice)?.scritta ?? ''
  /** Le prime (o ultime) n sillabe, in lettere contate dal motore. */
  const sillabe = (w: string, n: number, dalFondo: boolean): [number, number] => {
    const S = motore.sillabe(w).map((x) => motore.lettere(x).length)
    const tot = S.reduce((a, b) => a + b, 0)
    const quante = (dalFondo ? S.slice(-n) : S.slice(0, n)).reduce((a, b) => a + b, 0)
    return dalFondo ? [tot - quante + 1, tot] : [1, quante]
  }
  const cambiaPezzo = (i: number, p: Partial<SceltaVoce['pezzi'][number]>): void =>
    onScelta({ ...scelta, pezzi: scelta.pezzi.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const nuovoPezzo = (codice: string, ruolo: string): SceltaVoce['pezzi'][number] => {
    const [da, a] = sillabe(scritta(codice), 1, ruolo === 'fine')
    return { codice, da, a }
  }
  const libera = lingue.find((l) => !scelta.pezzi.some((p) => p.codice === l.codice)) ?? lingue[0]
  return (
    <div className="vg-scelte">
      {scelta.pezzi.map((p, i) => {
        const w = scritta(p.codice)
        const L = motore.lettere(w)
        const nS = motore.sillabe(w).length
        const ruolo = ruoli[i]
        return (
          <div className="vg-scelta-riga" key={i}>
            <span className="vg-etichetta">{NOMI_RUOLI[ruolo]}</span>
            <select
              aria-label={`Lingua per ${NOMI_RUOLI[ruolo]}`}
              value={p.codice}
              onChange={(e) => onScelta({ ...scelta, pezzi: scelta.pezzi.map((x, j) => (j === i ? nuovoPezzo(e.target.value, ruolo) : x)) })}
            >
              {lingue.map((l) => (
                <option key={l.codice} value={l.codice}>
                  {l.lingua} {l.parola}
                </option>
              ))}
            </select>
            <Tessere lettere={L} scelte={[p.da, p.a]} classe="presa" etichetta={`Lettere prese da ${w}`} onScegli={(da, a) => cambiaPezzo(i, { da, a })} />
            <span className="vg-sillabe">
              {Array.from({ length: Math.min(3, nS) }, (_, k) => k + 1).map((n) => {
                const [da, a] = sillabe(w, n, ruolo === 'fine')
                return (
                  <button
                    type="button"
                    key={n}
                    className={`piccolo${p.da === da && p.a === a ? ' attivo' : ''}`}
                    onClick={() => cambiaPezzo(i, { da, a })}
                  >
                    {ruolo === 'fine' ? 'ultime' : 'prime'} {n} {n === 1 ? 'sillaba' : 'sillabe'}
                  </button>
                )
              })}
            </span>
            {scelta.pezzi.length > 1 && (
              <button type="button" className="piccolo" title="Togli questa lingua" onClick={() => onScelta({ ...scelta, pezzi: scelta.pezzi.filter((_, j) => j !== i), taglio: undefined })}>
                ✕
              </button>
            )}
          </div>
        )
      })}
      {scelta.pezzi.length < 3 && libera && (
        <button
          type="button"
          className="piccolo"
          onClick={() => {
            // con una lingua sola se ne aggiunge una per la fine; con due, una per il mezzo
            const pezzi = [...scelta.pezzi]
            if (pezzi.length === 1) pezzi.push(nuovoPezzo(libera.codice, 'fine'))
            else pezzi.splice(1, 0, nuovoPezzo(libera.codice, 'mezzo'))
            onScelta({ ...scelta, pezzi, taglio: undefined })
          }}
        >
          + {scelta.pezzi.length === 1 ? 'Lingua per la fine' : 'Lingua per il mezzo'}
        </button>
      )}
      <p className="vg-aiuto">Clicca la prima e l’ultima lettera da prendere, o scegli quante sillabe.</p>
    </div>
  )
}

/** Come si uniscono i pezzi: come vuole la lingua, o attaccati così come sono. */
function SceltaUnione({ scelta, onScelta }: { scelta: SceltaVoce; onScelta: (s: SceltaVoce) => void }): React.JSX.Element {
  const nome = useId()
  return (
    <div className="vg-scelte">
      <span className="vg-etichetta">Come si uniscono</span>
      <label className="vg-opzione">
        <input type="radio" name={nome} checked={scelta.unione !== 'semplice'} onChange={() => onScelta({ ...scelta, unione: undefined })} />
        Come vuole la lingua (vocale d’appoggio, separatore, lettere doppie)
      </label>
      <label className="vg-opzione">
        <input type="radio" name={nome} checked={scelta.unione === 'semplice'} onChange={() => onScelta({ ...scelta, unione: 'semplice' })} />
        Attaccati così come sono
      </label>
    </div>
  )
}

/** Le lettere da togliere dalla parola unita, con due clic; o niente taglio. */
function SceltaTaglio({
  scelta,
  motore,
  fonti,
  onScelta
}: {
  scelta: SceltaVoce
  motore: Motore
  fonti: Record<string, string>
  onScelta: (s: SceltaVoce) => void
}): React.JSX.Element | null {
  const piena = motore.componi(fonti, { ...scelta, taglio: undefined })?.parola
  if (!piena) return null
  return (
    <div className="vg-scelte">
      <span className="vg-etichetta">Lettere da togliere</span>
      <div className="vg-scelta-riga">
        <Tessere
          lettere={motore.lettere(piena)}
          scelte={scelta.taglio ? [scelta.taglio.da, scelta.taglio.a] : null}
          classe="tolta"
          etichetta={`Lettere da togliere da ${piena}`}
          onScegli={(da, a) => onScelta({ ...scelta, taglio: { da, a } })}
        />
        <button type="button" className={`piccolo${scelta.taglio ? '' : ' attivo'}`} onClick={() => onScelta({ ...scelta, taglio: undefined })}>
          Non tagliare
        </button>
      </div>
      <p className="vg-aiuto">Clicca la prima e l’ultima lettera da togliere.</p>
    </div>
  )
}
