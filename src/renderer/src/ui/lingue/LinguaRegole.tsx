// Come funziona una lingua: grammatica del traduttore e, per le lingue automatiche, le regole della fusione
// e le lingue vere di partenza con la loro trascrizione.
import { useEffect, useState } from 'react'
import type { Grammatica } from '@shared/lingue/lingua'
import { NASCITA_BASE, type Fusione, type GruppoCampi, type Lettere, type Nascita, type Pezzo, type Ruolo } from '@shared/lingue/fusione'
import { CAMPI_WN, etichettaCampo, fontiPerForgia, suggerimentoCampo } from '@shared/lingue/generatore'
import { ScegliVoci, Sorgenti } from './LinguaSorgenti'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'
import type { Contesto } from './LinguaView'
import { ParoleSpeciali } from './ParoleSpeciali'
import { Coniugazioni } from './Coniugazioni'
import { RitocchiParola } from './RitocchiParola'

const parole = (s: string): string[] => s.split(/[\s,]+/).filter(Boolean)

export type Parte = 'grammatica' | 'coniugazioni' | 'finale' | 'sorgenti' | 'fusione' | 'fonti'
/** L'ultima scheda aperta in «Come funziona», per lingua (dura finché l'app è aperta). */
const ultimaParte = new Map<string, Parte>()

/** `parti`: solo queste parti (nella finestra «Come si traduce»), senza la spiegazione in cima. */
export function LinguaRegole({ ctx, parti: solo }: { ctx: Contesto; parti?: Parte[] }): React.JSX.Element {
  const { lingua } = ctx
  const auto = lingua.modo === 'automatica'
  const g = lingua.grammatica
  const setG = (p: Partial<Grammatica>): void => ctx.salva({ ...lingua, grammatica: { ...g, ...p } })
  const [parte, setParteState] = useState<Parte>(ultimaParte.get(ctx.id) ?? 'grammatica')
  const setParte = (p: Parte): void => {
    ultimaParte.set(ctx.id, p)
    setParteState(p)
  }
  const parti: [Parte, string][] = [
    ['grammatica', 'Grammatica'],
    ['coniugazioni', 'Coniugazioni'],
    ['finale', 'Parola finale'],
    ...(auto
      ? ([
          ['sorgenti', 'Lingue di partenza'],
          ['fusione', 'Come nasce una parola'],
          ['fonti', 'Fonti e licenze']
        ] as [Parte, string][])
      : [])
  ]
  const viste = solo ? parti.filter(([p]) => solo.includes(p)) : parti
  const attiva = viste.some(([p]) => p === parte) ? parte : viste[0][0]
  return (
    <div className="lingua-regole">
      {!solo && (
        <p className="muted">
          Qui si imposta come lavorano il traduttore{auto ? ' e il generatore' : ''}. Le regole della lingua spiegate a parole (pronuncia,
          grammatica, storia) scrivile nel testo della scheda.
        </p>
      )}
      <nav className="lingua-tabs lingua-sottotabs" role="tablist" aria-label="Parti di Come funziona">
        {viste.map(([p, nome]) => (
          <button key={p} type="button" role="tab" aria-selected={attiva === p} className={attiva === p ? 'on' : ''} onClick={() => setParte(p)}>
            {nome}
          </button>
        ))}
      </nav>

      {attiva === 'grammatica' && (
        <>
          <h3>Grammatica del traduttore</h3>
          <label className="lingua-check">
            <input type="checkbox" checked={g.togliArticoli} onChange={(e) => setG({ togliArticoli: e.target.checked })} />
            La lingua non ha articoli: «il, lo, la, un…» spariscono (tranne quelli fra le parole speciali)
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
          <ParoleSpeciali g={g} voci={lingua.voci} setG={setG} />
        </>
      )}
      {attiva === 'coniugazioni' && (
        <>
          <h3>Coniugazioni</h3>
          <Coniugazioni g={g} voci={lingua.voci} setG={setG} />
        </>
      )}
      {attiva === 'finale' && <RitocchiParola ctx={ctx} />}
      {attiva === 'sorgenti' && <Sorgenti ctx={ctx} />}
      {attiva === 'fusione' && lingua.fusione && <RegoleFusione ctx={ctx} f={lingua.fusione} />}
      {attiva === 'fonti' && (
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

const SILLABE_AUTO = [
  { id: 0, nome: 'da sole', spiega: 'Il motore prova più tagli e sceglie la parola di lunghezza giusta' },
  { id: 1, nome: '1' },
  { id: 2, nome: '2' },
  { id: 3, nome: '3' }
]
const INVERSIONI: { id: Nascita['inversione']; nome: string; spiega: string }[] = [
  { id: 'mai', nome: 'mai', spiega: "L'inizio viene sempre dalla radice, la fine dalla mescola" },
  { id: 'seSimile', nome: 'se troppo simile', spiega: 'Se la parola nuova somiglia troppo a una parola di partenza, si scambiano radice e mescola' },
  { id: 'anche', nome: 'anche', spiega: 'Le parole invertite si aggiungono come alternative' },
  { id: 'sempre', nome: 'sempre', spiega: "L'inizio viene dalla mescola e la fine dalla radice" }
]
/**
 * Quanto spesso esce ogni lingua di un ruolo, in %. Tutto vuoto = si usa l'ordine dell'elenco (la prima che ha la parola).
 * Le percentuali che non fanno 100 si riproporzionano.
 */
function Pesi({
  lingue,
  nomi,
  pesi,
  onChange,
  aria
}: {
  lingue: string[]
  nomi: Map<string, string>
  pesi?: Record<string, number>
  onChange: (p: Record<string, number> | undefined) => void
  aria: string
}): React.JSX.Element | null {
  if (lingue.length < 2) return null
  const p = pesi ?? {}
  const attivi = lingue.some((c) => (p[c] ?? 0) > 0)
  const tot = lingue.reduce((t, c) => t + (p[c] ?? 0), 0)
  const set = (c: string, v: number): void => {
    const n: Record<string, number> = {}
    for (const x of lingue) if (x === c ? v : p[x]) n[x] = x === c ? v : p[x]
    onChange(Object.values(n).some((x) => x > 0) ? n : undefined)
  }
  return (
    <div className="lingua-pesi" aria-label={aria}>
      {lingue.map((c) => (
        <label key={c} title={`Quanto spesso esce ${nomi.get(c) ?? c}`}>
          <span>{nomi.get(c) ?? c}</span>
          <input
            type="number"
            className="lingua-num"
            min={0}
            max={100}
            step={5}
            value={p[c] || ''}
            placeholder="—"
            aria-label={`${aria}: ${nomi.get(c) ?? c} in percentuale`}
            onChange={(e) => {
              const v = e.target.value === '' ? 0 : Math.round(Number(e.target.value))
              if (isFinite(v) && v >= 0 && v <= 100) set(c, v)
            }}
          />
          %
        </label>
      ))}
      <small className="muted">
        {!attivi
          ? 'senza percentuali: la prima lingua che ha la parola'
          : tot === 100
            ? 'a caso secondo le percentuali (la stessa parola esce sempre uguale)'
            : `le percentuali fanno ${tot}: si riproporzionano`}
      </small>
    </div>
  )
}

/** «lettere: da _ a _»: vuoto = nessun limite. */
function Intervallo({ valore, onChange, aria }: { valore?: Lettere; onChange: (l: Lettere | undefined) => void; aria: string }): React.JSX.Element {
  const v = valore ?? { min: 0, max: 0 }
  const set = (p: Partial<Lettere>): void => {
    const n = { ...v, ...p }
    onChange(n.min || n.max ? n : undefined)
  }
  const campo = (k: 'min' | 'max', nome: string): React.JSX.Element => (
    <input
      type="number"
      className="lingua-num"
      min={0}
      max={20}
      value={v[k] || ''}
      placeholder="—"
      aria-label={`${aria}: ${nome}`}
      onChange={(e) => {
        const n = e.target.value === '' ? 0 : Math.round(Number(e.target.value))
        if (isFinite(n) && n >= 0 && n <= 20) set({ [k]: n })
      }}
    />
  )
  return (
    <span className="lingua-intervallo" title="Lascia vuoto per non mettere limiti. Un suono scritto con più lettere (sh, kh…) conta come una.">
      <span className="lingua-etichetta">lettere: almeno</span>
      {campo('min', 'almeno')}
      <span className="lingua-etichetta">al massimo</span>
      {campo('max', 'al massimo')}
    </span>
  )
}

/** Parole di prova per vedere subito l'effetto delle scelte. */
const PROVE = ['casa', 'fuoco', 'cuore', 'notte', 'guerriero']

/** Sillabe, lingua di mezzo e inversione, con qualche parola di prova. */
function ComeSiSpezza({ ctx, f, setF }: { ctx: Contesto; f: Fusione; setF: (p: Partial<Fusione>) => void }): React.JSX.Element {
  const n = f.nascita ?? NASCITA_BASE
  const setN = (p: Partial<Nascita>): void => setF({ nascita: { ...n, ...p } })
  const motore = ctx.s.motore
  const prove = motore && ctx.voc
    ? PROVE.flatMap((w) => {
        const p = fontiPerForgia(ctx.voc, w)
        const r = p && motore.genera(p.fonti, p.lex, new Set(), w)
        return r ? [{ w, parola: r.parola, origine: r.origine }] : []
      })
    : []
  return (
    <div className="lingua-nascita">
      <h4>Come si spezzano le parole</h4>
      <div className="lingua-campi">
        <label>
          <span>Inizio: dalla radice</span>
          <span className="lingua-etichetta">sillabe</span>
          <Segmenti valore={n.sillabeRadice} scelte={SILLABE_AUTO} aria="Sillabe della radice" onChange={(v) => setN({ sillabeRadice: v })} />
          <Intervallo valore={n.lettereRadice} aria="Lettere della radice" onChange={(l) => setN({ lettereRadice: l })} />
        </label>
        <label>
          <span>Mezzo: dal centro della lingua di mezzo</span>
          <span className="lingua-etichetta">sillabe</span>
          <Segmenti valore={n.sillabeMezzo} scelte={SILLABE_AUTO.slice(1)} aria="Sillabe di mezzo" onChange={(v) => setN({ sillabeMezzo: v })} />
          <Intervallo valore={n.lettereMezzo} aria="Lettere di mezzo" onChange={(l) => setN({ lettereMezzo: l })} />
        </label>
        <label>
          <span>Fine: dalla mescola</span>
          <span className="lingua-etichetta">sillabe</span>
          <Segmenti valore={n.sillabeMescola} scelte={SILLABE_AUTO} aria="Sillabe della mescola" onChange={(v) => setN({ sillabeMescola: v })} />
          <Intervallo valore={n.lettereMescola} aria="Lettere della mescola" onChange={(l) => setN({ lettereMescola: l })} />
        </label>
        <label>
          <span>Inversione (inizio dalla mescola, fine dalla radice)</span>
          <Segmenti valore={n.inversione} scelte={INVERSIONI} aria="Inversione" onChange={(v) => setN({ inversione: v })} />
        </label>
        {n.inversione === 'seSimile' && (
          <label>
            <span>Troppo simile oltre il (%)</span>
            <input
              type="number"
              className="lingua-num"
              min={30}
              max={100}
              step={5}
              value={n.somiglianza}
              aria-label="Somiglianza massima in percentuale"
              onChange={(e) => {
                const v = Number(e.target.value)
                if (isFinite(v) && v >= 30 && v <= 100) setN({ somiglianza: v })
              }}
            />
          </label>
        )}
      </div>
      <p className="muted">
        La lingua di mezzo si sceglie per ogni gruppo, nella tabella più sotto (colonna «In mezzo»). Queste scelte valgono per le parole
        nuove: quelle già nel dizionario restano come sono (puoi rifarle dal dizionario).
      </p>
      {prove.length > 0 && (
        <table className="lingua-anteprima lingua-prove" aria-label="Parole di prova">
          <tbody>
            {prove.map((p) => (
              <tr key={p.w}>
                <td className="muted">{p.w}</td>
                <td className="lingua-parola">{p.parola}</td>
                <td className="muted">{p.origine}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

/** Le lettere da prendere dalla parola di ogni lingua (dalla posizione … alla …), con mischia e un esempio dal vivo. */
function ComeTagliare({ ctx, f, setF }: { ctx: Contesto; f: Fusione; setF: (p: Partial<Fusione>) => void }): React.JSX.Element {
  const [prova, setProva] = useState('io')
  const motore = ctx.s.motore
  const nomi = new Map((ctx.lingua.sorgenti ?? []).map((so) => [so.codice, so.nome]))
  const usate = [...new Set(f.gruppiCampi.flatMap((g) => [...g.radice, ...(g.mezzo ?? []), ...g.mescola]))].filter((c) => nomi.has(c))
  const pezzi = f.pezzi ?? {}
  const setPezzo = (c: string, p: Pezzo | null): void => {
    const n = { ...pezzi }
    if (p) n[c] = p
    else delete n[c]
    setF({ pezzi: Object.keys(n).length ? n : undefined })
  }
  const p = motore && ctx.voc ? fontiPerForgia(ctx.voc, prova) : null
  const corto = p?.lex === 'grammatica'
  const r = p && motore ? motore.genera(p.fonti, p.lex, new Set(), prova, corto) : null
  /** La parola della lingua con evidenziate le lettere prese. */
  const anteprima = (c: string): React.ReactNode => {
    const w = p?.fonti[c]
    if (!w || !motore) return <span className="muted">—</span>
    const t = motore.trascrivi(c, w)
    const sc = pezzi[c]
    if (!sc) return <span className="muted">{t}</span>
    const L = motore.lettere(t)
    const n = Math.max(1, sc.a - sc.da + 1)
    let i = Math.max(0, sc.da - 1)
    if (i + n > L.length) i = Math.max(0, L.length - n)
    return (
      <span>
        <span className="muted">{L.slice(0, i).join('')}</span>
        <strong className="lingua-preso">{L.slice(i, i + n).join('')}</strong>
        <span className="muted">{L.slice(i + n).join('')}</span>
      </span>
    )
  }
  const num = (c: string, k: 'da' | 'a', sc: Pezzo): React.JSX.Element => (
    <input
      type="number"
      className="lingua-num"
      min={1}
      max={30}
      value={sc[k]}
      aria-label={`${nomi.get(c)}: ${k === 'da' ? 'dalla posizione' : 'alla posizione'}`}
      onChange={(e) => {
        const v = Math.round(Number(e.target.value))
        if (!isFinite(v) || v < 1 || v > 30) return
        const n = { ...sc, [k]: v }
        if (n.da > n.a) {
          if (k === 'da') n.a = n.da
          else n.da = n.a
        }
        setPezzo(c, n)
      }}
    />
  )
  return (
    <div className="lingua-tagliare">
      <h4>Come tagliare le parole</h4>
      <p className="muted">
        Per ogni lingua puoi scegliere quali lettere prendere dalla sua parola: «dalla posizione 2 alla 4» prende la seconda, la terza e la
        quarta (un suono scritto con più lettere, come sh, conta uno). Le lingue senza scelta usano le sillabe impostate più sopra. Con
        «mischia» le lettere prese si rimescolano alternando consonanti e vocali; se più lingue della stessa parola sono mischiate, le loro
        lettere si mescolano anche fra loro. La stessa parola esce sempre uguale.
      </p>
      <label className="lingua-prova">
        <span className="lingua-etichetta">Parola di prova</span>
        <input value={prova} aria-label="Parola di prova" onChange={(e) => setProva(e.target.value)} />
      </label>
      <table className="lingua-anteprima lingua-pezzi" aria-label="Lettere da prendere per lingua">
        <tbody>
          {usate.map((c) => {
            const sc = pezzi[c]
            return (
              <tr key={c}>
                <td>{nomi.get(c)}</td>
                <td>
                  <label className="lingua-check">
                    <input type="checkbox" checked={!!sc} onChange={(e) => setPezzo(c, e.target.checked ? { da: 1, a: 3 } : null)} />
                    scegli le lettere
                  </label>
                </td>
                <td>
                  {sc ? (
                    <span className="lingua-coppia">
                      <span className="lingua-etichetta">dalla posizione</span>
                      {num(c, 'da', sc)}
                      <span className="lingua-etichetta">alla</span>
                      {num(c, 'a', sc)}
                      <label className="lingua-check">
                        <input type="checkbox" checked={!!sc.mischia} onChange={(e) => setPezzo(c, { ...sc, mischia: e.target.checked || undefined })} />
                        mischia
                      </label>
                    </span>
                  ) : (
                    <span className="muted">automatico (sillabe)</span>
                  )}
                </td>
                <td className="lingua-parola">{anteprima(c)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="lingua-imp-esempio">
        {!p ? (
          <>«{prova}» non è nel vocabolario.</>
        ) : r ? (
          <>
            {prova} → <strong>{r.parola}</strong> <span className="muted">({r.origine})</span>
          </>
        ) : null}
      </p>
    </div>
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

/** Suoni, unione dei pezzi, lunghezza e parole già prese: divise per argomento, con spiegazioni ed esempi. */
function Impostazioni({ ctx, f, setF }: { ctx: Contesto; f: Fusione; setF: (p: Partial<Fusione>) => void }): React.JSX.Element {
  const v0 = [...f.vocali][0] ?? 'a'
  const v1 = [...f.vocali][1] ?? 'e'
  const esempioDoppie = f.gruppi[0] ?? 'sh'
  return (
    <div className="lingua-impostazioni">
      <h4>I suoni della lingua</h4>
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

      <h4>Quando i pezzi si incontrano</h4>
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

      <h4>Quanto sono lunghe le parole</h4>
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

      <ComeTagliare ctx={ctx} f={f} setF={setF} />

      <h4>Parole da evitare</h4>
      <Imp
        titolo="Parole vietate"
        spiega="Il motore non creerà mai queste parole (per esempio perché in italiano vogliono già dire qualcosa). Separale con uno spazio."
      >
        <TestoLista valore={f.vietate} aria="Parole vietate" onChange={(v) => setF({ vietate: v })} />
      </Imp>
      <Imp
        titolo="Finali per le parole già prese"
        spiega="Se tutte le parole possibili sono già nel dizionario, si prende la migliore e le si aggiunge la prima di queste finali che la rende nuova."
        esempio={f.suffissi[0] ? <>Esempio: <em>kelvar</em> già presa → <strong>kelvar{f.suffissi[0]}</strong></> : undefined}
      >
        <TestoLista valore={f.suffissi} aria="Finali per le parole già prese" onChange={(v) => setF({ suffissi: v })} />
      </Imp>
    </div>
  )
}

function RegoleFusione({ ctx, f }: { ctx: Contesto; f: Fusione }): React.JSX.Element {
  const { lingua } = ctx
  const setF = (p: Partial<Fusione>): void => ctx.salva({ ...lingua, fusione: { ...f, ...p } })
  const setGruppo = (i: number, p: Partial<GruppoCampi>): void =>
    setF({ gruppiCampi: f.gruppiCampi.map((x, j) => (j === i ? { ...x, ...p } : x)) })
  const lingueOp = (lingua.sorgenti ?? []).map((s) => ({ id: s.codice, nome: s.nome }))
  const nomi = new Map(lingueOp.map((o) => [o.id, o.nome]))
  const setPesi = (i: number, ruolo: Ruolo, p: Record<string, number> | undefined): void => {
    const pesi = { ...(f.gruppiCampi[i].pesi ?? {}) }
    if (p) pesi[ruolo] = p
    else delete pesi[ruolo]
    setGruppo(i, { pesi: Object.keys(pesi).length ? pesi : undefined })
  }
  const campiOp = Object.keys(CAMPI_WN).map((id) => ({ id, nome: etichettaCampo(id), esempi: suggerimentoCampo(id) }))
  return (
    <>
      <h3>Come nasce una parola</h3>
      <p className="muted">
        Ogni parola nuova prende l'inizio di una parola vera (la radice) e la fine di un'altra con lo stesso significato (la mescola); se
        vuoi, in mezzo una sillaba da una terza lingua. Le lingue da usare dipendono dal gruppo di significato.
      </p>
      <ComeSiSpezza ctx={ctx} f={f} setF={setF} />
      <Impostazioni ctx={ctx} f={f} setF={setF} />

      <h4>Gruppi di significato</h4>
      <p className="muted">
        Le parole sono divise per significato (persone, natura, azioni…). Per ogni gruppo scegli da quali lingue prendere{' '}
        <strong>l'inizio</strong> e <strong>la fine</strong> della parola nuova: si usa la prima lingua dell'elenco che ha la parola, poi la
        seconda, e così via. Con due o più lingue puoi dare le <strong>percentuali</strong> (es. inglese 20%, francese 80%): la lingua
        esce a caso secondo quelle, ma la stessa parola esce sempre uguale. Nell'ultima colonna, quali tipi di parole vanno in quel gruppo.
      </p>
      <table className="lingua-griglia">
        <thead>
          <tr>
            <th>Gruppo</th>
            <th>Inizio della parola da</th>
            <th title="Facoltativa: una sillaba dal centro di una parola di questa lingua, messa tra l'inizio e la fine">In mezzo (facoltativa)</th>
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
                <Pesi lingue={gr.radice} nomi={nomi} pesi={gr.pesi?.radice} aria="Quanto spesso, per l'inizio" onChange={(p) => setPesi(i, 'radice', p)} />
              </td>
              <td>
                <ScegliVoci
                  valore={gr.mezzo ?? []}
                  opzioni={lingueOp}
                  vuoto="nessuna"
                  aria="Aggiungi una lingua di mezzo"
                  onChange={(v) => setGruppo(i, { mezzo: v.length ? v : undefined })}
                />
                <Pesi lingue={gr.mezzo ?? []} nomi={nomi} pesi={gr.pesi?.mezzo} aria="Quanto spesso, in mezzo" onChange={(p) => setPesi(i, 'mezzo', p)} />
              </td>
              <td>
                <ScegliVoci
                  valore={gr.mescola}
                  opzioni={lingueOp}
                  aria="Aggiungi una lingua per la fine"
                  onChange={(v) => setGruppo(i, { mescola: v })}
                />
                <Pesi lingue={gr.mescola} nomi={nomi} pesi={gr.pesi?.mescola} aria="Quanto spesso, per la fine" onChange={(p) => setPesi(i, 'mescola', p)} />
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
