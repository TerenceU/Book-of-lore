// Passo 1 di Come funziona: le lingue da cui nascono le parole, a card. Un clic sceglie la lingua (si colora) e sopra
// compaiono Inizio · Metà · Fine; con più lingue nello stesso ruolo, la percentuale. Sotto, i gruppi di parole che
// prendono altre lingue: si cercano per parola o per nome.
import { useState } from 'react'
import type { GruppoCampi, Ruolo } from '@shared/lingue/fusione'
import { SORGENTI, sorgentePredefinita, type Sorgente } from '@shared/lingue/sorgenti'
import { suggerimentoCampo } from '@shared/lingue/generatore'
import { lingueDelMondo } from '../../lingue/strumenti'
import { useDialogs } from '../dialogs'
import type { Contesto } from './LinguaView'
import {
  RUOLI,
  aggiungiLingua,
  cambiaPeso,
  cambiaRuolo,
  cercaGruppi,
  codiceNuovo,
  creaGruppo,
  gruppoDelCampo,
  indiceBase,
  lingueNelRuolo,
  nomeCampo,
  pesoDi,
  togliGruppo,
  togliLingua
} from './origine'

/** Colori delle lingue (tinte da pergamena), sempre gli stessi per la stessa lingua. */
const COLORI = ['#8c4a3c', '#3f6b52', '#43618c', '#8a6a2c', '#6d4a7d', '#2f7a7a', '#9a5a2a', '#5b6e2e', '#7a3f5c', '#4f5f6f']

export interface Carta {
  codice?: string
  /** La lingua scelta (è tra le lingue di partenza). */
  so?: Sorgente
  nome: string
  sigla: string
  tag: string
  /** Una tua lingua del mondo, non ancora scelta. */
  tua?: string
  colore: string
}

/** Tutte le lingue che si possono scegliere: le pronte (sempre nello stesso posto), quelle aggiunte, le tue lingue. */
export function carteLingue(ctx: Contesto): Carta[] {
  const sorgenti = ctx.lingua.sorgenti ?? []
  const out: Omit<Carta, 'colore'>[] = []
  for (const p of SORGENTI) {
    const so = sorgenti.find((s) => s.codice === p.codice)
    out.push({ codice: p.codice, so, nome: so?.nome ?? p.nome, sigla: (so ?? p).abbr.replace(/\.$/, ''), tag: 'pronta' })
  }
  for (const so of sorgenti)
    if (!SORGENTI.some((p) => p.codice === so.codice))
      out.push({
        codice: so.codice,
        so,
        nome: so.nome,
        sigla: so.abbr.replace(/\.$/, ''),
        tag: so.lingua ? 'tua lingua' : Object.keys(so.parole ?? {}).length ? `${Object.keys(so.parole ?? {}).length} parole` : 'senza parole'
      })
  for (const t of lingueDelMondo())
    if (t.id !== ctx.id && !sorgenti.some((s) => s.lingua === t.id)) out.push({ tua: t.id, nome: t.nome, sigla: t.nome.slice(0, 3).toLowerCase(), tag: 'tua lingua' })
  return out.map((c, i) => ({ ...c, colore: COLORI[i % COLORI.length] }))
}

/** Una lingua a card. Con `ruoli`: sopra i tre pulsanti, sotto le percentuali. */
function CartaLingua({
  c,
  gruppo,
  onScegli,
  onGruppo,
  piccola
}: {
  c: Carta
  gruppo?: GruppoCampi
  onScegli?: () => void
  onGruppo?: (g: GruppoCampi) => void
  piccola?: boolean
}): React.JSX.Element {
  const scelta = !!c.so
  const ruoli = scelta && gruppo && c.codice ? RUOLI.map((r) => ({ ...r, on: lingueNelRuolo(gruppo, r.k).includes(c.codice!) })) : []
  const attiva = ruoli.some((r) => r.on)
  const cambia = (r: Ruolo, si: boolean): void => {
    if (gruppo && c.codice) onGruppo?.(cambiaRuolo(gruppo, c.codice, r, si))
  }
  return (
    <div
      className={'lc-carta' + (scelta ? ' scelta' : '') + (attiva ? ' attiva' : '') + (piccola ? ' piccola' : '')}
      style={{ '--c': c.colore } as React.CSSProperties}
    >
      {ruoli.length > 0 && (
        <div className="lc-ruoli" role="group" aria-label={`Ruolo di ${c.nome}`}>
          {ruoli.map((r) => (
            <button key={r.k} type="button" aria-pressed={r.on} className={r.on ? 'on' : ''} onClick={() => cambia(r.k, !r.on)}>
              {r.nome}
            </button>
          ))}
        </div>
      )}
      {onScegli ? (
        <button type="button" className="lc-corpo" aria-pressed={scelta} title={scelta ? `Togli ${c.nome}` : `Scegli ${c.nome}`} onClick={onScegli}>
          <span className="lc-sigla">{c.sigla}</span>
          <span className="lc-nome">{c.nome}</span>
          <span className="lc-tag">{c.tag}</span>
        </button>
      ) : (
        <div className="lc-corpo">
          <span className="lc-sigla">{c.sigla}</span>
          <span className="lc-nome">{c.nome}</span>
        </div>
      )}
      {gruppo &&
        c.codice &&
        ruoli.map((r) => {
          const p = pesoDi(gruppo, r.k, c.codice!)
          return p === null ? null : (
            <label key={r.k} className="lc-peso" title={`Quanto spesso ${c.nome} dà ${r.nome.toLowerCase()} della parola`}>
              <span>{r.nome}</span>
              <input
                type="number"
                min={0}
                max={100}
                step={5}
                value={p}
                placeholder="—"
                aria-label={`${c.nome}: percentuale per ${r.nome.toLowerCase()}`}
                onChange={(e) => {
                  const v = e.target.value === '' ? 0 : Math.round(Number(e.target.value))
                  if (isFinite(v) && v >= 0 && v <= 100) onGruppo?.(cambiaPeso(gruppo, r.k, c.codice!, v))
                }}
              />
              %
            </label>
          )
        })}
    </div>
  )
}

/** Le percentuali di un ruolo mancano o non fanno 100? Si dice cosa succede. */
function avvisoPesi(g: GruppoCampi): string | null {
  const ruoli = RUOLI.filter((r) => lingueNelRuolo(g, r.k).length > 1)
  const senza = ruoli.filter((r) => !g.pesi?.[r.k]).map((r) => r.nome.toLowerCase())
  const storti = ruoli
    .filter((r) => g.pesi?.[r.k] && lingueNelRuolo(g, r.k).reduce((t, c) => t + (g.pesi?.[r.k]?.[c] ?? 0), 0) !== 100)
    .map((r) => r.nome.toLowerCase())
  return (
    [
      senza.length ? `Senza percentuali (${senza.join(', ')}): vale la prima lingua, nell'ordine in cui le hai scelte, che ha la parola.` : '',
      storti.length ? `Le percentuali di ${storti.join(' e ')} non fanno 100: si riproporzionano.` : ''
    ]
      .filter(Boolean)
      .join(' ') || null
  )
}

export function PassoOrigine({ ctx }: { ctx: Contesto }): React.JSX.Element | null {
  const dialogs = useDialogs()
  const { lingua } = ctx
  const f = lingua.fusione
  const [cerca, setCerca] = useState('')
  const [presi, setPresi] = useState<string[]>([])
  if (!f) return null
  const base = indiceBase(f)
  const gb = f.gruppiCampi[base]
  const carte = carteLingue(ctx)
  const scelte = carte.filter((c) => c.so)
  const setGruppo = (i: number, g: GruppoCampi): void => ctx.salva({ ...lingua, fusione: { ...f, gruppiCampi: f.gruppiCampi.map((x, j) => (j === i ? g : x)) } })

  const scegli = async (c: Carta): Promise<void> => {
    if (c.so) {
      if (f.derivata?.codice === c.so.codice) return ctx.toast(`${c.nome} è la lingua madre: non si può togliere`)
      const predef = sorgentePredefinita(c.so.codice)
      const cambiata = !predef || JSON.stringify(predef.passi) !== JSON.stringify(c.so.passi)
      if (cambiata && !(await dialogs.confirm('Togli la lingua', `Togliere ${c.nome}? Le sue impostazioni si perdono.`, 'Togli', true))) return
      return ctx.salva(togliLingua(lingua, c.so.codice))
    }
    const sorgenti = lingua.sorgenti ?? []
    const so: Sorgente | undefined = c.tua
      ? { codice: codiceNuovo(c.nome, sorgenti), nome: c.nome, abbr: c.nome.slice(0, 3).toLowerCase() + '.', passi: [{ tipo: 'minuscole' }], lingua: c.tua }
      : SORGENTI.find((p) => p.codice === c.codice)
    if (!so) return
    ctx.salva(aggiungiLingua(lingua, structuredClone(so)))
    ctx.toast(`${c.nome}: ora scegli se dà l'inizio, la metà o la fine delle parole`)
  }
  const altra = async (): Promise<void> => {
    const nome = (await dialogs.prompt('Che lingua vuoi aggiungere? (es. Latino)', '', 'Aggiungi'))?.trim()
    if (!nome) return
    const sorgenti = lingua.sorgenti ?? []
    ctx.salva(
      aggiungiLingua(lingua, {
        codice: codiceNuovo(nome, sorgenti),
        nome,
        abbr: nome.slice(0, 3).toLowerCase() + '.',
        passi: [{ tipo: 'minuscole' }, { tipo: 'togliAccenti' }],
        parole: {}
      })
    )
    ctx.toast(`${nome} aggiunta: le sue parole si scrivono al passo 2`)
  }

  const trovati = cercaGruppi(cerca, ctx.voc)
  const crea = (): void => {
    ctx.salva({ ...lingua, fusione: creaGruppo(f, presi) })
    setPresi([])
    setCerca('')
  }
  const avviso = avvisoPesi(gb)
  return (
    <div className="passo-origine">
      <p className="muted">Scegli le lingue da cui nascono le parole e, per ognuna, se dà l'inizio, la metà o la fine.</p>
      <div className="lc-griglia">
        {carte.map((c) => (
          <CartaLingua key={c.codice ?? 'tua:' + c.tua} c={c} gruppo={gb} onScegli={() => void scegli(c)} onGruppo={(g) => setGruppo(base, g)} />
        ))}
        <button type="button" className="lc-carta lc-altra" onClick={() => void altra()}>
          <span className="lc-sigla">+</span>
          <span className="lc-nome">Altra lingua…</span>
          <span className="lc-tag">con un tuo elenco di parole</span>
        </button>
      </div>
      {avviso && <p className="muted">{avviso}</p>}

      <h4>Gruppi di parole con lingue diverse</h4>
      <p className="muted">
        Le scelte qui sopra valgono per tutte le parole. Per dare lingue diverse a un tipo di parole (persone, animali, azioni…), cercalo:
        scrivi una parola qualsiasi o il nome del gruppo.
      </p>
      <div className="lg-cerca">
        <input value={cerca} aria-label="Cerca un gruppo di parole" placeholder="es. spada, animali, emozioni…" onChange={(e) => setCerca(e.target.value)} />
        {presi.length > 0 && (
          <button type="button" className="primary" onClick={crea}>
            Crea il gruppo ({presi.length})
          </button>
        )}
      </div>
      {(trovati.length > 0 || presi.length > 0) && (
        <div className="lg-trovati">
          {[...presi.filter((c) => !trovati.some((t) => t.campo === c)).map((c) => ({ campo: c, nome: nomeCampo(c), perche: undefined })), ...trovati].map((t) => {
            const gia = gruppoDelCampo(f, t.campo)
            const preso = presi.includes(t.campo)
            return (
              <button
                key={t.campo}
                type="button"
                className={'lg-trovato' + (preso ? ' on' : '')}
                aria-pressed={preso}
                disabled={!!gia}
                title={gia ? `Già nel gruppo «${gia}»` : suggerimentoCampo(t.campo)}
                onClick={() => setPresi(preso ? presi.filter((x) => x !== t.campo) : [...presi, t.campo])}
              >
                {preso ? '✓ ' : ''}
                {t.nome}
                {t.perche && <small> · {t.perche}</small>}
                {gia && <small> · già in «{gia}»</small>}
              </button>
            )
          })}
        </div>
      )}
      {cerca.trim() && !trovati.length && <p className="muted">Nessun gruppo trovato per «{cerca.trim()}».</p>}

      <div className="lg-gruppi">
        {f.gruppiCampi.map((g, i) =>
          i === base ? null : (
            <div key={i} className="lg-gruppo">
              <div className="lg-testa">
                <input className="lg-nome" value={g.nome} aria-label="Nome del gruppo" onChange={(e) => setGruppo(i, { ...g, nome: e.target.value })} />
                <button
                  type="button"
                  className="piccolo"
                  title="Togli il gruppo: le sue parole seguono le lingue di tutte le parole"
                  onClick={() => ctx.salva({ ...lingua, fusione: togliGruppo(f, i) })}
                >
                  ✕
                </button>
              </div>
              <div className="lg-parole">
                {g.campi.map((c) => (
                  <span key={c} className="lg-parola" title={suggerimentoCampo(c)}>
                    {nomeCampo(c)}
                    <button type="button" aria-label={`Togli ${nomeCampo(c)}`} onClick={() => setGruppo(i, { ...g, campi: g.campi.filter((x) => x !== c) })}>
                      ✕
                    </button>
                  </span>
                ))}
                {!g.campi.length && <span className="muted">nessun tipo di parole: cercane uno qui sopra</span>}
              </div>
              <div className="lc-griglia piccola">
                {scelte.map((c) => (
                  <CartaLingua key={c.codice} c={c} gruppo={g} piccola onGruppo={(n) => setGruppo(i, n)} />
                ))}
              </div>
              {avvisoPesi(g) && <p className="muted">{avvisoPesi(g)}</p>}
            </div>
          )
        )}
      </div>
    </div>
  )
}
