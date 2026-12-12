// Le lingue vere da cui il sistema automatico prende le parole: da dove arrivano le parole,
// come si trascrivono (regole a righe semplici) e, per le lingue aggiunte a mano, il loro elenco di parole.
import { useEffect, useRef, useState } from 'react'
import { MultiPicker } from '../Picker'
import { CON_VOCABOLARIO, SORGENTI, paroleDaVoci, sorgentePredefinita, type Sorgente } from '@shared/lingue/sorgenti'
import { getLingua } from '../../lingueStore'
import { lingueDelMondo } from '../../lingue/strumenti'
import { passiInTesto, testoInPassi } from '@shared/lingue/passiTesto'
import { trascrivi, type Passo } from '@shared/lingue/trascrivi'
import { indovinaMappa, leggiTabella, righeInVoci } from '@shared/lingue/importa'
import type { Vocabolario } from '@shared/lingue/generatore'
import { useDialogs } from '../dialogs'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../../shortcuts'
import type { Contesto } from './LinguaView'

/** Parole italiane usate per mostrare esempi di trascrizione. */
const ESEMPI = ['casa', 'acqua', 'cuore', 'notte', 'fuoco']
/** Posizione della parola di ogni lingua in un significato del vocabolario. */
const POS: Record<string, number> = { en: 1, he: 2, eg: 3, fi: 4, is: 5, fr: 6, ru: 7, uk: 8, pl: 9 }

function parolaNelVocabolario(voc: Vocabolario, codice: string, it: string): string {
  if (codice === 'it') return it
  const sid = voc.it[it]?.[0]
  const x = sid ? voc.syn[sid] : null
  const v = x?.[POS[codice]]
  return !v ? '' : Array.isArray(v) ? v[0] : (v as string)
}

/** Per una lingua inventata collegata: le parole del suo dizionario (sempre quelle di adesso). */
const conParole = (so: Sorgente): Sorgente => {
  if (!so.lingua) return so
  const l = getLingua(so.lingua)
  return { ...so, parole: l ? paroleDaVoci(l.voci) : {} }
}

/** Alcune parole della lingua: [italiano, parola originale]. */
function esempi(so: Sorgente, voc: Vocabolario | null): [string, string][] {
  if (so.lingua) {
    const pa = so.parole ?? {}
    const note = ESEMPI.filter((it) => pa[it]).map((it): [string, string] => [it, pa[it]])
    return (note.length >= 3 ? note : [...note, ...Object.entries(pa).filter(([it]) => !ESEMPI.includes(it))]).slice(0, 5)
  }
  if (!CON_VOCABOLARIO.has(so.codice) || so.lingua) return Object.entries(so.parole ?? {}).slice(0, 5)
  if (!voc) return []
  return ESEMPI.map((it): [string, string] => [it, parolaNelVocabolario(voc, so.codice, it)]).filter(([, p]) => p)
}

/** Dove è usata una lingua nei gruppi di significato. */
function usataIn(ctx: Contesto, codice: string): string[] {
  return (ctx.lingua.fusione?.gruppiCampi ?? []).flatMap((g) => [
    ...(g.radice.includes(codice) ? [`${g.nome} (inizio)`] : []),
    ...((g.mezzo ?? []).includes(codice) ? [`${g.nome} (mezzo)`] : []),
    ...(g.mescola.includes(codice) ? [`${g.nome} (fine)`] : [])
  ])
}

export function Sorgenti({ ctx }: { ctx: Contesto }): React.JSX.Element {
  const { lingua } = ctx
  const dialogs = useDialogs()
  const sorgenti = lingua.sorgenti ?? []
  const set = (s: Sorgente[]): void => ctx.salva({ ...lingua, sorgenti: s })
  const mancanti = SORGENTI.filter((x) => !sorgenti.some((s) => s.codice === x.codice))
  /** Le altre lingue inventate del mondo, non ancora usate come lingue di partenza. */
  const tue = lingueDelMondo().filter((x) => x.id !== ctx.id && !sorgenti.some((s) => s.lingua === x.id))
  const codiceNuovo = (nome: string): string => {
    let codice = nome
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[^a-z]/g, '')
      .slice(0, 2)
    while (!codice || sorgenti.some((s) => s.codice === codice)) codice = (codice || 'x').slice(0, 1) + Math.floor(Math.random() * 90 + 10)
    return codice
  }
  const aggiungiTua = (id: string, nome: string): void => {
    set([...sorgenti, { codice: codiceNuovo(nome), nome, abbr: nome.slice(0, 3).toLowerCase() + '.', passi: [{ tipo: 'minuscole' }], lingua: id }])
    ctx.toast(`${nome} aggiunta: le parole arrivano dal suo dizionario. Ora mettila in un gruppo di significato`)
  }
  const aggiungi = async (): Promise<void> => {
    const nome = await dialogs.prompt('Che lingua vuoi aggiungere? (es. Latino)', '', 'Aggiungi')
    if (!nome?.trim()) return
    const codice = codiceNuovo(nome)
    set([
      ...sorgenti,
      {
        codice,
        nome: nome.trim(),
        abbr: nome.trim().slice(0, 3).toLowerCase() + '.',
        passi: [{ tipo: 'minuscole' }, { tipo: 'togliAccenti' }],
        parole: {}
      }
    ])
    ctx.toast(`${nome.trim()} aggiunto: ora caricagli un elenco di parole e mettilo in un gruppo di significato`)
  }
  return (
    <>
      <h3>Le lingue vere di partenza</h3>
      <div className="lingua-spiega">
        <p>
          Ogni parola nuova nasce da <strong>due parole vere con lo stesso significato</strong>: si prende l'inizio di una e la fine
          dell'altra. Prima però ogni parola vera viene <strong>riscritta con le lettere della tua lingua</strong> (es. ebraico{' '}
          <em>bayith</em> → <em>bait</em>).
        </p>
        <p>
          <strong>Lingue pronte</strong>: ebraico, egiziano antico, finlandese, islandese, francese, italiano e inglese. Le loro parole sono
          già dentro l'app (circa 37.000 significati): non devi fare niente.
        </p>
        <p>
          <strong>Altre lingue</strong> (latino, greco, giapponese…): l'app non ha le loro parole, quindi gliele dai tu con un elenco
          «italiano = parola» (scritto qui o caricato da un file Excel/CSV). Le parole che mancano nell'elenco si possono sempre scrivere a
          mano nella Forgia.
        </p>
        <p>
          <strong>Le tue lingue</strong>: anche una lingua che hai già creato può fare da lingua di partenza (es. il metowir per l'elfico).
          Le parole si prendono dal suo dizionario e restano aggiornate: se lì aggiungi o cambi una parola, qui la ritrovi.
        </p>
        <p>
          Una lingua viene usata solo se è in un <strong>gruppo di significato</strong> (più sotto): lì scegli quali lingue danno l'inizio e
          quali la fine delle parole.
        </p>
      </div>
      {sorgenti.map((so, i) => (
        <SorgenteBox
          key={so.codice}
          ctx={ctx}
          so={so}
          onChange={(n) => set(sorgenti.map((x, j) => (j === i ? n : x)))}
          onTogli={async () => {
            if (await dialogs.confirm('Togli la lingua', `Togliere ${so.nome}? Non sarà più usata per le parole nuove.`, 'Togli', true))
              set(sorgenti.filter((_, j) => j !== i))
          }}
        />
      ))}
      <div className="lingua-riga">
        {tue.map((t) => (
          <button key={t.id} type="button" className="piccolo" title={`Prende le parole dal dizionario di ${t.nome}`} onClick={() => aggiungiTua(t.id, t.nome)}>
            + {t.nome} (tua lingua)
          </button>
        ))}
        {mancanti.map((m) => (
          <button key={m.codice} type="button" className="piccolo" onClick={() => set([...sorgenti, structuredClone(m)])}>
            + {m.nome} (pronta)
          </button>
        ))}
        <button
          type="button"
          title={titleWith(BS.langAdd, 'Aggiungi un\x27altra lingua')}
          {...buttonAttrs(BS.langAdd)}
          onClick={() => void aggiungi()}
        >
          + Altra lingua…
        </button>
      </div>
    </>
  )
}

function SorgenteBox({
  ctx,
  so: salvata,
  onChange: salva,
  onTogli
}: {
  ctx: Contesto
  so: Sorgente
  onChange: (s: Sorgente) => void
  onTogli: () => void
}): React.JSX.Element {
  // per una lingua collegata le parole non si salvano qui: si leggono dal suo dizionario
  const so = conParole(salvata)
  const onChange = (n: Sorgente): void => {
    if (!salvata.lingua) return salva(n)
    const { parole: _p, ...resto } = n
    salva(resto)
  }
  const collegata = salvata.lingua ? lingueDelMondo().find((x) => x.id === salvata.lingua) : undefined
  const [prova, setProva] = useState('')
  const [comeTesto, setComeTesto] = useState(false)
  const predef = sorgentePredefinita(so.codice)
  const pronta = CON_VOCABOLARIO.has(so.codice)
  const n = Object.keys(so.parole ?? {}).length
  const uso = usataIn(ctx, so.codice)
  const es = esempi(so, ctx.voc)
  return (
    <details className="lingua-sorgente">
      <summary>
        <strong>{so.nome}</strong>{' '}
        {salvata.lingua ? (
          collegata ? (
            <span className={'lingua-badge ' + (n ? 'ok' : 'no')}>
              tua lingua: {n} parole dal dizionario di {collegata.nome}
            </span>
          ) : (
            <span className="lingua-badge no">la lingua collegata non c'è più nel mondo</span>
          )
        ) : pronta ? (
          <span className="lingua-badge ok">parole già dentro l'app</span>
        ) : n ? (
          <span className="lingua-badge ok">{n} parole nel tuo elenco</span>
        ) : (
          <span className="lingua-badge no">nessuna parola: caricane un elenco</span>
        )}{' '}
        {!uso.length && <span className="lingua-badge no">non usata in nessun gruppo</span>}
        {es.length > 0 && (
          <span className="muted lingua-esempi">
            {es.slice(0, 3).map(([it, p]) => (
              <span key={it}>
                {p} → <strong>{trascrivi(p, so.passi)}</strong>
              </span>
            ))}
          </span>
        )}
      </summary>

      <p className="muted">{uso.length ? `Usata in: ${uso.join(', ')}.` : 'Per usarla mettila in un gruppo di significato, più sotto.'}</p>

      {salvata.lingua ? (
        <p className="muted">
          Le parole arrivano dal dizionario di «{collegata?.nome ?? '?'}»: se lì aggiungi o cambi una parola, qui la ritrovi. Le parole che
          lì mancano, qui non ci sono: forgiale prima in {collegata?.nome ?? 'quella lingua'}.
        </p>
      ) : (
        !pronta && <ElencoParole so={so} onChange={onChange} toast={ctx.toast} />
      )}

      <h4>Come si riscrivono le sue parole</h4>
      <p className="muted">
        Le regole si applicano dall'alto in basso. Esempio: «<em>ch</em> diventa <em>kh</em>» trasforma <em>Bach</em> in <em>bakh</em>.
        Prova una parola qui sotto per vedere il risultato.
      </p>
      {es.length > 0 && (
        <table className="lingua-anteprima lingua-prove">
          <tbody>
            {es.map(([it, p]) => (
              <tr key={it}>
                <td className="muted">{it}</td>
                <td>{p}</td>
                <td>→</td>
                <td className="lingua-parola">{trascrivi(p, so.passi) || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="lingua-riga">
        <input
          className="lingua-cerca"
          value={prova}
          onChange={(e) => setProva(e.target.value)}
          placeholder={`Prova una parola in ${so.nome.toLowerCase()}…`}
          aria-label="Prova la trascrizione"
        />
        {prova && (
          <span>
            → <strong>{trascrivi(prova, so.passi) || '(vuota)'}</strong>
          </span>
        )}
      </div>
      {comeTesto ? (
        <RegoleTesto passi={so.passi} onChange={(p) => onChange({ ...so, passi: p })} />
      ) : (
        <Regole passi={so.passi} onChange={(p) => onChange({ ...so, passi: p })} />
      )}

      <details className="lingua-avanzate">
        <summary>Altre impostazioni</summary>
        <div className="lingua-campi">
          <label>
            <span>Nome</span>
            <input value={so.nome} onChange={(e) => onChange({ ...so, nome: e.target.value })} />
          </label>
          <label>
            <span>Abbreviazione nell'origine delle parole (es. «lat.»)</span>
            <input value={so.abbr} onChange={(e) => onChange({ ...so, abbr: e.target.value })} />
          </label>
          <label>
            <span>Lettere speciali da avere come pulsanti nella Forgia</span>
            <input
              value={(so.caratteri ?? []).join(' ')}
              onChange={(e) => onChange({ ...so, caratteri: e.target.value.split(/\s+/).filter(Boolean) })}
            />
          </label>
        </div>
        <label className="lingua-check">
          <input type="checkbox" checked={comeTesto} onChange={(e) => setComeTesto(e.target.checked)} />
          Scrivi le regole come testo (per chi conosce le espressioni regolari)
        </label>
      </details>

      <div className="lingua-riga">
        {predef && (
          <button
            type="button"
            className="piccolo"
            onClick={() => onChange({ ...so, passi: structuredClone(predef.passi), caratteri: predef.caratteri })}
          >
            Rimetti le regole di partenza
          </button>
        )}
        <button type="button" className="piccolo" onClick={onTogli}>
          Togli {so.nome}
        </button>
      </div>
    </details>
  )
}

/** L'elenco di parole di una lingua aggiunta a mano: «italiano = parola», una per riga, o da un file. */
function ElencoParole({
  so,
  onChange,
  toast
}: {
  so: Sorgente
  onChange: (s: Sorgente) => void
  toast: (m: string) => void
}): React.JSX.Element {
  const inTesto = (p: Record<string, string>): string =>
    Object.entries(p)
      .map(([k, v]) => `${k} = ${v}`)
      .join('\n')
  const [testo, setTesto] = useState(() => inTesto(so.parole ?? {}))
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => {
    setTesto(inTesto(so.parole ?? {}))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [so.parole])
  const salva = (t: string): void => {
    const p: Record<string, string> = {}
    for (const riga of t.split(/\r?\n/)) {
      const m = /^\s*([^=]+?)\s*=\s*(.+?)\s*$/.exec(riga)
      if (m) p[m[1].toLowerCase()] = m[2]
    }
    onChange({ ...so, parole: p })
  }
  const carica = async (f: File): Promise<void> => {
    try {
      const t = leggiTabella(f.name, await f.text())
      const voci = righeInVoci(t.righe, indovinaMappa(t.colonne))
      if (!voci.length) return toast('Nel file non trovo una colonna dell\x27italiano e una della parola')
      const p = { ...(so.parole ?? {}) }
      for (const v of voci) for (const it of v.it.split('|')) p[it.trim().toLowerCase()] = v.parola
      onChange({ ...so, parole: p })
      toast(`Caricate ${voci.length} parole di ${so.nome}`)
    } catch (e) {
      toast(`Non riesco a leggere il file: ${(e as Error).message}`)
    }
  }
  return (
    <div className="lingua-elenco">
      <h4>Le parole di {so.nome}</h4>
      <p className="muted">
        Una per riga: la parola italiana, «=», la parola in {so.nome.toLowerCase()}. Es. <em>casa = domus</em>, <em>acqua = aqua</em>.
        Quando il generatore crea la parola per «casa», prende <em>domus</em> da qui. Puoi anche caricare un file Excel salvato come CSV,
        con una colonna per l'italiano e una per la parola.
      </p>
      <textarea
        className="lingua-passi"
        value={testo}
        spellCheck={false}
        placeholder={'casa = domus\nacqua = aqua\ncuore = cor'}
        aria-label={`Parole di ${so.nome}`}
        onChange={(e) => setTesto(e.target.value)}
        onBlur={() => salva(testo)}
      />
      <div className="lingua-riga">
        <button type="button" className="piccolo" onClick={() => file.current?.click()}>
          Carica da file…
        </button>
        <span className="muted">{Object.keys(so.parole ?? {}).length} parole</span>
        <input
          ref={file}
          type="file"
          hidden
          accept=".csv,.tsv,.txt,.json"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) void carica(f)
          }}
        />
      </div>
    </div>
  )
}

type Tipo = 'testo' | 'minuscole' | 'togliAccenti' | 'mappa' | 'vocaleTraConsonanti' | 'seVuotaOriginale' | 'avanzata'

const NUOVE: Record<Tipo, { label: string; passo: Passo }> = {
  testo: { label: 'Cambia delle lettere (es. ch diventa kh)', passo: { tipo: 'sostituisci', da: '', a: '', testo: true } },
  minuscole: { label: 'Tutto in minuscolo', passo: { tipo: 'minuscole' } },
  togliAccenti: { label: 'Togli gli accenti (é → e)', passo: { tipo: 'togliAccenti' } },
  mappa: { label: 'Tabella lettera per lettera (alfabeti diversi)', passo: { tipo: 'mappa', tabella: {} } },
  vocaleTraConsonanti: { label: 'Una vocale tra due consonanti', passo: { tipo: 'vocaleTraConsonanti', vocale: 'e', gruppi: [] } },
  seVuotaOriginale: { label: 'Se non resta niente, tieni la parola com\x27era', passo: { tipo: 'seVuotaOriginale' } },
  avanzata: { label: 'Regola avanzata (espressione regolare)', passo: { tipo: 'sostituisci', da: '', a: '' } }
}

const coppie = (t: Record<string, string>): string =>
  Object.entries(t)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')
function leggiCoppie(s: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of s.trim().split(/\s+/).filter(Boolean)) {
    const i = c.indexOf('=', 1)
    if (i < 0) out[c] = ''
    else out[c.slice(0, i)] = c.slice(i + 1)
  }
  return out
}

/** Le regole di trascrizione, una per riga, con frecce per spostarle. */
function Regole({ passi, onChange }: { passi: Passo[]; onChange: (p: Passo[]) => void }): React.JSX.Element {
  const set = (i: number, p: Passo): void => onChange(passi.map((x, j) => (j === i ? p : x)))
  const sposta = (i: number, d: number): void => {
    const n = passi.slice()
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    onChange(n)
  }
  return (
    <div className="lingua-regole-righe">
      {passi.map((p, i) => (
        <div key={i} className="lingua-regola">
          <span className="lingua-num-regola">{i + 1}.</span>
          <div className="lingua-regola-corpo">
            <Riga p={p} onChange={(x) => set(i, x)} />
          </div>
          <span className="lingua-azioni">
            <button type="button" className="piccolo" title="Più su" disabled={i === 0} onClick={() => sposta(i, -1)}>
              ↑
            </button>
            <button type="button" className="piccolo" title="Più giù" disabled={i === passi.length - 1} onClick={() => sposta(i, 1)}>
              ↓
            </button>
            <button type="button" className="piccolo" title="Togli la regola" onClick={() => onChange(passi.filter((_, j) => j !== i))}>
              ✕
            </button>
          </span>
        </div>
      ))}
      <select
        className="lingua-aggiungi-regola"
        value=""
        aria-label="Aggiungi una regola"
        onChange={(e) => {
          const t = e.target.value as Tipo
          if (t) onChange([...passi, structuredClone(NUOVE[t].passo)])
        }}
      >
        <option value="">+ Aggiungi una regola…</option>
        {Object.entries(NUOVE).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
    </div>
  )
}

function Riga({ p, onChange }: { p: Passo; onChange: (p: Passo) => void }): React.JSX.Element {
  switch (p.tipo) {
    case 'sostituisci':
      if (p.testo)
        return (
          <span className="lingua-inline">
            <input
              className="lingua-lettere"
              value={p.da}
              aria-label="Lettere da cambiare"
              onChange={(e) => onChange({ ...p, da: e.target.value })}
            />
            <span>diventa</span>
            <input
              className="lingua-lettere"
              value={p.a}
              placeholder="(niente)"
              aria-label="Lettere nuove"
              onChange={(e) => onChange({ ...p, a: e.target.value })}
            />
            <select
              value={p.dove ?? ''}
              aria-label="Dove"
              onChange={(e) => onChange({ ...p, dove: (e.target.value || undefined) as 'inizio' | 'fine' | undefined })}
            >
              <option value="">ovunque</option>
              <option value="inizio">solo a inizio parola</option>
              <option value="fine">solo a fine parola</option>
            </select>
          </span>
        )
      return (
        <span className="lingua-inline" title="Regola avanzata: a sinistra un'espressione regolare">
          <span className="muted">avanzata:</span>
          <code>{p.da || '…'}</code>
          <span>diventa</span>
          <code>{p.a || '(niente)'}</code>
          <span className="muted">{spiegaAvanzata(p.da)}</span>
        </span>
      )
    case 'minuscole':
      return <span>Tutto in minuscolo</span>
    case 'togliAccenti':
      return <span>Togli gli accenti (é → e, ü → u)</span>
    case 'seVuotaOriginale':
      return <span>Se non resta niente, tieni la parola com'era</span>
    case 'mappa':
      return (
        <span className="lingua-inline lingua-cresce">
          <span title="Ogni lettera diventa quella dopo «=»; le lettere che non sono in tabella spariscono">Lettera per lettera:</span>
          <TestoCoppie valore={p.tabella} onChange={(t) => onChange({ ...p, tabella: t })} />
        </span>
      )
    case 'vocaleTraConsonanti':
      return (
        <span className="lingua-inline">
          <span>Metti</span>
          <input
            className="lingua-lettere"
            value={p.vocale}
            aria-label="Vocale"
            onChange={(e) => onChange({ ...p, vocale: e.target.value.trim() })}
          />
          <span>tra due consonanti vicine</span>
        </span>
      )
  }
}

/** Una spiegazione a parole delle regole avanzate più comuni. */
function spiegaAvanzata(da: string): string {
  if (/^\[\^[^\]]*\]$/.test(da)) return '(toglie le lettere che non sono nell\x27elenco)'
  if (da.startsWith('^')) return '(a inizio parola)'
  if (da.endsWith('$')) return '(a fine parola)'
  return ''
}

function TestoCoppie({
  valore,
  onChange
}: {
  valore: Record<string, string>
  onChange: (t: Record<string, string>) => void
}): React.JSX.Element {
  const [t, setT] = useState(coppie(valore))
  useEffect(() => {
    if (coppie(leggiCoppie(t)) !== coppie(valore)) setT(coppie(valore))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valore])
  return (
    <input
      value={t}
      placeholder="ꜣ=a ḥ=h ś=s"
      aria-label="Tabella lettera per lettera"
      onChange={(e) => {
        setT(e.target.value)
        onChange(leggiCoppie(e.target.value))
      }}
    />
  )
}

/** Le regole come testo, per chi conosce le espressioni regolari. */
function RegoleTesto({ passi, onChange }: { passi: Passo[]; onChange: (p: Passo[]) => void }): React.JSX.Element {
  const [testo, setTesto] = useState(() => passiInTesto(passi))
  const [errori, setErrori] = useState<string[]>([])
  useEffect(() => {
    if (JSON.stringify(testoInPassi(testo).passi) !== JSON.stringify(passi)) setTesto(passiInTesto(passi))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passi])
  return (
    <>
      <textarea
        className="lingua-passi"
        value={testo}
        spellCheck={false}
        aria-label="Regole come testo"
        onChange={(e) => {
          setTesto(e.target.value)
          const r = testoInPassi(e.target.value)
          setErrori(r.errori)
          if (!r.errori.length) onChange(r.passi)
        }}
      />
      {errori.map((e) => (
        <p key={e} className="warning">
          {e}
        </p>
      ))}
    </>
  )
}

/** Un elenco ordinato scelto da un menu (lingue di un gruppo, campi di significato), mostrato a pezzetti. */
export function ScegliVoci({
  valore,
  opzioni,
  onChange,
  aria,
  vuoto = 'nessuna'
}: {
  valore: string[]
  opzioni: { id: string; nome: string; esempi?: string }[]
  onChange: (v: string[]) => void
  aria: string
  vuoto?: string
}): React.JSX.Element {
  const esempi = new Map(opzioni.map((o) => [o.id, o.esempi]))
  const nomi = new Map(opzioni.map((o) => [o.id, o.nome]))
  // selezione multipla vera: caselle e ricerca, resta aperta a ogni scelta (l'ordine è quello delle spunte)
  return (
    <MultiPicker values={valore} options={opzioni.map((o) => o.id)} labelOf={(id) => nomi.get(id) ?? id} hintOf={(id) => esempi.get(id)} label={aria} empty={vuoto} onChange={onChange} />
  )
}
