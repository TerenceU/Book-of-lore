// Come funziona una lingua: grammatica del traduttore e, per le lingue automatiche, le regole della fusione
// e le lingue vere di partenza con la loro trascrizione.
import { useEffect, useState } from 'react'
import type { Grammatica, Lingua } from '@shared/lingue/lingua'
import type { Fusione, GruppoCampi } from '@shared/lingue/fusione'
import { CAMPI_WN } from '@shared/lingue/generatore'
import { ScegliVoci, Sorgenti } from './LinguaSorgenti'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'
import type { Contesto } from './LinguaView'

const parole = (s: string): string[] => s.split(/[\s,]+/).filter(Boolean)

export function LinguaRegole({ ctx }: { ctx: Contesto }): React.JSX.Element {
  const { lingua } = ctx
  const auto = lingua.modo === 'automatica'
  const g = lingua.grammatica
  const setG = (p: Partial<Grammatica>): void => ctx.salva({ ...lingua, grammatica: { ...g, ...p } })
  return (
    <div className="lingua-regole">
      <p className="muted">
        Qui si imposta come lavorano il traduttore{auto ? ' e il generatore' : ''}. Le regole della lingua spiegate a parole (pronuncia,
        grammatica, storia) scrivile nel testo della scheda.
      </p>

      <h3>Grammatica del traduttore</h3>
      <label className="lingua-check">
        <input type="checkbox" checked={g.togliArticoli} onChange={(e) => setG({ togliArticoli: e.target.checked })} />
        La lingua non ha articoli: «il, lo, la, un…» spariscono
      </label>
      <label className="lingua-check">
        <input type="checkbox" checked={g.elisione} onChange={(e) => setG({ elisione: e.target.checked })} />
        Davanti a vocale i prefissi si accorciano (de + amor → d'amor)
      </label>
      {auto && (
        <label className="lingua-check">
          <input type="checkbox" checked={g.numeriComposti} onChange={(e) => setG({ numeriComposti: e.target.checked })} />
          Numeri composti dai numeri base del dizionario (uno…dieci, cento, mille)
        </label>
      )}
      <h4>Prefissi</h4>
      <p className="muted">
        Parole italiane che nella lingua diventano un pezzetto attaccato alla parola dopo (es. «e» → ya-). Le preposizioni articolate (al,
        della…) seguono da sole.
      </p>
      <table className="lingua-griglia">
        <thead>
          <tr>
            <th>Prefisso</th>
            <th>Parole italiane</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {g.prefissi.map((p, i) => (
            <tr key={i}>
              <td>
                <input
                  value={p.prefisso}
                  aria-label="Prefisso"
                  onChange={(e) => setG({ prefissi: g.prefissi.map((x, j) => (j === i ? { ...x, prefisso: e.target.value.trim() } : x)) })}
                />
              </td>
              <td>
                <TestoLista
                  valore={p.parole}
                  aria="Parole italiane"
                  onChange={(v) => setG({ prefissi: g.prefissi.map((x, j) => (j === i ? { ...x, parole: v } : x)) })}
                />
              </td>
              <td>
                <button
                  type="button"
                  className="piccolo"
                  title="Togli"
                  onClick={() => setG({ prefissi: g.prefissi.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button
        type="button"
        title={titleWith(BS.langAdd, 'Aggiungi un prefisso')}
        {...buttonAttrs(BS.langAdd)}
        onClick={() => setG({ prefissi: [...g.prefissi, { prefisso: '', parole: [] }] })}
      >
        + Prefisso
      </button>

      {auto && <Sorgenti ctx={ctx} />}
      {auto && lingua.fusione && <RegoleFusione ctx={ctx} f={lingua.fusione} />}
      {auto && (
        <>
          <h3>Fonti e licenze</h3>
          <p className="muted lingua-licenze">
            {ctx.voc?.licenze ??
              "Il vocabolario delle lingue vere viene da Strong's Hebrew Dictionary, Thesaurus Linguae Aegyptiae, FinnWordNet, IceWordNet, WOLF, MultiWordNet, ItalWordNet e Princeton WordNet."}
          </p>
        </>
      )}
    </div>
  )
}

/** Un elenco di parole scritto in un campo solo, separato da spazi o virgole. */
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

function Numero({
  valore,
  onChange,
  aria,
  passo = 1
}: {
  valore: number
  onChange: (n: number) => void
  aria: string
  passo?: number
}): React.JSX.Element {
  return (
    <input
      type="number"
      className="lingua-num"
      min={1}
      max={30}
      step={passo}
      value={valore}
      aria-label={aria}
      onChange={(e) => {
        const n = Number(e.target.value)
        if (isFinite(n) && n > 0) onChange(n)
      }}
    />
  )
}

function RegoleFusione({ ctx, f }: { ctx: Contesto; f: Fusione }): React.JSX.Element {
  const { lingua } = ctx
  const setF = (p: Partial<Fusione>): void => ctx.salva({ ...lingua, fusione: { ...f, ...p } })
  const setGruppo = (i: number, p: Partial<GruppoCampi>): void =>
    setF({ gruppiCampi: f.gruppiCampi.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const lingueOp = (lingua.sorgenti ?? []).map((s) => ({ id: s.codice, nome: s.nome }))
  const TIPI: Record<string, string> = { noun: 'cose', verb: 'azioni', adj: 'aggettivi', adv: 'avverbi' }
  const campiOp = Object.entries(CAMPI_WN).map(([id, it]) => ({
    id,
    nome: TIPI[id.split('.')[0]] ? `${it} (${TIPI[id.split('.')[0]]})` : it
  }))
  return (
    <>
      <h3>Come nasce una parola</h3>
      <p className="muted">
        Ogni parola nuova prende l'inizio di una parola vera (la radice) e la fine di un'altra con lo stesso significato (la mescola). Le
        lingue da usare dipendono dal gruppo di significato.
      </p>
      <div className="lingua-campi">
        <label>
          <span>Vocali</span>
          <input value={f.vocali} onChange={(e) => setF({ vocali: e.target.value.replace(/\s/g, '') })} />
        </label>
        <label>
          <span>Lettere doppie da non spezzare</span>
          <TestoLista valore={f.gruppi} aria="Lettere doppie" onChange={(v) => setF({ gruppi: v })} />
        </label>
        <label>
          <span>Segno tra due vocali</span>
          <input value={f.separatore} maxLength={2} onChange={(e) => setF({ separatore: e.target.value.trim() })} placeholder="nessuno" />
        </label>
        <label>
          <span>Vocale tra troppe consonanti</span>
          <input value={f.appoggio} maxLength={2} onChange={(e) => setF({ appoggio: e.target.value.trim() })} />
        </label>
        <label>
          <span>Lunghezza giusta / massima</span>
          <span className="lingua-coppia">
            <Numero
              valore={f.lunghezza.ideale}
              aria="Lunghezza giusta"
              onChange={(n) => setF({ lunghezza: { ...f.lunghezza, ideale: n } })}
            />
            <Numero valore={f.lunghezza.max} aria="Lunghezza massima" onChange={(n) => setF({ lunghezza: { ...f.lunghezza, max: n } })} />
          </span>
        </label>
        <label>
          <span>Parole corte (grammaticali, numeri)</span>
          <span className="lingua-coppia">
            <Numero
              valore={f.corta.ideale}
              passo={0.5}
              aria="Lunghezza giusta delle parole corte"
              onChange={(n) => setF({ corta: { ...f.corta, ideale: n } })}
            />
            <Numero
              valore={f.corta.max}
              aria="Lunghezza massima delle parole corte"
              onChange={(n) => setF({ corta: { ...f.corta, max: n } })}
            />
          </span>
        </label>
        <label>
          <span>Parole vietate</span>
          <TestoLista valore={f.vietate} aria="Parole vietate" onChange={(v) => setF({ vietate: v })} />
        </label>
        <label>
          <span>Finali se la parola è già presa</span>
          <TestoLista valore={f.suffissi} aria="Finali" onChange={(v) => setF({ suffissi: v })} />
        </label>
      </div>
      <label className="lingua-check">
        <input type="checkbox" checked={f.finaleMorbido} onChange={(e) => setF({ finaleMorbido: e.target.checked })} />
        Finale morbido alla francese (-tr → -tre, -bl → -ble)
      </label>

      <h4>Gruppi di significato</h4>
      <p className="muted">
        Le parole sono divise per significato (persone, natura, azioni…). Per ogni gruppo scegli da quali lingue prendere{' '}
        <strong>l'inizio</strong> e <strong>la fine</strong> della parola nuova: si usa la prima lingua dell'elenco che ha la parola, poi la
        seconda, e così via. Nell'ultima colonna, quali tipi di parole vanno in quel gruppo.
      </p>
      <table className="lingua-griglia">
        <thead>
          <tr>
            <th>Gruppo</th>
            <th>Inizio della parola da</th>
            <th>Fine della parola da</th>
            <th>Tipi di parole</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {f.gruppiCampi.map((gr, i) => (
            <tr key={i}>
              <td>
                <input value={gr.nome} aria-label="Nome del gruppo" onChange={(e) => setGruppo(i, { nome: e.target.value })} />
              </td>
              <td>
                <ScegliVoci
                  valore={gr.radice}
                  opzioni={lingueOp}
                  aria="Aggiungi una lingua per l'inizio"
                  onChange={(v) => setGruppo(i, { radice: v })}
                />
              </td>
              <td>
                <ScegliVoci
                  valore={gr.mescola}
                  opzioni={lingueOp}
                  aria="Aggiungi una lingua per la fine"
                  onChange={(v) => setGruppo(i, { mescola: v })}
                />
              </td>
              <td>
                <ScegliVoci
                  valore={gr.campi}
                  opzioni={campiOp}
                  vuoto="tutto il resto"
                  aria="Aggiungi un tipo di parola"
                  onChange={(v) => setGruppo(i, { campi: v })}
                />
              </td>
              <td>
                <button
                  type="button"
                  className="piccolo"
                  title="Togli il gruppo"
                  onClick={() => setF({ gruppiCampi: f.gruppiCampi.filter((_, j) => j !== i) })}
                >
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="lingua-riga">
        <button
          type="button"
          title={titleWith(BS.langAdd, 'Aggiungi un gruppo')}
          {...buttonAttrs(BS.langAdd)}
          onClick={() => setF({ gruppiCampi: [...f.gruppiCampi, { nome: 'Nuovo gruppo', campi: [], radice: [], mescola: [] }] })}
        >
          + Gruppo
        </button>
        <label className="lingua-inline">
          Per tutto il resto:{' '}
          <select value={f.gruppoPredefinito} onChange={(e) => setF({ gruppoPredefinito: e.target.value })}>
            {f.gruppiCampi.map((gr) => (
              <option key={gr.nome}>{gr.nome}</option>
            ))}
          </select>
        </label>
      </div>
    </>
  )
}
