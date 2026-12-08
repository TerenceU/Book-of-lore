// Cronologia della scena: elenco delle versioni, testo di ognuna (anche come differenze con il testo attuale),
// versione nuova a mano e ripristino.

import { useEffect, useMemo, useState } from 'react'
import { versionWhen, wordDiff } from '@shared/versions'
import { countText } from '@shared/manuscript'
import { VersionInfo, listVersions, onVersions, readVersion, saveVersionNow, versionBody } from '../versionsStore'
import { Modal, useDialogs } from './dialogs'

interface Props {
  /** Id della scena (dal frontmatter). */
  id: string
  title: string
  /** Testo completo attuale del file (per le versioni fatte a mano). */
  currentText: string
  /** Testo attuale della scena, senza frontmatter. */
  currentBody: string
  /** Rimette nella scena il testo di una versione. */
  onRestore: (body: string) => Promise<void>
  onClose: () => void
}

const fmt = (n: number): string => n.toLocaleString('it-IT')

export function VersionsDialog({ id, title, currentText, currentBody, onRestore, onClose }: Props): React.JSX.Element {
  const dialogs = useDialogs()
  const [list, setList] = useState<VersionInfo[] | null>(null)
  const [sel, setSel] = useState<VersionInfo | null>(null)
  const [text, setText] = useState<string | null>(null)
  const [compare, setCompare] = useState(true)
  const [busy, setBusy] = useState(false)

  const reload = async (): Promise<void> => {
    try {
      const l = await listVersions(id)
      setList(l)
      setSel((s) => (s && l.some((v) => v.file === s.file) ? s : (l[0] ?? null)))
    } catch (e) {
      setList([])
      dialogs.toast(`Versioni non lette: ${(e as Error).message}`)
    }
  }
  useEffect(() => {
    void reload()
    return onVersions((changed) => changed === id && void reload())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    setText(null)
    if (!sel) return
    let live = true
    readVersion(id, sel)
      .then((t) => live && setText(t == null ? '' : versionBody(t)))
      .catch((e) => live && dialogs.toast((e as Error).message))
    return () => {
      live = false
    }
  }, [id, sel, dialogs])

  const diff = useMemo(() => (text != null && compare ? wordDiff(text, currentBody) : null), [text, currentBody, compare])

  const saveNow = async (): Promise<void> => {
    const label = await dialogs.prompt('Nome della versione (facoltativo)', '', 'Salva versione')
    if (label === null) return
    setBusy(true)
    try {
      await saveVersionNow(id, currentText, label.trim() || undefined)
      dialogs.toast('Versione salvata')
    } catch (e) {
      dialogs.toast(`Versione non salvata: ${(e as Error).message}`)
    }
    setBusy(false)
  }

  const restore = async (): Promise<void> => {
    if (!sel || text == null) return
    const ok = await dialogs.confirm(
      'Ripristina',
      `Il testo della scena torna com'era ${versionWhen(sel.time)}. Il testo di adesso resta tra le versioni («prima del ripristino»), quindi puoi tornare indietro.`,
      'Ripristina'
    )
    if (!ok) return
    setBusy(true)
    try {
      await saveVersionNow(id, currentText, 'prima del ripristino')
      await onRestore(text)
      onClose()
    } catch (e) {
      setBusy(false)
      dialogs.toast(`Ripristino non riuscito: ${(e as Error).message}`)
    }
  }

  return (
    <Modal title={`Versioni di «${title}»`} onClose={onClose} wide>
      <div className="versions">
        <ul className="versions-list" aria-label="Versioni">
          {list === null && <li className="hint">Carico…</li>}
          {list?.length === 0 && (
            <li className="hint">Ancora nessuna versione. Si fanno da sole mentre scrivi (all'inizio e ogni 10 minuti), o a mano qui sotto.</li>
          )}
          {list?.map((v) => (
            <li key={v.file}>
              <button type="button" className={sel?.file === v.file ? 'selected' : ''} aria-pressed={sel?.file === v.file} onClick={() => setSel(v)}>
                <span className="version-when">{versionWhen(v.time)}</span>
                {v.label && <span className="version-label">{v.label}</span>}
              </button>
            </li>
          ))}
        </ul>
        <section className="versions-view" aria-label="Testo della versione">
          {sel && (
            <div className="versions-tools">
              <label>
                <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} /> Confronta con il testo attuale
              </label>
              {text != null &&
                (diff ? (
                  <span className="hint">
                    {diff.added || diff.removed ? (
                      <>
                        <span className="diff-add-count">+{fmt(diff.added)}</span> <span className="diff-del-count">−{fmt(diff.removed)}</span> parole da
                        allora
                      </>
                    ) : (
                      'uguale al testo attuale'
                    )}
                  </span>
                ) : (
                  <span className="hint">{fmt(countText(text).words)} parole</span>
                ))}
            </div>
          )}
          <div className="versions-text">
            {!sel ? null : text == null ? (
              <span className="hint">Carico…</span>
            ) : diff ? (
              diff.parts.map((p, i) =>
                p.kind === 'same' ? (
                  <span key={i}>{p.text}</span>
                ) : p.kind === 'add' ? (
                  <ins key={i} title="Aggiunto dopo questa versione">
                    {p.text}
                  </ins>
                ) : (
                  <del key={i} title="C'era in questa versione, poi tolto">
                    {p.text}
                  </del>
                )
              )
            ) : (
              text
            )}
          </div>
        </section>
      </div>
      {sel && diff && (diff.added > 0 || diff.removed > 0) && (
        <p className="hint">
          <del>Barrato</del>: c'era in questa versione e poi l'hai tolto. <ins>Sottolineato</ins>: l'hai aggiunto dopo.
        </p>
      )}
      <div className="modal-buttons">
        <button type="button" disabled={busy} onClick={saveNow}>
          Salva una versione adesso…
        </button>
        <button type="button" onClick={onClose}>
          Chiudi
        </button>
        <button type="button" className="primary" disabled={busy || !sel || text == null} onClick={restore}>
          Ripristina questa versione
        </button>
      </div>
    </Modal>
  )
}
