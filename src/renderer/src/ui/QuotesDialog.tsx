// Rigenera virgolette: riscrive le virgolette di tutte le scene (di tutto il manoscritto o di una parte)
// nello stile scelto, così l'esportazione non ha virgolette miste. Prima un'anteprima (scene e virgolette
// che cambiano, paragrafi da controllare), poi, prima di riscrivere, una versione di ogni scena.

import { useMemo, useState } from 'react'
import { type MsNode, scenesInOrder } from '@shared/manuscript'
import { convertQuotes, type QuoteIssue } from '@shared/quotes'
import type { QuoteStyle } from '@shared/autocorrect'
import { useVault, vault } from '../store'
import { findMsNode, msTree } from '../libri'
import { setEditorPrefs, useEditorPrefs } from '../editorPrefs'
import { saveVersionNow } from '../versionsStore'
import { Modal, useDialogs } from './dialogs'

export const QUOTE_STYLES: { id: QuoteStyle; label: string; example: string }[] = [
  { id: 'caporali', label: '« » Caporali', example: '«Mi ha detto “vieni” e se n’è andato.»' },
  { id: 'alte', label: '“ ” Alte', example: '“Mi ha detto ‘vieni’ e se n’è andato.”' },
  { id: 'dritte', label: '" " Dritte', example: '"Mi ha detto ‘vieni’ e se n’è andato."' }
]

const fmt = (n: number): string => n.toLocaleString('it-IT')
export const QUOTES_VERSION_LABEL = 'prima di rigenerare le virgolette'

interface Plan {
  path: string
  name: string
  text: string
  changed: number
  issues: QuoteIssue[]
}

/** Le scene di una parte del manoscritto (o di tutto, se `path` manca). */
function scenesOf(path?: string): MsNode[] {
  const tree = msTree()
  if (!path) return scenesInOrder(tree)
  const n = findMsNode(tree, path)
  return n ? scenesInOrder([n]) : []
}

export function QuotesDialog({
  scope,
  onClose,
  onOpen
}: {
  /** La parte del manoscritto (libro, capitolo, scena); manca = tutti i manoscritti. */
  scope?: { path: string; name: string }
  onClose: () => void
  onOpen?: (path: string) => void
}): React.JSX.Element {
  const version = useVault()
  const dialogs = useDialogs()
  const style = useEditorPrefs().virgolette
  const [busy, setBusy] = useState<string | null>(null)

  const { plans, total } = useMemo(() => {
    const scenes = scenesOf(scope?.path)
    const plans: Plan[] = []
    for (const s of scenes) {
      const note = vault.notes.get(s.path)
      if (!note) continue
      const r = convertQuotes(note.body, style)
      if (r.changed || r.issues.length) plans.push({ path: s.path, name: s.name, ...r })
    }
    return { plans, total: scenes.length }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope?.path, style, version])

  const toChange = plans.filter((p) => p.changed)
  const quotes = toChange.reduce((a, p) => a + p.changed, 0)
  const doubts = plans.flatMap((p) => p.issues.map((i) => ({ ...i, path: p.path, name: p.name })))

  const apply = async (): Promise<void> => {
    let done = 0
    let failed = 0
    for (const p of toChange) {
      setBusy(`Riscrivo… ${done + failed + 1} di ${toChange.length}`)
      const note = vault.notes.get(p.path)
      if (!note) continue
      // il testo potrebbe essere cambiato intanto: si ricalcola su quello di adesso
      const r = convertQuotes(note.body, style)
      if (!r.changed) continue
      try {
        // le versioni stanno sotto l'id della scena: chi non ce l'ha lo riceve adesso
        const id = note.fm.id ? String(note.fm.id) : crypto.randomUUID()
        if (!note.fm.id && note.fmError) throw new Error('frontmatter non leggibile')
        await saveVersionNow(id, note.text, QUOTES_VERSION_LABEL)
        await vault.save(p.path, { ...note.fm, id }, r.text)
        done++
      } catch (e) {
        console.warn('Virgolette non riscritte in', p.path, e)
        failed++
      }
    }
    setBusy(null)
    dialogs.toast(
      `Virgolette rigenerate in ${fmt(done)} scen${done === 1 ? 'a' : 'e'}` +
        (failed ? `; ${fmt(failed)} non riuscit${failed === 1 ? 'a' : 'e'}` : '') +
        '. Per tornare indietro: 🕘 Versioni della scena.'
    )
    if (!failed) onClose()
  }

  const where = scope ? `«${scope.name}»` : 'tutti i manoscritti'
  return (
    <Modal title="Rigenera virgolette" onClose={() => !busy && onClose()} wide>
      <div className="prefs quotes-dialog">
        <p className="pref-text">
          Riscrive tutte le virgolette dei dialoghi di {where} in un solo stile, con quelle dentro i dialoghi al livello giusto. Gli
          apostrofi (l’altro, po’) e i [[collegamenti]] restano come sono. È lo stesso stile della correzione mentre scrivi.
        </p>
        <div className="seg quotes-seg" role="radiogroup" aria-label="Stile delle virgolette">
          {QUOTE_STYLES.map((q) => (
            <button
              key={q.id}
              type="button"
              role="radio"
              aria-checked={style === q.id}
              className={style === q.id ? 'on' : ''}
              disabled={!!busy}
              onClick={() => setEditorPrefs({ virgolette: q.id })}
            >
              {q.label}
            </button>
          ))}
        </div>
        <p className="pref-example">{QUOTE_STYLES.find((q) => q.id === style)!.example}</p>

        <p className="quotes-summary">
          {toChange.length ? (
            <>
              Cambiano <b>{fmt(quotes)}</b> virgolett{quotes === 1 ? 'a' : 'e'} in <b>{fmt(toChange.length)}</b> scen
              {toChange.length === 1 ? 'a' : 'e'} su {fmt(total)}.
            </>
          ) : (
            <>
              Nessuna virgoletta da cambiare in {fmt(total)} scen{total === 1 ? 'a' : 'e'}: sono già tutte così.
            </>
          )}{' '}
          Prima di riscrivere si salva una versione di ogni scena («{QUOTES_VERSION_LABEL}»).
        </p>

        {doubts.length > 0 && (
          <>
            <p className="pref-text">
              <b>Da controllare ({fmt(doubts.length)})</b>: dove non si capisce quale virgoletta apre e quale chiude il paragrafo resta
              com’è; correggilo a mano e riapri questa finestra.
            </p>
            <ul className="quotes-doubts">
              {doubts.map((d, i) => (
                <li key={i}>
                  <div className="quotes-doubt-head">
                    <b>{d.name}</b>
                    <span className="hint">
                      {d.why}
                      {d.skipped ? ' · lasciato com’è' : ''}
                    </span>
                    {onOpen && (
                      <button type="button" className="link-btn" onClick={() => onOpen(d.path)}>
                        Apri
                      </button>
                    )}
                  </div>
                  <div className="quotes-doubt-text">{d.text}</div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="modal-buttons">
        {busy && <span className="hint">{busy}</span>}
        <button type="button" disabled={!!busy} onClick={onClose}>
          Chiudi
        </button>
        <button type="button" className="primary" disabled={!!busy || !toChange.length} onClick={() => void apply()}>
          Rigenera {fmt(toChange.length)} scen{toChange.length === 1 ? 'a' : 'e'}
        </button>
      </div>
    </Modal>
  )
}
