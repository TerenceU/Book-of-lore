// Spazio di lavoro di una lingua inventata: schede in cima alla pagina (Scheda, Traduci, Forgia, Dizionario, Come funziona).
// «Scheda» mostra il testo e i campi della nota, che restano montati anche quando si guarda un'altra scheda.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Lingua, Voce } from '@shared/lingue/lingua'
import { fontiPerForgia, generaMancanti, type Vocabolario } from '@shared/lingue/generatore'
import type { Generata } from '@shared/lingue/fusione'
import { testoDi, type Pezzo, type Traduzione } from '@shared/lingue/traduttore'
import { viaggioVoce } from '@shared/lingue/viaggio'
import { ViaggioParola } from './ViaggioParola'
import { normIt } from '@shared/lingue/italiano'
import { salvaLingua, useLingua, useLingueVersione } from '../../lingueStore'
import { caricaCollegate, lingueCollegate, preparaMadre, strumentiPer, useVocabolario, type Strumenti } from '../../lingue/strumenti'
import { useDialogs } from '../dialogs'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith, type Shortcut } from '../../shortcuts'
import { LinguaDizionario } from './LinguaDizionario'
import { LinguaRegole } from './LinguaRegole'
import { SceltaLingua } from './LinguaModo'
import { getPref, setPref } from '../../worldPrefs'

type Tab = 'scheda' | 'traduci' | 'forgia' | 'dizionario' | 'regole'

/** Ultima scheda aperta per lingua (resta finché l'app è aperta). */
const ultimaTab = new Map<string, Tab>()

export interface Contesto {
  id: string
  nome: string
  lingua: Lingua
  s: Strumenti
  voc: Vocabolario | null
  salva: (l: Lingua) => void
  toast: (msg: string) => void
}

export function LinguaView({ id, nome, scheda }: { id: string; nome: string; scheda: React.ReactNode }): React.JSX.Element {
  const dialogs = useDialogs()
  const lingua = useLingua(id)
  // le lingue inventate usate come lingue di partenza: si leggono, e il motore si rifà quando cambiano
  useLingueVersione()
  const collegate = lingua ? lingueCollegate(lingua).join('|') : ''
  useEffect(() => {
    if (lingua) void caricaCollegate(lingua)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collegate])
  const [tab, setTabState] = useState<Tab>(ultimaTab.get(id) ?? 'scheda')
  const voc = useVocabolario(lingua?.modo === 'automatica')
  /** Voce da mostrare nel dizionario, o parola da aprire nella Forgia. */
  const [evidenzia, setEvidenzia] = useState<number | null>(null)
  const [daForgiare, setDaForgiare] = useState<string | null>(null)
  // senza file della lingua (si sta ancora scegliendo il tipo) c'è solo la scheda
  if (!lingua)
    return (
      <section className="lingua-view">
        {null}
        <div>{scheda}</div>
        {lingua === null && <SceltaLingua id={id} />}
      </section>
    )
  const auto = lingua.modo === 'automatica'
  const setTab = (t: Tab): void => {
    ultimaTab.set(id, t)
    setTabState(t)
  }
  const ctx: Contesto = {
    id,
    nome,
    lingua,
    s: strumentiPer(lingua),
    voc,
    salva: (l) => salvaLingua(id, l, dialogs.toast),
    toast: dialogs.toast
  }
  const tabs: [Tab, string, Shortcut][] = [
    ['scheda', 'Scheda', BS.langCard],
    ['traduci', 'Traduci', BS.langTranslate],
    ...(auto ? [['forgia', 'Forgia', BS.langForge] as [Tab, string, Shortcut]] : []),
    ['dizionario', `Dizionario (${lingua.voci.length})`, BS.langDict],
    ['regole', 'Come funziona', BS.langRules]
  ]
  const attiva = !auto && tab === 'forgia' ? 'scheda' : tab
  return (
    <section className="lingua-view">
      <nav className="lingua-tabs" role="tablist">
        {tabs.map(([t, label, sc]) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={attiva === t}
            className={attiva === t ? 'on' : ''}
            title={titleWith(sc, label)}
            {...buttonAttrs(sc)}
            onClick={() => setTab(t)}
          >
            {label}
          </button>
        ))}
      </nav>
      <div hidden={attiva !== 'scheda'}>{scheda}</div>
      {attiva === 'traduci' && (
        <Traduci
          ctx={ctx}
          onApriVoce={(i) => {
            setEvidenzia(i)
            setTab('dizionario')
          }}
          onForgia={(w) => {
            setDaForgiare(w)
            setTab(auto ? 'forgia' : 'dizionario')
          }}
        />
      )}
      {attiva === 'forgia' && <Forgia ctx={ctx} iniziale={daForgiare} onFatto={() => setDaForgiare(null)} />}
      {attiva === 'dizionario' && (
        <LinguaDizionario
          ctx={ctx}
          evidenzia={evidenzia}
          nuova={!auto ? daForgiare : null}
          onFatto={() => {
            setEvidenzia(null)
            setDaForgiare(null)
          }}
          onForgia={(w) => {
            setDaForgiare(w)
            setTab('forgia')
          }}
        />
      )}
      {attiva === 'regole' && <LinguaRegole ctx={ctx} />}
    </section>
  )
}

// ---------------------------------------------------------------------------
// Traduci

/** Ultimo testo di Traduci per lingua: resta per tutta la sessione (anche ricaricando la finestra). */
const TESTO_KEY = 'bol-lingua-traduci:'
function letto(id: string): { testo: string; versoIt: boolean } {
  try {
    const v = JSON.parse(sessionStorage.getItem(TESTO_KEY + id) ?? 'null') as { testo?: unknown; versoIt?: unknown } | null
    return { testo: typeof v?.testo === 'string' ? v.testo : '', versoIt: v?.versoIt === true }
  } catch {
    return { testo: '', versoIt: false }
  }
}
function ricorda(id: string, v: { testo: string; versoIt: boolean }): void {
  try {
    sessionStorage.setItem(TESTO_KEY + id, JSON.stringify(v))
  } catch {
    /* solo comodità */
  }
}

function Traduci({
  ctx,
  onApriVoce,
  onForgia
}: {
  ctx: Contesto
  onApriVoce: (i: number) => void
  onForgia: (w: string) => void
}): React.JSX.Element {
  const { lingua, s, voc, nome } = ctx
  // il testo resta finché l'app è aperta (anche cambiando scheda o pagina), per ogni lingua
  const [testo, setTestoState] = useState(() => letto(ctx.id).testo)
  const [versoIt, setVersoItState] = useState(() => letto(ctx.id).versoIt)
  const setTesto = (t: string): void => {
    setTestoState(t)
    ricorda(ctx.id, { testo: t, versoIt })
  }
  /** Parole che il generatore non ha trovato: si forgiano a mano, ma solo se lo chiedi tu. */
  const [fallite, setFallite] = useState<string[]>([])
  const [autoGenera, setAutoGenera] = useState(() => getPref('lingueAutogenera') === true)
  const tentate = useRef(new Set<string>())
  const r: Traduzione = useMemo(() => (versoIt ? s.traduttore.versoItaliano(testo) : s.traduttore.daItaliano(testo)), [s, testo, versoIt])
  const piano = testoDi(r, versoIt)
  /** La parola tradotta di cui si guarda il viaggio (posto in r.pezzi), o tutta la frase. */
  const [scelta, setScelta] = useState<number | null>(null)
  const [tutta, setTutta] = useState(false)
  useEffect(() => setScelta(null), [testo, versoIt])
  const conViaggio = versoIt ? [] : r.pezzi.filter((p) => p.viaggio?.length)
  const pScelto = scelta !== null ? r.pezzi[scelta] : undefined
  const puoGenerare = !versoIt && !!s.motore && !!voc

  const genera = async (parole: string[]): Promise<void> => {
    if (!s.motore || !voc) return
    // lingua figlia: le parole nascono prima nella madre, poi qui
    const sf = (await preparaMadre(lingua, parole, ctx.toast)) ? strumentiPer(lingua) : s
    if (!sf.motore) return
    const g = generaMancanti(voc, sf.motore, lingua.voci, parole, (f) => sf.traduttore.voceDi(f) !== undefined, sf.riservate)
    if (g.fatte.length) ctx.salva({ ...lingua, voci: g.voci })
    // mai aprire la Forgia da sola: le parole non trovate restano qui sotto con ⚒
    if (g.fallite.length) setFallite((old) => [...new Set([...old, ...g.fallite])])
    if (g.fallite.length === 1 && parole.length === 1)
      ctx.toast(`Non trovo «${g.fallite[0]}» nel vocabolario: puoi forgiarla a mano (⚒ qui sotto)`)
    else
      ctx.toast(
        [g.fatte.length ? `Nuove parole: ${g.fatte.join(', ')}` : '', g.fallite.length ? `Da forgiare a mano: ${g.fallite.join(', ')}` : '']
          .filter(Boolean)
          .join(' · ')
      )
  }

  // parole che mancano, generate da sole appena finite di scrivere
  useEffect(() => {
    if (!puoGenerare || !autoGenera) return
    const pronte = r.mancanti.filter((w) => w !== r.inCorso && !tentate.current.has(w))
    if (!pronte.length) return
    const t = window.setTimeout(() => {
      pronte.forEach((w) => tentate.current.add(w))
      void genera(pronte)
    }, 700)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, puoGenerare, autoGenera])

  const inverti = (): void => {
    const t = piano.replace(/\[([^\]]*)\]/g, '$1')
    setTestoState(t)
    setVersoItState(!versoIt)
    ricorda(ctx.id, { testo: t, versoIt: !versoIt })
  }
  const da = versoIt ? nome : 'Italiano'
  const a = versoIt ? 'Italiano' : nome
  return (
    <div className="lingua-traduci">
      <div className="lingua-dir">
        <strong>{da}</strong> → <strong>{a}</strong>
        <button type="button" title={titleWith(BS.langInvert)} {...buttonAttrs(BS.langInvert)} onClick={inverti}>
          ⇄ Inverti
        </button>
      </div>
      <div className="lingua-due">
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          placeholder={`Scrivi in ${da.toLowerCase() === 'italiano' ? 'italiano' : da}…`}
          aria-label={da}
        />
        <div className={'lingua-uscita' + (versoIt ? ' it' : '')} aria-label={a} aria-live="polite">
          {r.pezzi.map((p, i) => {
            // verso la lingua inventata il clic mostra il viaggio; verso l'italiano apre il dizionario
            const viaggio = !versoIt && !!p.viaggio?.length
            const clic = viaggio ? () => setScelta(scelta === i ? null : i) : p.voce !== undefined ? () => onApriVoce(p.voce!) : undefined
            return (
              <span key={i}>
                {versoIt ? p.sep.replace(/-$/, ' ') : p.sep}
                <span
                  className={'lt-' + p.tipo + (clic ? ' cliccabile' : '') + (scelta === i ? ' scelta' : '')}
                  title={p.titolo + (viaggio ? '\nClic: come ci si arriva' : p.voce !== undefined ? '\nClic: apri nel dizionario' : '')}
                  onClick={clic}
                >
                  {p.testo}
                </span>
              </span>
            )
          })}
          {r.coda}
        </div>
      </div>
      <div className="lingua-riga">
        <button
          type="button"
          title={titleWith(BS.langCopy)}
          {...buttonAttrs(BS.langCopy)}
          disabled={!piano.trim()}
          onClick={() => void navigator.clipboard.writeText(piano).then(() => ctx.toast('Copiato'))}
        >
          Copia la traduzione
        </button>
        {conViaggio.length > 0 && (
          <button type="button" aria-pressed={tutta} onClick={() => setTutta(!tutta)}>
            {tutta ? 'Nascondi il viaggio della frase' : 'Viaggio di tutta la frase'}
          </button>
        )}
        <span className="lingua-legenda">
          <span className="lt-ok">tradotta</span> · <span className="lt-approx">dedotta (controlla)</span> ·{' '}
          <span className="lt-ignoto">[manca]</span> · <span className="lt-nome">nome proprio</span>
        </span>
      </div>
      {pScelto?.viaggio?.length && !tutta ? (
        <div className="lingua-viaggio-frase">
          <ViaggioTradotto ctx={ctx} p={pScelto} onApriVoce={onApriVoce} onChiudi={() => setScelta(null)} />
        </div>
      ) : null}
      {tutta && conViaggio.length > 0 && (
        <div className="lingua-viaggio-frase">
          {conViaggio.map((p, i) => (
            <ViaggioTradotto key={i} ctx={ctx} p={p} onApriVoce={onApriVoce} />
          ))}
        </div>
      )}
      {r.mancanti.length > 0 && (
        <div className="lingua-riga lingua-mancanti">
          {puoGenerare ? (
            <button
              type="button"
              className="primary"
              title={titleWith(BS.langGenerate)}
              {...buttonAttrs(BS.langGenerate)}
              onClick={() => void genera(r.mancanti)}
            >
              ✦ Genera tutte ({r.mancanti.length})
            </button>
          ) : (
            <span className="muted">{versoIt ? 'Non riconosciute:' : 'Mancano nel dizionario:'}</span>
          )}
          {r.mancanti.map((w) =>
            puoGenerare && fallite.includes(w) ? (
              <button
                key={w}
                type="button"
                className="piccolo"
                title="Non trovata nel vocabolario: apri nella Forgia"
                onClick={() => onForgia(w)}
              >
                ⚒ {w}
              </button>
            ) : (
              <button key={w} type="button" className="piccolo" onClick={() => (puoGenerare ? void genera([w]) : onForgia(w))}>
                + {w}
              </button>
            )
          )}
        </div>
      )}
      {!!s.motore && !versoIt && (
        <label className="lingua-check">
          <input
            type="checkbox"
            checked={autoGenera}
            onChange={(e) => {
              setAutoGenera(e.target.checked)
              setPref('lingueAutogenera', e.target.checked)
            }}
          />
          Genera da sola le parole che mancano, appena finisci di scriverle
          {!voc && <span className="muted"> (caricamento del vocabolario…)</span>}
        </label>
      )}
    </div>
  )
}

/** Il viaggio di una parola tradotta: dall'italiano al testo; nella tappa «voce» anche come è nata la parola del dizionario. */
function ViaggioTradotto({
  ctx,
  p,
  onApriVoce,
  onChiudi
}: {
  ctx: Contesto
  p: Pezzo
  onApriVoce: (i: number) => void
  onChiudi?: () => void
}): React.JSX.Element {
  const regole = ctx.lingua.grammatica.ritocchi
  const primo = p.viaggio?.[0]
  const it = primo?.tipo === 'italiano' ? primo.testo : ''
  return (
    <div className="lingua-viaggio-parola">
      <div className="lingua-viaggio-titolo">
        <strong>
          {it ? `«${it}» → ` : ''}«{p.testo}»
        </strong>
        {onChiudi && (
          <button type="button" className="piccolo" title="Chiudi" onClick={onChiudi}>
            ✕
          </button>
        )}
      </div>
      <ViaggioParola
        tappe={p.viaggio ?? []}
        regole={regole}
        pannello={(k) => (k === 'voce' && p.voce !== undefined ? <NascitaVoce ctx={ctx} i={p.voce} onApriVoce={onApriVoce} /> : null)}
      />
    </div>
  )
}

/** Come è nata una parola del dizionario (dentro la tappa «voce» del viaggio di una traduzione). */
function NascitaVoce({ ctx, i, onApriVoce }: { ctx: Contesto; i: number; onApriVoce: (i: number) => void }): React.JSX.Element | null {
  const [aperta, setAperta] = useState(false)
  const v = ctx.lingua.voci[i]
  const regole = ctx.lingua.grammatica.ritocchi
  const tappe = useMemo(() => (v ? viaggioVoce(v, ctx.s.motore, regole) : []), [v, ctx.s.motore, regole])
  if (!v) return null
  return (
    <div className="lingua-viaggio">
      <div className="lingua-viaggio-azioni">
        <button type="button" className="piccolo" aria-expanded={aperta} onClick={() => setAperta(!aperta)}>
          {aperta ? '▾' : '▸'} Come è nata «{v.parola}»
        </button>
        <button type="button" className="piccolo" onClick={() => onApriVoce(i)}>
          Apri nel dizionario
        </button>
      </div>
      {aperta && <ViaggioParola tappe={tappe} regole={regole} />}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Forgia: crea o rifà una parola a mano partendo dalle parole vere

function Forgia({ ctx, iniziale, onFatto }: { ctx: Contesto; iniziale: string | null; onFatto: () => void }): React.JSX.Element {
  const { lingua, s, voc } = ctx
  const motore = s.motore!
  const sorgenti = lingua.sorgenti ?? []
  const gruppi = lingua.fusione?.gruppiCampi ?? []
  const [it, setIt] = useState('')
  const [info, setInfo] = useState('')
  const [fonti, setFonti] = useState<Record<string, string>>({})
  const [gruppo, setGruppo] = useState(gruppi[0]?.nome ?? '')
  const [proposta, setProposta] = useState('')
  const [origine, setOrigine] = useState('')
  const [ris, setRis] = useState<Generata | null>(null)
  /** Indice della voce che si sta modificando. */
  const [voceIdx, setVoceIdx] = useState<number | null>(null)
  const ultimoCampo = useRef<string>(sorgenti[0]?.codice ?? '')
  const boxRef = useRef<HTMLDivElement>(null)

  const ricalcola = (f: Record<string, string>, g: string, propria: number | null, significato = it): Generata | null => {
    const pieni = Object.fromEntries(Object.entries(f).filter(([, v]) => v.trim()))
    if (!Object.keys(pieni).length) {
      setRis(null)
      setProposta('')
      setOrigine('')
      return null
    }
    const usate = new Set(lingua.voci.filter((_, i) => i !== propria).map((v) => v.parola.toLowerCase()))
    for (const x of s.riservate) usate.add(x)
    const gr = gruppi.find((x) => x.nome === g)
    const corto = !!gr?.campi.includes('grammatica')
    const r = motore.genera(pieni, g, usate, significato.split('|')[0].trim(), corto)
    setRis(r)
    setProposta(r?.parola ?? '')
    setOrigine(r ? r.origine : 'Servono almeno una radice e una mescola.')
    return r
  }

  const carica = (testo: string): void => {
    const t = testo.trim()
    if (!t) return
    setIt(t)
    const primo = normIt(t.split('|')[0].trim())
    const idx = s.traduttore.voceDi(primo)
    const voce = idx !== undefined ? lingua.voci[idx] : null
    let f: Record<string, string> | null = null
    let lex: string | null = null
    let significato = voce ? voce.it : t
    if (voce?.fonti) {
      f = voce.fonti
      lex = voce.lex ?? null
    } else {
      const p = fontiPerForgia(voc, primo)
      if (p) {
        f = p.fonti
        lex = p.lex
        if (!voce) {
          setIt(p.lemma)
          significato = p.lemma
        }
      }
    }
    const nuove = Object.fromEntries(sorgenti.map((so) => [so.codice, f?.[so.codice] || motore.parolaPropria(so.codice, significato)]))
    const g = lex ? (motore.gruppoDi(lex)?.nome ?? gruppo) : gruppo
    setFonti(nuove)
    setGruppo(g)
    setVoceIdx(idx ?? null)
    setInfo(
      voce
        ? `Già nel dizionario: «${voce.parola}». Le modifiche aggiorneranno questa voce.`
        : f
          ? 'Parola nuova.'
          : voc
            ? 'Non la trovo: scrivi tu le parole di partenza.'
            : 'Il vocabolario delle lingue vere si sta caricando: riprova tra poco, o scrivi tu le parole.'
    )
    ricalcola(nuove, g, idx ?? null, significato)
    if (voce) {
      setIt(voce.it)
      setProposta(voce.parola)
      setOrigine(voce.origine ?? '')
    }
  }

  useEffect(() => {
    if (iniziale) {
      carica(iniziale)
      onFatto()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iniziale, voc])

  const cambiaFonte = (codice: string, v: string): void => {
    const f = { ...fonti, [codice]: v }
    setFonti(f)
    ricalcola(f, gruppo, voceIdx)
  }

  const inserisci = (c: string): void => {
    const inp = boxRef.current?.querySelector<HTMLInputElement>(`input[data-sorgente="${ultimoCampo.current}"]`)
    if (!inp) return
    const a = inp.selectionStart ?? inp.value.length
    const b = inp.selectionEnd ?? a
    cambiaFonte(ultimoCampo.current, inp.value.slice(0, a) + c + inp.value.slice(b))
    requestAnimationFrame(() => {
      inp.focus()
      inp.setSelectionRange(a + c.length, a + c.length)
    })
  }

  const aggiungi = (): void => {
    const parola = proposta.trim().toLowerCase()
    if (!it.trim() || !parola) return ctx.toast('Servono la parola italiana e la proposta')
    const doppione = lingua.voci.find((v, i) => i !== voceIdx && v.parola.toLowerCase() === parola)
    if (doppione) return ctx.toast(`«${parola}» è già usata per «${doppione.it.split('|')[0]}»`)
    const dalMotore = ris?.parola === parola
    const orig = dalMotore
      ? ris!.origine
      : origine && origine !== ris?.origine
        ? origine
        : 'ritoccata a mano' + (ris ? ' da: ' + ris.origine : '')
    const gr = gruppi.find((x) => x.nome === gruppo)
    const f = Object.fromEntries(Object.entries(fonti).filter(([, v]) => v.trim()))
    const alt = ris ? ris.alt.filter((a) => a.parola !== parola) : []
    const voci = [...lingua.voci]
    if (voceIdx !== null) {
      voci[voceIdx] = { ...voci[voceIdx], parola, origine: orig, fonti: f, lex: gr?.campi[0] ?? gruppo, alt }
      ctx.toast(`Aggiornata: ${it.split('|')[0]} → ${parola}`)
    } else {
      const v: Voce = { it: it.trim(), parola, origine: orig, campo: 'forgiata a mano', fonti: f, lex: gr?.campi[0] ?? gruppo, alt }
      voci.unshift(v)
      setVoceIdx(0)
      ctx.toast(`Aggiunta: ${it.split('|')[0]} → ${parola}`)
    }
    setInfo(`Già nel dizionario: «${parola}». Le modifiche aggiorneranno questa voce.`)
    ctx.salva({ ...lingua, voci })
  }

  const caratteri = [...new Set(sorgenti.flatMap((so) => so.caratteri ?? []))]
  return (
    <div className="lingua-forgia" ref={boxRef}>
      <div className="lingua-riga">
        <input
          className="lingua-cerca"
          value={it}
          placeholder="Parola italiana (es. cuore, spada) e Invio"
          aria-label="Parola italiana"
          onChange={(e) => setIt(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && carica(it)}
        />
        <button type="button" title={titleWith(BS.langGenerate, 'Cerca')} {...buttonAttrs(BS.langGenerate)} onClick={() => carica(it)}>
          Cerca
        </button>
        <span className="muted">{info}</span>
      </div>
      <div className="lingua-fonti">
        {sorgenti.map((so) => (
          <label key={so.codice}>
            <span>{so.nome}</span>
            <input
              data-sorgente={so.codice}
              value={fonti[so.codice] ?? ''}
              onFocus={() => (ultimoCampo.current = so.codice)}
              onChange={(e) => cambiaFonte(so.codice, e.target.value)}
            />
            <span
              className={
                'lingua-ruolo' + (ris?.radice === so.codice || ris?.mescola === so.codice || ris?.mezzo === so.codice ? ' on' : '')
              }
            >
              {ris?.radice === so.codice
                ? 'radice'
                : ris?.mescola === so.codice
                  ? 'mescola'
                  : ris?.mezzo === so.codice
                    ? 'mezzo'
                    : motore.trascrivi(so.codice, fonti[so.codice] ?? '')}
            </span>
          </label>
        ))}
        <label>
          <span>Gruppo</span>
          <select
            value={gruppo}
            onChange={(e) => {
              setGruppo(e.target.value)
              ricalcola(fonti, e.target.value, voceIdx)
            }}
          >
            {gruppi.map((g) => (
              <option key={g.nome} value={g.nome}>
                {g.nome} → {g.radice[0] ?? '?'} + {g.mezzo?.length ? g.mezzo[0] + ' + ' : ''}
                {g.mescola[0] ?? '?'}
              </option>
            ))}
          </select>
          <span />
        </label>
        <label className="lingua-proposta">
          <span>Proposta</span>
          <input value={proposta} onChange={(e) => setProposta(e.target.value)} />
          <span />
        </label>
      </div>
      {caratteri.length > 0 && (
        <div className="lingua-riga">
          <span className="muted">Lettere speciali:</span>
          {caratteri.map((c) => (
            <button key={c} type="button" className="piccolo" onMouseDown={(e) => e.preventDefault()} onClick={() => inserisci(c)}>
              {c}
            </button>
          ))}
        </div>
      )}
      {ris && ris.alt.length > 0 && (
        <div className="lingua-riga">
          <span className="muted">Altre fusioni:</span>
          {ris.alt.map((a) => (
            <button
              key={a.parola}
              type="button"
              className="piccolo"
              title={a.origine}
              onClick={() => {
                setProposta(a.parola)
                setOrigine(a.origine)
              }}
            >
              {a.parola}
            </button>
          ))}
        </div>
      )}
      <p className="muted lingua-origine">{origine}</p>
      <button type="button" className="primary" title={titleWith(BS.langAdd)} {...buttonAttrs(BS.langAdd)} onClick={aggiungi}>
        {voceIdx !== null ? 'Aggiorna nel dizionario' : 'Aggiungi al dizionario'}
      </button>
    </div>
  )
}
