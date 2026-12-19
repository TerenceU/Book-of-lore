// Come funziona una lingua: un percorso a passi con le stesse tappe del viaggio di una parola (da dove vengono le parole,
// come si riscrivono, quali pezzi, come si uniscono, lunghezza, parola finale, traduttore). Accanto, una prova che si aggiorna.
import { useEffect, useMemo, useRef, useState } from 'react'
import { parziale, testoParziale, type Parziale } from './parziali'
import { allineaDizionario, type Grammatica, type Voce } from '@shared/lingue/lingua'
import type { Fusione } from '@shared/lingue/fusione'
import { fontiPerForgia } from '@shared/lingue/generatore'
import { testoDi } from '@shared/lingue/traduttore'
import { viaggioVoce, type Tappa } from '@shared/lingue/viaggio'
import { PassoOrigine } from './PassoOrigine'
import { PassoRiscrittura } from './PassoRiscrittura'
import { PassoPezzi } from './PassoPezzi'
import type { Contesto } from './LinguaView'
import { ParoleSpeciali } from './ParoleSpeciali'
import { Coniugazioni } from './Coniugazioni'
import { RitocchiParola } from './RitocchiParola'
import { ViaggioParola } from './ViaggioParola'
import { ViaggioFrase } from './ViaggioTradotto'
import { Modal } from '../dialogs'

const parole = (s: string): string[] => s.split(/[\s,]+/).filter(Boolean)

/** I passi di Come funziona, nell'ordine del viaggio di una parola. */
export type Passo = 'fonti' | 'riscrittura' | 'pezzi' | 'unione' | 'lunghezza' | 'finale' | 'traduttore'
const PASSI: { id: Passo; nome: string; corto: string; spiega: string; auto?: boolean }[] = [
  { id: 'fonti', nome: 'Da dove vengono le parole', corto: 'Origine', spiega: 'Le lingue vere da cui nascono le parole, e quali lingue danno l’inizio e la fine per ogni gruppo di significato.', auto: true },
  { id: 'riscrittura', nome: 'Come si riscrivono', corto: 'Riscrittura', spiega: 'Ogni parola vera si riscrive con le lettere della tua lingua.', auto: true },
  { id: 'pezzi', nome: 'Quali pezzi prendere', corto: 'Pezzi', spiega: 'Quanto prendere da ogni parola vera.', auto: true },
  { id: 'unione', nome: 'Come si uniscono', corto: 'Unione', spiega: 'Cosa succede dove due pezzi si toccano.', auto: true },
  { id: 'lunghezza', nome: 'Lunghezza e parole vietate', corto: 'Lunghezza', spiega: 'Quanto sono lunghe le parole e quali non devono uscire mai.', auto: true },
  { id: 'finale', nome: 'Parola finale', corto: 'Parola finale', spiega: 'Lettere che cambiano alla fine, sulla parola finita o dove si uniscono i pezzi.' },
  { id: 'traduttore', nome: 'Il traduttore', corto: 'Traduttore', spiega: 'Parole speciali, articoli e coniugazioni: come si traduce una frase.' }
]
/** L'ultimo passo aperto e l'ultima prova, per lingua (durano finché l'app è aperta). */
const ultimoPasso = new Map<string, Passo>()
const ultimaProva = new Map<string, string>()

/**
 * Come funziona. `passi`: solo questi passi (la finestra «Come si traduce»); `conProva`: la prova accanto (di base sì).
 */
export function LinguaRegole({ ctx, passi: solo, conProva = true }: { ctx: Contesto; passi?: Passo[]; conProva?: boolean }): React.JSX.Element {
  const { lingua } = ctx
  const auto = lingua.modo === 'automatica' && !!lingua.fusione
  const g = lingua.grammatica
  const setG = (p: Partial<Grammatica>): void => ctx.salva({ ...lingua, grammatica: { ...g, ...p } })
  const f = lingua.fusione
  const setF = (p: Partial<Fusione>): void => {
    if (f) ctx.salva({ ...lingua, fusione: { ...f, ...p } })
  }
  const viste = PASSI.filter((p) => (auto || !p.auto) && (!solo || solo.includes(p.id)))
  const [passoS, setPassoS] = useState<Passo>(ultimoPasso.get(ctx.id) ?? viste[0].id)
  const n = Math.max(0, viste.findIndex((p) => p.id === passoS))
  const passo = viste[n]
  const vai = (k: number): void => {
    ultimoPasso.set(ctx.id, viste[k].id)
    setPassoS(viste[k].id)
  }
  const [prova, setProvaS] = useState(() => ultimaProva.get(ctx.id) ?? (auto ? 'casa' : ''))
  const setProva = (t: string): void => {
    ultimaProva.set(ctx.id, t)
    setProvaS(t)
  }
  const [licenze, setLicenze] = useState(false)
  return (
    <div className={'lingua-regole' + (conProva ? ' con-prova' : '')}>
      <div className="lingua-testa-fissa">
      <nav className="lingua-percorso" role="tablist" aria-label="Passi di Come funziona">
        {viste.map((p, i) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={i === n}
            className={i === n ? 'on' : i < n ? 'fatto' : ''}
            title={`${p.nome}: ${p.spiega}`}
            onClick={() => vai(i)}
          >
            <span className="lingua-passo-num">{i + 1}</span>
            <span className="lingua-passo-nome">{p.corto}</span>
          </button>
        ))}
      </nav>
      {conProva && (
        <BarraProva
          ctx={ctx}
          passo={passo}
          prima={viste[n - 1] ?? null}
          indice={n}
          prova={prova}
          setProva={setProva}
          dopo={viste[n + 1]?.nome ?? null}
          onAvanti={() => n < viste.length - 1 && vai(n + 1)}
        />
      )}
      </div>
      <div className="lingua-passo-corpo">
        <div className="lingua-passo">
          <h3>
            {n + 1}. {passo.nome}
          </h3>
          <p className="muted">{passo.spiega}</p>
          {passo.id === 'fonti' && f && (
            <>
              <PassoOrigine ctx={ctx} />
            </>
          )}
          {passo.id === 'riscrittura' && f && (
            <>
              <PassoRiscrittura ctx={ctx} />
              <Suoni f={f} setF={setF} />
            </>
          )}
          {passo.id === 'pezzi' && f && <PassoPezzi ctx={ctx} prova={prova} />}
          {passo.id === 'unione' && f && <ComeSiUniscono ctx={ctx} f={f} setF={setF} />}
          {passo.id === 'lunghezza' && f && <LunghezzaEVietate f={f} setF={setF} />}
          {passo.id === 'finale' && <RitocchiParola ctx={ctx} />}
          {passo.id === 'traduttore' && (
            <>
              <label className="lingua-check">
                <input type="checkbox" checked={g.togliArticoli} onChange={(e) => setG({ togliArticoli: e.target.checked })} />
                La lingua non ha articoli: «il, lo, la, un…» spariscono (tranne quelli fra le parole speciali)
              </label>
              <ParoleSpeciali g={g} voci={lingua.voci} setG={setG} />
              <details className="lingua-avanzate">
                <summary>Coniugazioni</summary>
                <Coniugazioni g={g} voci={lingua.voci} setG={setG} />
              </details>
              <details className="lingua-avanzate">
                <summary>Avanzate</summary>
                <label className="lingua-check">
                  <input type="checkbox" checked={g.elisione} onChange={(e) => setG({ elisione: e.target.checked })} />
                  Davanti a vocale i prefissi si accorciano (de + amor → d'amor)
                </label>
                {lingua.modo === 'automatica' && (
                  <label className="lingua-check">
                    <input type="checkbox" checked={g.numeriComposti} onChange={(e) => setG({ numeriComposti: e.target.checked })} />
                    Numeri composti dai numeri base del dizionario (uno…dieci, cento, mille)
                  </label>
                )}
              </details>
            </>
          )}
          <div className="lingua-riga lingua-passo-giu">
            {n > 0 && (
              <button type="button" onClick={() => vai(n - 1)}>
                ← {viste[n - 1].nome}
              </button>
            )}
            {n < viste.length - 1 && (
              <button type="button" className="primary" onClick={() => vai(n + 1)}>
                {viste[n + 1].nome} →
              </button>
            )}
            {auto && conProva && (
              <button type="button" className="link lingua-licenze-link" onClick={() => setLicenze(true)}>
                Fonti e licenze
              </button>
            )}
          </div>
        </div>
      </div>
      {licenze && (
        <Modal title="Fonti e licenze" onClose={() => setLicenze(false)} wide>
          <p className="lingua-licenze">
            {ctx.voc?.licenze ??
              "Il vocabolario delle lingue vere viene da Strong's Hebrew Dictionary, Thesaurus Linguae Aegyptiae, FinnWordNet, IceWordNet, WOLF, MultiWordNet, ItalWordNet e Princeton WordNet."}
          </p>
          <div className="modal-buttons">
            <button type="button" onClick={() => setLicenze(false)}>
              Chiudi
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

/** Come nascerebbe adesso una parola italiana, con le impostazioni di ora (senza guardare il dizionario). */
export function nascitaDiProva(ctx: Contesto, w: string): { tappe: Tappa[]; parola: string } | null {
  const motore = ctx.s.motore
  const p = fontiPerForgia(ctx.voc, w)
  if (!motore || !p) return null
  const corto = p.lex === 'grammatica' || p.lex === 'noun.quantity'
  const g = motore.genera(p.fonti, p.lex, new Set(), w, corto)
  if (!g) return null
  const v: Voce = { it: w, parola: g.parola, fonti: p.fonti, lex: p.lex, origine: g.origine }
  // le regole sulla parola finale, come nel dizionario
  const pronta = allineaDizionario({ ...ctx.lingua, voci: [v] }, []).voci[0]
  return { tappe: viaggioVoce(pronta, motore, ctx.lingua.grammatica.ritocchi), parola: pronta.parola }
}

/** I parziali di più parole, uno dopo l'altro: testo, parole vere per lingua, o pezzi. */
function Parziali({ pp }: { pp: Parziale[] }): React.JSX.Element {
  return (
    <span className="bp-parziali">
      {pp.map((p, i) =>
        p.tipo === 'testo' ? (
          <span key={i} className={'bp-testo' + (p.manca ? ' manca' : '')}>
            {p.testo || '…'}
          </span>
        ) : p.tipo === 'pezzi' ? (
          <span key={i} className="bp-pezzi">
            {p.pezzi.map((x, j) => (
              <span key={j}>
                {j > 0 && <span className="bp-piu">+</span>}
                <span className="bp-pezzo">{x}</span>
              </span>
            ))}
          </span>
        ) : (
          <span key={i} className="bp-lingue">
            {p.lingue.map((l, j) => (
              <span key={j} className="bp-lingua" title={l.ruolo}>
                <span className="bp-sigla">{l.sigla}</span> {l.testo}
              </span>
            ))}
          </span>
        )
      )}
    </span>
  )
}

/**
 * La barra fissa in cima a ogni passo. Sopra la parola (o frase) di partenza, da cambiare quando si vuole; sotto, com'era
 * dopo il passo prima → freccia → com'è dopo questo passo. Andando avanti il risultato scorre a sinistra e diventa il
 * punto di partenza del passo dopo: come il viaggio della parola, una tappa per volta. La freccia porta al passo dopo.
 */
function BarraProva({
  ctx,
  passo,
  prima,
  indice,
  prova,
  setProva,
  dopo,
  onAvanti
}: {
  ctx: Contesto
  passo: { id: Passo; nome: string; corto: string }
  prima: { id: Passo; nome: string; corto: string } | null
  indice: number
  prova: string
  setProva: (t: string) => void
  dopo: string | null
  onAvanti: () => void
}): React.JSX.Element {
  const [viaggio, setViaggio] = useState(false)
  const nascere = !!ctx.s.motore
  const parole = prova.trim().toLowerCase().split(/[^\p{L}'’]+/u).filter(Boolean).slice(0, 6)
  const nascite = useMemo(
    () => (nascere ? parole.map((w) => ({ w, n: nascitaDiProva(ctx, w) })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nascere, prova, ctx.lingua, ctx.s, ctx.voc]
  )
  const r = useMemo(() => (prova.trim() ? ctx.s.traduttore.daItaliano(prova) : null), [prova, ctx.s])
  const parzialiDi = (id: Passo | null): Parziale[] => {
    if (!id) return [{ tipo: 'testo', testo: prova.trim() }]
    if (id === 'traduttore' || !nascere) return [{ tipo: 'testo', testo: r ? testoDi(r, false) : '' }]
    return nascite.map(({ n }) => (n ? parziale(n.tappe, id) : { tipo: 'testo', testo: '?', manca: true }))
  }
  const ora = parzialiDi(passo.id)
  // da che parte si è mosso il passo: avanti il risultato scorre a sinistra, indietro torna a destra
  const prec = useRef(indice)
  const verso = indice > prec.current ? 'avanti' : indice < prec.current ? 'indietro' : ''
  useEffect(() => {
    prec.current = indice
  }, [indice])
  const frase = parole.length > 1 || passo.id === 'traduttore' || !nascere
  return (
    <div className="lingua-barra">
      <div className="lingua-barra-origine">
        <input
          value={prova}
          aria-label="Prova"
          placeholder={nascere ? 'Una parola o una frase in italiano…' : 'Una frase in italiano…'}
          onChange={(e) => setProva(e.target.value)}
        />
        {prova.trim() && (
          <button type="button" className="piccolo" aria-expanded={viaggio} onClick={() => setViaggio(!viaggio)}>
            {viaggio ? '▾' : '▸'} Tutto il viaggio
          </button>
        )}
      </div>
      <div key={passo.id} className={'lingua-barra-riga ' + verso}>
        <div className="lingua-barra-prima">
          <span className="bp-nome">{prima ? `dopo «${prima.corto}»` : 'Italiano'}</span>
          <Parziali pp={parzialiDi(prima?.id ?? null)} />
        </div>
        <button type="button" className="lingua-barra-freccia" disabled={!dopo} title={dopo ? `Passo dopo: ${dopo}` : 'È l’ultimo passo'} onClick={onAvanti}>
          →
        </button>
        <div className="lingua-barra-dopo">
          <span className="bp-nome">dopo «{passo.corto}»</span>
          <output className="lingua-barra-esito" aria-label="Come diventa" title={ora.map(testoParziale).join(' ')}>
            <Parziali pp={ora} />
          </output>
        </div>
      </div>
      {viaggio && prova.trim() && (
        <div className="lingua-barra-viaggio">
          {frase
            ? r && <ViaggioFrase ctx={ctx} r={r} />
            : nascite.map(({ w, n }) => (
                <div key={w} className="lingua-prova-parola">
                  <strong>
                    {w} → {n ? n.parola : '—'}
                  </strong>
                  {n ? <ViaggioParola tappe={n.tappe} regole={ctx.lingua.grammatica.ritocchi} /> : <p className="muted">«{w}» non è nel vocabolario delle lingue vere.</p>}
                </div>
              ))}
        </div>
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

/** Una scelta fra pochi valori, a pulsanti (niente menu a tendina). */
function Segmenti<T extends string | number>({
  valore,
  scelte,
  onChange,
  aria
}: {
  valore: T
  scelte: { id: T; nome: string; spiega?: string }[]
  onChange: (v: T) => void
  aria: string
}): React.JSX.Element {
  return (
    <span className="lingua-segmenti" role="radiogroup" aria-label={aria}>
      {scelte.map((c) => (
        <button
          key={String(c.id)}
          type="button"
          role="radio"
          aria-checked={valore === c.id}
          className={valore === c.id ? 'on' : ''}
          title={c.spiega}
          onClick={() => onChange(c.id)}
        >
          {c.nome}
        </button>
      ))}
    </span>
  )
}

/** Una impostazione: a sinistra il nome e il comando, a destra a cosa serve e un esempio con le regole di adesso. */
function Imp({ titolo, spiega, esempio, children }: { titolo: string; spiega: React.ReactNode; esempio?: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="lingua-imp">
      <div className="lingua-imp-comando">
        <strong>{titolo}</strong>
        {children}
      </div>
      <div className="lingua-imp-spiega">
        <p>{spiega}</p>
        {esempio && <p className="lingua-imp-esempio">{esempio}</p>}
      </div>
    </div>
  )
}

/** «a + b → risultato», con le regole di unione di adesso. */
function Unione({ a, b, ctx }: { a: string; b: string; ctx: Contesto }): React.JSX.Element | null {
  const m = ctx.s.motore
  if (!m) return null
  return (
    <>
      Esempio: <em>{a}</em> + <em>{b}</em> → <strong>{m.fondi(a, b)}</strong>
    </>
  )
}

/** Passo 2 (in fondo): i suoni della lingua, che decidono come si contano le sillabe. */
function Suoni({ f, setF }: { f: Fusione; setF: (p: Partial<Fusione>) => void }): React.JSX.Element {
  const esempioDoppie = f.gruppi[0] ?? 'sh'
  return (
    <details className="lingua-avanzate lingua-impostazioni">
      <summary>Avanzate: i suoni della tua lingua</summary>
      <Imp
        titolo="Vocali"
        spiega="Le lettere che contano come vocali. Servono a contare le sillabe e a capire dove tagliare le parole vere. Se la tua lingua usa anche y, å, ê… aggiungile qui."
        esempio={<>Adesso: {[...f.vocali].join(' · ')}</>}
      >
        <input value={f.vocali} aria-label="Vocali" onChange={(e) => setF({ vocali: e.target.value.replace(/\s/g, '') })} />
      </Imp>
      <Imp
        titolo="Suoni scritti con più lettere"
        spiega="Gruppi di lettere che fanno un suono solo: non vengono mai tagliati a metà. Scrivili separati da uno spazio."
        esempio={<>Con «{esempioDoppie}» la parola non si spezza mai tra {[...esempioDoppie].join(' e ')}.</>}
      >
        <TestoLista valore={f.gruppi} aria="Suoni scritti con più lettere" onChange={(v) => setF({ gruppi: v })} />
      </Imp>

    </details>
  )
}

/** Passo 4: cosa succede dove due pezzi si toccano. */
function ComeSiUniscono({ ctx, f, setF }: { ctx: Contesto; f: Fusione; setF: (p: Partial<Fusione>) => void }): React.JSX.Element {
  const v0 = [...f.vocali][0] ?? 'a'
  const v1 = [...f.vocali][1] ?? 'e'
  return (
    <div className="lingua-impostazioni">
      <Imp
        titolo="Segno tra due vocali"
        spiega="Se un pezzo finisce con una vocale e il pezzo dopo comincia con una vocale diversa, in mezzo si mette questo segno (un apostrofo, un trattino…). Lascialo vuoto per attaccarle."
        esempio={<Unione a={'t' + v0} b={v1 + 'mo'} ctx={ctx} />}
      >
        <input value={f.separatore} maxLength={2} aria-label="Segno tra due vocali" onChange={(e) => setF({ separatore: e.target.value.trim() })} placeholder="nessuno" />
      </Imp>
      <Imp
        titolo="Vocale tra troppe consonanti"
        spiega="Se unendo i pezzi si incontrano più di due consonanti di fila, in mezzo si mette questa vocale, così la parola si può pronunciare."
        esempio={<Unione a="kirk" b="stal" ctx={ctx} />}
      >
        <input value={f.appoggio} maxLength={2} aria-label="Vocale tra troppe consonanti" onChange={(e) => setF({ appoggio: e.target.value.trim() })} />
      </Imp>
      <Imp
        titolo="Finale morbido"
        spiega="Le parole che finiscono con una consonante seguita da r o l prendono la vocale in fondo, alla francese."
        esempio={<Unione a="mai" b="tr" ctx={ctx} />}
      >
        <label className="lingua-check">
          <input type="checkbox" checked={f.finaleMorbido} onChange={(e) => setF({ finaleMorbido: e.target.checked })} />
          attivo
        </label>
      </Imp>

    </div>
  )
}

const TAGLI: { id: NonNullable<Fusione['taglio']>; nome: string; spiega: string }[] = [
  { id: 'centro', nome: 'al centro', spiega: 'Restano l’inizio e la fine' },
  { id: 'fine', nome: 'in fondo', spiega: 'Resta l’inizio' },
  { id: 'scarta', nome: 'scartala', spiega: 'Si cerca un’altra parola' }
]

/** Passo 5: quanto sono lunghe le parole e quali non devono uscire mai. */
function LunghezzaEVietate({ f, setF }: { f: Fusione; setF: (p: Partial<Fusione>) => void }): React.JSX.Element {
  return (
    <div className="lingua-impostazioni">
      <Imp
        titolo="Parole normali (lettere)"
        spiega="Fra le parole possibili si preferisce quella più vicina alla lunghezza giusta. Se una parola finita supera la massima, si accorcia togliendo lettere dal centro: per decidere tu cosa tenere, usa «Come tagliare le parole» qui sotto."
        esempio={<>Adesso: meglio {f.lunghezza.ideale} lettere, mai più di {f.lunghezza.max}.</>}
      >
        <span className="lingua-coppia">
          <span className="lingua-etichetta">giusta</span>
          <Numero valore={f.lunghezza.ideale} aria="Lunghezza giusta" onChange={(n) => setF({ lunghezza: { ...f.lunghezza, ideale: n } })} />
          <span className="lingua-etichetta">massima</span>
          <Numero valore={f.lunghezza.max} aria="Lunghezza massima" onChange={(n) => setF({ lunghezza: { ...f.lunghezza, max: n } })} />
        </span>
      </Imp>
      <Imp
        titolo="Parole corte (lettere)"
        spiega="Lo stesso per le parole grammaticali (e, di, non…) e i numeri, che di solito conviene tenere brevi."
        esempio={<>Adesso: meglio {f.corta.ideale} lettere, mai più di {f.corta.max}.</>}
      >
        <span className="lingua-coppia">
          <span className="lingua-etichetta">giusta</span>
          <Numero valore={f.corta.ideale} passo={0.5} aria="Lunghezza giusta delle parole corte" onChange={(n) => setF({ corta: { ...f.corta, ideale: n } })} />
          <span className="lingua-etichetta">massima</span>
          <Numero valore={f.corta.max} aria="Lunghezza massima delle parole corte" onChange={(n) => setF({ corta: { ...f.corta, max: n } })} />
        </span>
      </Imp>

      <Imp
        titolo="Parole vietate"
        spiega="Il motore non creerà mai queste parole (per esempio perché in italiano vogliono già dire qualcosa). Separale con uno spazio."
      >
        <TestoLista valore={f.vietate} aria="Parole vietate" onChange={(v) => setF({ vietate: v })} />
      </Imp>
      <details className="lingua-avanzate">
        <summary>Avanzate</summary>
        <Imp titolo="Parola troppo lunga" spiega="Se una parola finita supera la lunghezza massima: dove si accorcia.">
          <Segmenti valore={f.taglio ?? 'centro'} scelte={TAGLI} aria="Parola troppo lunga" onChange={(v) => setF({ taglio: v })} />
        </Imp>
        <Imp
          titolo="Finali per le parole già prese"
          spiega="Se tutte le parole possibili sono già nel dizionario, si prende la migliore e le si aggiunge la prima di queste finali che la rende nuova."
          esempio={f.suffissi[0] ? <>Esempio: <em>kelvar</em> già presa → <strong>kelvar{f.suffissi[0]}</strong></> : undefined}
        >
          <TestoLista valore={f.suffissi} aria="Finali per le parole già prese" onChange={(v) => setF({ suffissi: v })} />
        </Imp>
      </details>
    </div>
  )
}
