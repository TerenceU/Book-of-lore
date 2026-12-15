// Il disegno del viaggio di una parola: le parole vere di partenza una accanto all'altra (con le lettere prese e
// quelle scartate) che convergono nell'unione, poi le tappe in fila con cosa cambia a ognuna, fino alla parola finale.
// Lo stesso disegno serve in Come funziona, Traduci e Dizionario.
import { DOVE_RITOCCO, type Ritocco } from '@shared/lingue/ritocchi'
import { differenza, dividiViaggio, NOMI_TAPPE, spezzaPezzo, type Ruolo, type Tappa } from '@shared/lingue/viaggio'

const RUOLI: Record<Ruolo, string> = { inizio: "dà l'inizio", mezzo: 'dà il mezzo', fine: 'dà la fine', tutta: 'dà tutta la parola' }

const FORME: Record<Extract<Tappa, { tipo: 'italiano' }>['forma'], string> = {
  parola: 'parola del dizionario',
  locuzione: 'più parole insieme, nel dizionario',
  forma: 'una forma (coniugata, plurale…)',
  dedotta: 'dedotta da una parola simile: da controllare',
  numero: 'numero composto',
  speciale: 'parola speciale rimasta da sola',
  nome: 'nome proprio: resta com’è',
  mancante: 'manca nel dizionario'
}

const SPECIALI: Record<Extract<Tappa, { tipo: 'attacco' }>['speciale'], string> = {
  prefisso: 'si attacca davanti',
  suffisso: 'si attacca dietro',
  legame: 'lega due parole',
  articolo: 'articolo attaccato'
}

/** Due forme con le lettere che cambiano in evidenza: «prima» con le tolte barrate, «dopo» con le nuove. */
export function Cambio({ prima, dopo }: { prima: string; dopo: string }): React.JSX.Element {
  const d = differenza(prima, dopo)
  return (
    <span className="vg-cambio">
      <span className="vg-prima">
        {d.inizio}
        {d.via && <del>{d.via}</del>}
        {d.fine}
      </span>
      <span className="vg-freccia" aria-hidden>
        →
      </span>
      <b className="vg-dopo">
        {d.inizio}
        {d.nuovo && <ins>{d.nuovo}</ins>}
        {d.fine}
      </b>
    </span>
  )
}

function nomeRegola(r: Ritocco | undefined, i: number): string {
  if (!r) return `regola ${i + 1}`
  const dove = DOVE_RITOCCO.find((d) => d.id === r.dove)?.nome ?? ''
  return `${r.da} → ${r.a || '(niente)'} ${dove.toLowerCase()}`.trim()
}

/** Una tappa del tronco: titolo, cosa cambia, perché. */
function Corpo({ t, regole, compatto }: { t: Tappa; regole?: Ritocco[]; compatto?: boolean }): React.JSX.Element | null {
  switch (t.tipo) {
    case 'riscrittura':
      return (
        <>
          <Cambio prima={t.da} dopo={t.a} />
          {!compatto && <Passi passi={t.passi} />}
        </>
      )
    case 'pezzo':
      return <Pezzo t={t} compatto={compatto} />
    case 'mischia':
      return (
        <span className="vg-cambio">
          <Pezzi pezzi={t.prima} />
          <span className="vg-freccia">→</span>
          <Pezzi pezzi={t.dopo} />
        </span>
      )
    case 'unione':
      return (
        <>
          <span className="vg-cambio">
            <Pezzi pezzi={t.pezzi} />
            <span className="vg-freccia">→</span>
            <b className="vg-dopo">{t.parola}</b>
          </span>
          {t.cambi.length > 0 && (
            <ul className="vg-note">
              {t.cambi.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          )}
        </>
      )
    case 'taglio':
      return (
        <>
          <Cambio prima={t.prima} dopo={t.dopo} />
          <p className="vg-nota">troppo lunga: tagliata {t.come === 'centro' ? 'al centro' : 'in fondo'}</p>
        </>
      )
    case 'allungata':
      return (
        <>
          <Cambio prima={t.prima} dopo={t.dopo} />
          <p className="vg-nota">le fusioni erano già tutte prese: si aggiunge «{t.suffisso}»</p>
        </>
      )
    case 'parolaFinale':
      return (
        <>
          <Cambio prima={t.prima} dopo={t.dopo} />
          <ul className="vg-note">
            {t.regole.map((r, i) => (
              <li key={i}>
                {nomeRegola(regole?.[r.indice], r.indice)}: <Cambio prima={r.prima} dopo={r.dopo} />
              </li>
            ))}
          </ul>
        </>
      )
    case 'origine':
      return (
        <>
          {t.testo && <p className="vg-scritta">{t.testo}</p>}
          <p className="vg-nota">
            {t.perche === 'aMano'
              ? 'Scritta a mano: non ha parole di partenza da seguire.'
              : 'Con le impostazioni di oggi non nascerebbe più così: resta come è stata fatta allora.'}
          </p>
        </>
      )
    case 'dizionario':
      return <b className="vg-finale">{t.parola}</b>
    case 'italiano':
      return (
        <>
          <b className="vg-it">{t.testo}</b>
          <p className={`vg-nota${t.forma === 'dedotta' || t.forma === 'mancante' ? ' vg-attenzione' : ''}`}>
            {FORME[t.forma]}
            {t.spiega ? ` · ${t.spiega}` : ''}
          </p>
        </>
      )
    case 'voce':
      return (
        <>
          <span className="vg-cambio">
            <span className="vg-prima">{t.it}</span>
            <span className="vg-freccia">→</span>
            <b className="vg-dopo">{t.grezza ?? t.parola}</b>
          </span>
          {t.grezza && t.grezza !== t.parola && <p className="vg-nota">nel dizionario è «{t.parola}»: le regole sulla parola finale tornano alla fine</p>}
        </>
      )
    case 'coniugazione':
      return (
        <>
          <Cambio prima={t.prima} dopo={t.dopo} />
          <p className="vg-nota">
            {t.tempo}
            {t.persona ? `, ${t.persona}` : ''}
            {t.inizio ? ` · davanti «${t.inizio}»` : ''}
            {t.fine ? ` · dietro «${t.fine}»` : ''}
          </p>
        </>
      )
    case 'articolo':
      return (
        <>
          <Cambio prima={t.prima} dopo={t.dopo} />
          <p className="vg-nota">per «{t.italiano}»</p>
        </>
      )
    case 'attacco':
      return (
        <>
          <Cambio prima={t.prima} dopo={t.dopo} />
          <p className="vg-nota">
            «{t.italiano}» = «{t.pezzo}», {SPECIALI[t.speciale]}
            {t.elisione ? ' · accorciato davanti a vocale' : ''}
          </p>
          {t.altra && t.altra.length > 0 && (
            <details className="vg-altra">
              <summary>Il viaggio dell’altra parola</summary>
              <ViaggioParola tappe={t.altra} regole={regole} compatto />
            </details>
          )}
        </>
      )
    default:
      return null
  }
}

function Passi({ passi }: { passi: Extract<Tappa, { tipo: 'riscrittura' }>['passi'] }): React.JSX.Element | null {
  if (!passi.length) return null
  return (
    <ol className="vg-passi">
      {passi.map((p, i) => (
        <li key={i}>
          <span className="vg-passo">{p.descrizione}</span> <Cambio prima={p.prima} dopo={p.dopo} />
        </li>
      ))}
    </ol>
  )
}

function Pezzi({ pezzi }: { pezzi: string[] }): React.JSX.Element {
  return (
    <span className="vg-pezzi">
      {pezzi.map((p, i) => (
        <span key={i}>
          {i > 0 && <span className="vg-piu">+</span>}
          <span className="vg-pezzo">{p}</span>
        </span>
      ))}
    </span>
  )
}

/** Il pezzo dentro la sua parola: prese in evidenza, scartate sbiadite. */
function Pezzo({ t, compatto }: { t: Extract<Tappa, { tipo: 'pezzo' }>; compatto?: boolean }): React.JSX.Element {
  const s = spezzaPezzo(t.parola, t.pezzo, t.ruolo)
  return (
    <>
      <span className="vg-lettere" aria-label={`preso «${t.pezzo}» da «${t.parola}»`}>
        {s.avanti && <span className="vg-scarto">{s.avanti}</span>}
        <span className="vg-preso">{s.preso}</span>
        {s.dietro && <span className="vg-scarto">{s.dietro}</span>}
      </span>
      {!compatto && <p className="vg-nota">{t.come}</p>}
    </>
  )
}

/**
 * Il viaggio disegnato. `regole`: le regole sulla parola finale della lingua (per dire quale ha cambiato cosa).
 * `compatto`: senza i passi della riscrittura e i perché dei pezzi (per le righe del dizionario e le frasi).
 */
export function ViaggioParola({ tappe, regole, compatto }: { tappe: Tappa[]; regole?: Ritocco[]; compatto?: boolean }): React.JSX.Element {
  const { rami, tronco } = dividiViaggio(tappe)
  return (
    <div className={`viaggio${compatto ? ' viaggio-compatto' : ''}`}>
      {rami.length > 0 && (
        <div className={`vg-rami${rami.length > 1 ? ' vg-convergono' : ''}`} style={{ ['--rami' as string]: rami.length }}>
          {rami.map((r, i) => (
            <div className="vg-ramo" key={i}>
              <div className="vg-lingua">
                <span className="vg-sigla">{r.partenza.lingua}</span> <span className="vg-ruolo">{RUOLI[r.partenza.ruolo]}</span>
              </div>
              <div className="vg-vera">
                <b>{r.partenza.parola}</b>
                {r.partenza.glossa && <span className="vg-glossa"> «{r.partenza.glossa}»</span>}
              </div>
              {r.riscrittura && r.riscrittura.a !== r.riscrittura.da && (
                <div className="vg-passo-ramo">
                  <span className="vg-etichetta">{r.riscrittura.cambiDiSuono ? 'cambi di suono' : 'si riscrive'}</span>
                  <Cambio prima={r.riscrittura.da} dopo={r.riscrittura.a} />
                  {!compatto && <Passi passi={r.riscrittura.passi} />}
                </div>
              )}
              {r.pezzo && (
                <div className="vg-passo-ramo">
                  <span className="vg-etichetta">prende</span>
                  <Pezzo t={r.pezzo} compatto={compatto} />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <ol className="vg-tronco">
        {tronco.map((t, i) => (
          <li className={`vg-tappa vg-${t.tipo}`} key={i}>
            <span className="vg-titolo">{NOMI_TAPPE[t.tipo]}</span>
            <div className="vg-corpo">
              <Corpo t={t} regole={regole} compatto={compatto} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
