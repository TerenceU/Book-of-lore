// Dizionario di una lingua: tabella modificabile, importazione ed esportazione, vocabolario di base.
import { useEffect, useMemo, useRef, useState } from 'react'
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
        cambia(i, { parola: a.parola, origine: a.origine, alt })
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
      const it = v.it.split('|')[0].trim()
      let r: { parola: string; origine: string; alt: Voce['alt'] } | null = null
      if (v.fonti && Object.keys(v.fonti).length) {
        const g = s.motore.genera({ it, ...v.fonti }, v.lex ?? '', usate, it, v.lex === 'grammatica' || v.lex === 'noun.quantity')
        if (g) r = { parola: g.parola, origine: g.origine, alt: g.alt }
      }
      if (!r) {
        const g = generaVoce(voc, s.motore, it, usate)
        if (g) r = { parola: g.voce.parola, origine: g.voce.origine ?? '', alt: g.voce.alt }
      }
      if (!r) {
        fallite.push(it)
        usate.add(v.parola.toLowerCase())
        continue
      }
      if (r.parola !== v.parola) cambiate++
      voci[i] = { ...v, parola: r.parola, origine: r.origine, alt: r.alt }
      usate.add(r.parola.toLowerCase())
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
          voci[i] = { ...v, parola: a.parola, origine: a.origine, alt }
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
                <tr key={i} data-i={i} className={sel.has(i) ? 'scelta' : undefined}>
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
