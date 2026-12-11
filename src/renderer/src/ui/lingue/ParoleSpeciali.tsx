// Regole › Parole speciali: prefissi, suffissi, legami e articoli della lingua inventata.
// Ogni parola speciale ha il suo tipo e le sue opzioni (solo con certe parole, carattere in mezzo, posizione, cambi di lettere).

import { useEffect, useState } from 'react'
import { MultiPicker } from '../Picker'
import { CAMPI_WN, etichettaCampo, suggerimentoCampo } from '@shared/lingue/generatore'

/** I gruppi di significato (gli stessi di «Come nasce una parola»). */
const GRUPPI = Object.keys(CAMPI_WN)
import { type CambioLettere, type Grammatica, type ParolaSpeciale, TIPI_SPECIALI, type TipoSpeciale, type Voce, latoDi } from '@shared/lingue/lingua'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'

/** Gli articoli italiani che si possono trasformare. */
const ARTICOLI_IT = ['il', 'lo', 'la', "l'", 'i', 'gli', 'le', 'un', 'uno', 'una', "un'"]

const parole = (s: string): string[] => s.split(/[\s,]+/).filter(Boolean)

function nuova(tipo: TipoSpeciale): ParolaSpeciale {
  if (tipo === 'legame') return { tipo, pezzo: '', parole: [] }
  if (tipo === 'articolo') return { tipo, pezzo: '', parole: [], posizione: 'separato', cambi: [], portata: 1 }
  return { tipo, pezzo: '', parole: [] }
}

/** Cambiando tipo si tengono pezzo e parole, il resto torna come nuovo. */
const conTipo = (p: ParolaSpeciale, tipo: TipoSpeciale): ParolaSpeciale => ({ ...nuova(tipo), pezzo: p.pezzo, parole: tipo === 'articolo' ? [] : p.parole })

export function ParoleSpeciali({ g, voci, setG }: { g: Grammatica; voci: Voce[]; setG: (p: Partial<Grammatica>) => void }): React.JSX.Element {
  const set = (i: number, p: ParolaSpeciale): void => setG({ speciali: g.speciali.map((x, j) => (j === i ? p : x)) })
  // le parole italiane del dizionario, da cercare per «solo con»
  const italiane = [...new Set(voci.flatMap((v) => v.it.split('|').map((w) => w.trim())).filter((w) => w && !w.includes(' ')))].sort((a, b) =>
    a.localeCompare(b, 'it')
  )

  return (
    <>
      <h4>Parole speciali</h4>
      <p className="muted">
        Parole italiane che nella lingua non sono parole a sé: <b>prefissi</b> (all'inizio di una parola, di base quella dopo: «e» → ya-),{' '}
        <b>suffissi</b> (alla fine di una parola, di base quella prima), <b>legami</b> (uniscono la parola prima e quella dopo: «lui era lesto» → luy-ek-alest) e{' '}
        <b>articoli</b> (a sé o attaccati al nome, e cambiano le lettere delle parole che seguono). Le preposizioni articolate (al, della…)
        seguono i prefissi da sole.
      </p>
      <div className="ps-list">
        {g.speciali.map((p, i) => (
          <div className="ps-card" key={i}>
            <div className="ps-row">
              <select aria-label="Tipo" value={p.tipo} onChange={(e) => set(i, conTipo(p, e.target.value as TipoSpeciale))}>
                {TIPI_SPECIALI.map((t) => (
                  <option key={t.id} value={t.id} title={t.spiega}>
                    {t.nome}
                  </option>
                ))}
              </select>
              <input
                className="ps-pezzo"
                value={p.pezzo}
                placeholder={p.tipo === 'articolo' ? '(nessuno)' : 'pezzo'}
                aria-label="Pezzo nella lingua"
                onChange={(e) => set(i, { ...p, pezzo: e.target.value.trim() })}
              />
              {p.tipo !== 'articolo' && (
                <label className="ps-field">
                  al posto di
                  <TestoLista valore={p.parole} aria="Parole italiane" onChange={(v) => set(i, { ...p, parole: v })} />
                </label>
              )}
              <button type="button" className="piccolo ps-del" title="Togli" onClick={() => setG({ speciali: g.speciali.filter((_, j) => j !== i) })}>
                ✕
              </button>
            </div>

            {(p.tipo === 'prefisso' || p.tipo === 'suffisso') && (
              <div className="ps-row ps-sub">
                <span>Si attacca {p.tipo === 'prefisso' ? "all'inizio" : 'alla fine'} della parola</span>
                <select aria-label="A quale parola si attacca" value={latoDi(p)} onChange={(e) => set(i, { ...p, lato: e.target.value as 'prima' | 'dopo' })}>
                  <option value="prima">prima</option>
                  <option value="dopo">dopo</option>
                </select>
                <span>· solo se è una di queste:</span>
                <MultiPicker
                  values={p.soloCon ?? []}
                  options={italiane}
                  allowNew
                  label="Solo con queste parole"
                  empty={p.soloConGruppi?.length ? 'nessuna parola' : 'tutte'}
                  onChange={(v) => set(i, { ...p, soloCon: v.length ? v : undefined })}
                />
                <span>o di questi gruppi:</span>
                <MultiPicker
                  values={p.soloConGruppi ?? []}
                  options={GRUPPI}
                  labelOf={etichettaCampo}
                  hintOf={suggerimentoCampo}
                  label="O con le parole di questi gruppi"
                  empty={p.soloCon?.length ? 'nessun gruppo' : 'tutti'}
                  onChange={(v) => set(i, { ...p, soloConGruppi: v.length ? v : undefined })}
                />
              </div>
            )}

            {p.tipo === 'legame' && (
              <div className="ps-row ps-sub" role="radiogroup" aria-label="Come si uniscono">
                <label>
                  <input type="radio" checked={p.inMezzo === undefined} onChange={() => set(i, { ...p, inMezzo: undefined })} /> tutto attaccato (luyekalest)
                </label>
                <label>
                  <input type="radio" checked={p.inMezzo !== undefined} onChange={() => set(i, { ...p, inMezzo: p.inMezzo ?? '-' })} /> con in mezzo
                </label>
                <input
                  className="ps-lettere"
                  value={p.inMezzo ?? '-'}
                  maxLength={3}
                  aria-label="Carattere in mezzo"
                  onFocus={() => p.inMezzo === undefined && set(i, { ...p, inMezzo: '-' })}
                  onChange={(e) => set(i, { ...p, inMezzo: e.target.value })}
                />
                <span className="muted">luy{p.inMezzo ?? '-'}ek{p.inMezzo ?? '-'}alest</span>
              </div>
            )}

            {p.tipo === 'articolo' && <Articolo p={p} onChange={(np) => set(i, np)} />}

            <label className="ps-row ps-sub ps-cede">
              <input type="checkbox" checked={!!p.cedeAlDizionario} onChange={(e) => set(i, { ...p, cedeAlDizionario: e.target.checked || undefined })} />
              Se la parola è anche nel dizionario, usa il dizionario
              <span className="muted">(altrimenti, quando la regola vale, vince la parola speciale)</span>
            </label>
          </div>
        ))}
      </div>
      <div className="ps-add">
        <button
          type="button"
          title={titleWith(BS.langAdd, 'Aggiungi una parola speciale')}
          {...buttonAttrs(BS.langAdd)}
          onClick={() => setG({ speciali: [...g.speciali, nuova('prefisso')] })}
        >
          + Parola speciale
        </button>
        <button type="button" onClick={() => setG({ speciali: [...g.speciali, nuova('articolo')] })}>
          + Articolo
        </button>
      </div>
    </>
  )
}

/** Un articolo: quali articoli italiani, dove sta il pezzo, come cambia le parole dopo. */
function Articolo({ p, onChange }: { p: ParolaSpeciale; onChange: (p: ParolaSpeciale) => void }): React.JSX.Element {
  const cambi = p.cambi ?? []
  const setCambio = (k: number, c: CambioLettere): void => onChange({ ...p, cambi: cambi.map((x, j) => (j === k ? c : x)) })
  return (
    <div className="ps-art">
      <div className="ps-row ps-sub">
        <span>Al posto di</span>
        {ARTICOLI_IT.map((a) => (
          <label key={a} className="ps-chip">
            <input
              type="checkbox"
              checked={p.parole.includes(a)}
              onChange={(e) => onChange({ ...p, parole: e.target.checked ? [...p.parole, a] : p.parole.filter((x) => x !== a) })}
            />
            {a}
          </label>
        ))}
      </div>
      <div className="ps-row ps-sub">
        <span>Il pezzo</span>
        <select aria-label="Dove sta l'articolo" value={p.posizione ?? 'separato'} onChange={(e) => onChange({ ...p, posizione: e.target.value as ParolaSpeciale['posizione'] })}>
          <option value="separato">resta una parola a sé (ka can)</option>
          <option value="prima">si attacca davanti al nome (kacan)</option>
          <option value="dopo">si attacca dietro al nome (canka)</option>
        </select>
      </div>
      <div className="ps-sub">
        <span>Cambia le lettere delle parole dopo</span>
        {cambi.map((c, k) => (
          <div className="ps-row" key={k}>
            <select aria-label="Dove" value={c.dove} onChange={(e) => setCambio(k, { ...c, dove: e.target.value as CambioLettere['dove'] })}>
              <option value="inizio">all'inizio</option>
              <option value="fine">alla fine</option>
            </select>
            <input className="ps-lettere" value={c.da} placeholder="(niente)" aria-label="Lettere di prima" onChange={(e) => setCambio(k, { ...c, da: e.target.value.trim() })} />
            →
            <input className="ps-lettere" value={c.a} placeholder="(niente)" aria-label="Lettere nuove" onChange={(e) => setCambio(k, { ...c, a: e.target.value.trim() })} />
            <button type="button" className="piccolo" title="Togli" onClick={() => onChange({ ...p, cambi: cambi.filter((_, j) => j !== k) })}>
              ✕
            </button>
          </div>
        ))}
        <button type="button" className="piccolo" onClick={() => onChange({ ...p, cambi: [...cambi, { dove: 'fine', da: '', a: '' }] })}>
          + Cambio
        </button>
        <p className="muted ps-hint">«da» vuoto aggiunge le lettere: alla fine «» → «en» fa cani → canen.</p>
      </div>
      <div className="ps-row ps-sub">
        <label>
          Accordo: vale per{' '}
          <select aria-label="Quante parole" value={p.portata ?? 1} onChange={(e) => onChange({ ...p, portata: Number(e.target.value) })}>
            <option value={1}>solo il nome</option>
            <option value={2}>il nome e la parola dopo</option>
            <option value={3}>le 3 parole dopo</option>
            <option value={4}>le 4 parole dopo</option>
            <option value={5}>le 5 parole dopo</option>
          </select>
        </label>
        <span className="muted">(si ferma alla punteggiatura)</span>
      </div>
    </div>
  )
}

function TestoLista({ valore, onChange, aria }: { valore: string[]; onChange: (v: string[]) => void; aria: string }): React.JSX.Element {
  const [t, setT] = useState(valore.join(' '))
  useEffect(() => {
    if (parole(t).join(' ') !== valore.join(' ')) setT(valore.join(' '))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valore])
  return (
    <input
      value={t}
      aria-label={aria}
      onChange={(e) => {
        setT(e.target.value)
        onChange(parole(e.target.value))
      }}
    />
  )
}
