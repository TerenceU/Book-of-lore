// La finestra «Come si traduce»: il viaggio di tutta la frase di Traduci e le impostazioni che la toccano.
// Si cambia una copia della lingua e si vede subito la frase nuova; «Applica» mostra cosa cambia e solo dopo salva,
// rifacendo nel dizionario le parole della frase.
import { useMemo, useState } from 'react'
import { allineaDizionario, type Lingua, type Voce } from '@shared/lingue/lingua'
import { paroleUsate, type Vocabolario } from '@shared/lingue/generatore'
import { testoDi, type Traduzione } from '@shared/lingue/traduttore'
import type { Tappa } from '@shared/lingue/viaggio'
import { strumentiPer } from '../../lingue/strumenti'
import { Modal } from '../dialogs'
import { rifaiVoce } from './LinguaDizionario'
import { LinguaRegole, type Parte } from './LinguaRegole'
import { ViaggioFrase } from './ViaggioTradotto'
import type { Contesto } from './LinguaView'

/** Le voci del dizionario usate in una traduzione (anche quelle unite da un legame). */
export function vociDellaFrase(r: Traduzione): number[] {
  const out = new Set<number>()
  const giro = (tappe: Tappa[] | undefined): void => {
    for (const t of tappe ?? []) {
      if (t.tipo === 'voce' && t.voce !== undefined) out.add(t.voce)
      if (t.tipo === 'attacco' && t.altra) giro(t.altra)
    }
  }
  for (const p of r.pezzi) {
    if (p.voce !== undefined) out.add(p.voce)
    giro(p.viaggio)
  }
  return [...out].sort((a, b) => a - b)
}

export interface Prova {
  /** La frase com'è adesso e come sarebbe con le modifiche. */
  prima: Traduzione
  dopo: Traduzione
  /** La lingua da salvare: le impostazioni nuove e le parole della frase rifatte. */
  daSalvare: Lingua
  /** Come sarà il dizionario dopo il salvataggio (con le regole sulla parola finale già passate). */
  allineata: Lingua
  /** Le parole del dizionario che cambiano (anche fuori dalla frase, per le regole sulla parola finale). */
  cambiate: { i: number; it: string; da: string; a: string; nellaFrase: boolean }[]
  /** Parole della frase fatte a mano (senza parole di partenza): restano come sono. */
  aMano: string[]
  /** Quali impostazioni sono cambiate. */
  impostazioni: string[]
}

const uguali = (a: unknown, b: unknown): boolean => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/** Prova le impostazioni di `bozza` sulla frase `testo` (dall'italiano), senza salvare niente. */
export function provaFrase(lingua: Lingua, bozza: Lingua, testo: string, voc: Vocabolario | null): Prova {
  const prima = strumentiPer(lingua).traduttore.daItaliano(testo)
  const sb = strumentiPer(bozza)
  const usateQui = vociDellaFrase(sb.traduttore.daItaliano(testo))
  const voci: Voce[] = [...bozza.voci]
  const aMano: string[] = []
  if (sb.motore && voc) {
    const usate = paroleUsate(
      voci.filter((_, j) => !usateQui.includes(j)),
      sb.riservate
    )
    for (const i of usateQui) {
      const v = voci[i]
      const nata = !!v.scelta || (!!v.fonti && Object.keys(v.fonti).length > 0)
      const nuova = nata ? rifaiVoce(v, sb.motore, voc, usate) : null
      if (!nata) aMano.push(v.parola)
      if (nuova) voci[i] = nuova
      usate.add(voci[i].parola.toLowerCase())
    }
  }
  const daSalvare: Lingua = { ...bozza, voci }
  // come fa il salvataggio: il dizionario segue le regole sulla parola finale
  const allineata = allineaDizionario(daSalvare, lingua.grammatica.ritocchi)
  const dopo = strumentiPer(allineata).traduttore.daItaliano(testo)
  const cambiate: Prova['cambiate'] = []
  allineata.voci.forEach((v, i) => {
    const vecchia = lingua.voci[i]
    if (vecchia && vecchia.parola !== v.parola)
      cambiate.push({ i, it: v.it.split('|')[0].trim(), da: vecchia.parola, a: v.parola, nellaFrase: usateQui.includes(i) })
  })
  const impostazioni = [
    !uguali(lingua.sorgenti, bozza.sorgenti) && 'lingue di partenza',
    !uguali(lingua.fusione, bozza.fusione) && 'come nasce una parola',
    !uguali({ ...lingua.grammatica, coniugazioni: 0, ritocchi: 0 }, { ...bozza.grammatica, coniugazioni: 0, ritocchi: 0 }) && 'grammatica',
    !uguali(lingua.grammatica.coniugazioni, bozza.grammatica.coniugazioni) && 'coniugazioni',
    !uguali(lingua.grammatica.ritocchi, bozza.grammatica.ritocchi) && 'parola finale'
  ].filter((x): x is string => !!x)
  return { prima, dopo, daSalvare, allineata, cambiate, aMano, impostazioni }
}

export function ComeSiTraduce({ ctx, testo, onClose }: { ctx: Contesto; testo: string; onClose: () => void }): React.JSX.Element {
  const [bozza, setBozza] = useState<Lingua>(ctx.lingua)
  const [anteprima, setAnteprima] = useState(false)
  const prova = useMemo(() => provaFrase(ctx.lingua, bozza, testo, ctx.voc), [ctx.lingua, bozza, testo, ctx.voc])
  const auto = bozza.modo === 'automatica'
  const parti: Parte[] = auto ? ['sorgenti', 'fusione', 'grammatica', 'coniugazioni', 'finale'] : ['grammatica', 'coniugazioni', 'finale']
  // le impostazioni lavorano sulla copia: niente si salva finché non si applica
  const ctxBozza: Contesto = { ...ctx, lingua: bozza, s: strumentiPer(bozza), salva: setBozza, toast: ctx.toast }
  const ctxDopo: Contesto = { ...ctx, lingua: prova.allineata, s: strumentiPer(prova.allineata) }
  const prima = testoDi(prova.prima, false)
  const dopo = testoDi(prova.dopo, false)
  const cambiato = prova.impostazioni.length > 0 || prova.cambiate.length > 0
  const applica = (): void => {
    ctx.salva(prova.daSalvare)
    const n = prova.cambiate.length
    ctx.toast(n ? `Impostazioni salvate, ${n} parol${n === 1 ? 'a cambiata' : 'e cambiate'} nel dizionario` : 'Impostazioni salvate')
    onClose()
  }
  return (
    <Modal title="Come si traduce" onClose={onClose} wide>
      <div className="come-traduce">
        <div className="ct-frase">
          <div>
            <span className="muted">Italiano</span> {testo.trim()}
          </div>
          <div>
            <span className="muted">Adesso</span> {prima}
          </div>
          {dopo !== prima && (
            <div className="ct-nuova">
              <span className="muted">Con le modifiche</span> {dopo}
            </div>
          )}
        </div>
        {anteprima ? (
          <Anteprima prova={prova} />
        ) : (
          <>
            <h3>Il viaggio della frase</h3>
            <p className="muted">Ogni colonna è una parola: dall'italiano (in alto) a come si scrive (in basso). Clic su una colonna per tutto il suo viaggio.</p>
            <ViaggioFrase ctx={ctxDopo} r={prova.dopo} />
            <h3>Le impostazioni</h3>
            <p className="muted">
              Cambiandole la frase qui sopra si aggiorna subito. Non si salva niente finché non premi «Applica».
              {auto && ' Le parole della frase nate dal generatore si rifanno con le impostazioni nuove.'}
            </p>
            <LinguaRegole ctx={ctxBozza} parti={parti} />
          </>
        )}
      </div>
      <div className="modal-buttons">
        {anteprima ? (
          <>
            <button type="button" onClick={() => setAnteprima(false)}>
              Indietro
            </button>
            <button type="button" className="primary" onClick={applica}>
              Salva
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose}>
              Annulla
            </button>
            <button type="button" className="primary" disabled={!cambiato} onClick={() => setAnteprima(true)}>
              Applica…
            </button>
          </>
        )}
      </div>
    </Modal>
  )
}

/** Cosa cambia salvando: le impostazioni e le parole del dizionario. */
function Anteprima({ prova }: { prova: Prova }): React.JSX.Element {
  const qui = prova.cambiate.filter((c) => c.nellaFrase)
  const altre = prova.cambiate.filter((c) => !c.nellaFrase)
  return (
    <div className="ct-anteprima">
      <h3>Prima di salvare</h3>
      {prova.impostazioni.length > 0 && <p>Cambiano le impostazioni: {prova.impostazioni.join(', ')}.</p>}
      {qui.length > 0 ? (
        <>
          <p>Parole della frase che cambiano nel dizionario:</p>
          <Elenco righe={qui} />
        </>
      ) : (
        <p className="muted">Nessuna parola della frase cambia nel dizionario.</p>
      )}
      {altre.length > 0 && (
        <>
          <p>Per le regole sulla parola finale cambiano anche altre parole del dizionario ({altre.length}):</p>
          <Elenco righe={altre} />
        </>
      )}
      {prova.aMano.length > 0 && <p className="muted">Restano come sono, perché fatte a mano: {prova.aMano.join(', ')}.</p>}
      <p className="muted">Le altre parole del dizionario restano com'erano: per rifarle usa «Rigenera» nel Dizionario.</p>
    </div>
  )
}

function Elenco({ righe }: { righe: Prova['cambiate'] }): React.JSX.Element {
  const max = 30
  return (
    <ul className="ct-elenco">
      {righe.slice(0, max).map((c) => (
        <li key={c.i}>
          {c.it}: <del>{c.da}</del> → <ins>{c.a}</ins>
        </li>
      ))}
      {righe.length > max && <li className="muted">… e altre {righe.length - max}</li>}
    </ul>
  )
}
