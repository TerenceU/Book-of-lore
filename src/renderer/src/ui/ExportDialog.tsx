// «Esporta»: un libro, un atto, un capitolo o una scena del manoscritto in Word (.docx) o PDF,
// con l'impaginazione scelta (preimpostazioni «Libro» e «Per editor», o a mano).

import { useMemo, useState } from 'react'
import {
  DEFAULT_MARGIN,
  type ExportLayout,
  PRESETS,
  type PresetId,
  SEPARATOR_CHOICES,
  normalizeLayout,
  wordCountLine
} from '@shared/exportCommon'
import { LEVEL_LABEL, MsNode } from '@shared/manuscript'
import { versionWhen } from '@shared/versions'
import { type ExportPick, NO_PICK, pickedWords, toExport } from '../exportTree'
import { ExportPicker } from './ExportPicker'
import { type AutoFormat, autoExportAvailable, autoStatus, getAutoBook, setAutoBook, useAutoExport } from '../autoExport'
import { Modal, useDialogs } from './dialogs'

const AUTHOR_KEY = 'bol-autore'
const CONTACTS_KEY = 'bol-recapiti'
const PREFS_KEY = 'bol-esporta'

type Format = 'docx' | 'pdf'
interface Prefs {
  format: Format
  layout: ExportLayout
  wordCount: boolean
}

function loadPrefs(): Prefs {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as Partial<Prefs>
    return {
      format: p.format === 'pdf' ? 'pdf' : 'docx',
      layout: normalizeLayout(p.layout),
      wordCount: !!p.wordCount
    }
  } catch {
    return { format: 'docx', layout: PRESETS.libro.layout, wordCount: false }
  }
}

const stored = (key: string): string => {
  try {
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}

/** La preimpostazione che corrisponde alle scelte attuali, se c'è. */
function presetOf(p: Prefs): PresetId | null {
  for (const id of Object.keys(PRESETS) as PresetId[]) {
    const pr = PRESETS[id]
    const same = (Object.keys(pr.layout) as (keyof ExportLayout)[]).every((k) => pr.layout[k] === p.layout[k])
    if (same && pr.wordCount === p.wordCount) return id
  }
  return null
}

const SPACINGS = [
  [1, 'Singola'],
  [1.15, '1,15'],
  [1.5, '1,5'],
  [2, 'Doppia']
] as const

export function ExportDialog({ node, onClose }: { node: MsNode; onClose: () => void }): React.JSX.Element {
  const dialogs = useDialogs()
  const isBook = node.level === 'libro'
  useAutoExport()
  const canAuto = isBook && autoExportAvailable()
  /** Le scelte dell'esportazione automatica di questo libro, se è accesa: la finestra parte da quelle. */
  const [autoCfg] = useState(() => (canAuto ? getAutoBook(node.name) : undefined))
  const [prefs, setPrefs] = useState(() => {
    const p = loadPrefs()
    return autoCfg
      ? {
          ...p,
          layout: normalizeLayout(autoCfg.opzioni.layout),
          wordCount: !!autoCfg.opzioni.wordCount
        }
      : p
  })
  const [titlePage, setTitlePage] = useState(autoCfg?.opzioni.titlePage ?? isBook)
  const [sceneTitles, setSceneTitles] = useState(autoCfg?.opzioni.sceneTitles ?? false)
  const [auto, setAuto] = useState(!!autoCfg)
  const [autoFormats, setAutoFormats] = useState<AutoFormat[]>(autoCfg?.formati ?? ['docx'])
  const [autoDir, setAutoDir] = useState<string | undefined>(autoCfg?.cartella)
  const autoSt = canAuto ? autoStatus(node.name) : undefined
  const [author, setAuthor] = useState(() => stored(AUTHOR_KEY))
  const [contacts, setContacts] = useState(() => stored(CONTACTS_KEY))
  const [busy, setBusy] = useState(false)
  const what = node.kind === 'scene' ? 'la scena' : `${node.level === 'atto' ? "l'" : 'il '}${LEVEL_LABEL[node.level!].toLowerCase()}`
  const pdf = prefs.format === 'pdf'
  const l = prefs.layout
  const preset = presetOf(prefs)
  const [pick, setPick] = useState<ExportPick>(NO_PICK)
  const exportRoot = useMemo(() => toExport(node, pick), [node, pick])
  const words = pickedWords(node, pick)
  /** «Altro…» scelto per la riga nella scena: si scrive il simbolo a mano. */
  const [customSep, setCustomSep] = useState(() => !SEPARATOR_CHOICES.some((c) => c.value === prefs.layout.separator))
  const setLayout = (p: Partial<ExportLayout>): void => setPrefs((old) => ({ ...old, layout: { ...old.layout, ...p } }))
  const usePreset = (id: PresetId): void => {
    setCustomSep(false)
    setPrefs((old) => ({
      ...old,
      layout: { ...PRESETS[id].layout },
      wordCount: PRESETS[id].wordCount
    }))
  }
  const num = (v: string): number => (v.trim() === '' ? NaN : Number(v.replace(',', '.')))

  const go = async (): Promise<void> => {
    setBusy(true)
    try {
      try {
        localStorage.setItem(AUTHOR_KEY, author.trim())
        localStorage.setItem(CONTACTS_KEY, contacts.trim())
        localStorage.setItem(PREFS_KEY, JSON.stringify({ ...prefs, layout: normalizeLayout(prefs.layout) }))
      } catch {
        /* solo comodità */
      }
      const withTitle = isBook && titlePage
      const opts = {
        titlePage: withTitle,
        author: author.trim() || undefined,
        contacts: withTitle ? contacts.trim() || undefined : undefined,
        wordCount: withTitle && prefs.wordCount,
        sceneTitles,
        layout: normalizeLayout(prefs.layout)
      }
      if (auto) {
        // le scelte restano per l'esportazione automatica, e si esporta subito nella sua cartella
        await setAutoBook(node.name, {
          formati: autoFormats,
          cartella: autoDir,
          opzioni: opts
        })
        const st = autoStatus(node.name)
        onClose()
        if (st?.state === 'error') dialogs.toast(`Esportazione non riuscita: ${st.message}`)
        else if (st?.files?.length && window.lore.showExport) {
          const show = await dialogs.confirm(
            'Esportazione automatica accesa',
            `Salvato in ${st.files.join(' e ')}. Da ora si aggiorna da solo mezzo minuto dopo che smetti di scrivere.`,
            'Mostra nella cartella'
          )
          if (show) await window.lore.showExport(st.files[0])
        }
        return
      }
      const { exportFileName } = await import('@shared/exportCommon')
      // le librerie per Word e PDF si caricano solo quando servono
      let data: ArrayBuffer
      if (pdf) {
        const { buildPdf } = await import('../pdfRender')
        data = await buildPdf(exportRoot, opts)
      } else {
        const { buildDocx } = await import('@shared/docxExport')
        data = await buildDocx(exportRoot, opts)
      }
      const where = await window.lore.saveExport(exportFileName(node.name, prefs.format), data)
      onClose()
      if (!where) return
      if (window.lore.showExport) {
        const show = await dialogs.confirm('Esportato', `Salvato in ${where}`, 'Mostra nella cartella')
        if (show) await window.lore.showExport(where)
      } else dialogs.toast(`Esportato: ${where}`)
    } catch (e) {
      setBusy(false)
      dialogs.toast(`Esportazione non riuscita: ${(e as Error).message}`)
    }
  }

  return (
    <Modal title="Esporta" onClose={onClose}>
      <p>
        Esporta {what} «{node.name}» ({words.toLocaleString('it-IT')} parole).
      </p>
      {!auto && (node.kind === 'group' || node.versions) && (
        <details className="export-pick">
          <summary>
            {node.kind === 'group' ? 'Scegli che cosa esportare' : 'Scegli la versione'}
            {(pick.skip.size > 0 || pick.version.size > 0) && ' (scelta tua)'}
          </summary>
          <p className="hint">Di ogni scena si esporta l'ultima versione; con più revisioni se ne può scegliere un'altra, una sola per scena.</p>
          <ExportPicker root={node} pick={pick} onChange={setPick} />
        </details>
      )}
      {!auto && (
        <div className="export-row" role="radiogroup" aria-label="Formato">
          <span className="export-label">Formato</span>
          <label>
            <input type="radio" name="formato" checked={!pdf} onChange={() => setPrefs((o) => ({ ...o, format: 'docx' }))} /> Word (.docx)
          </label>
          <label>
            <input type="radio" name="formato" checked={pdf} onChange={() => setPrefs((o) => ({ ...o, format: 'pdf' }))} /> PDF
          </label>
        </div>
      )}
      <div className="export-row export-presets">
        <span className="export-label">Preimpostazione</span>
        {(Object.keys(PRESETS) as PresetId[]).map((id) => (
          <button
            key={id}
            type="button"
            className={preset === id ? 'primary' : ''}
            aria-pressed={preset === id}
            onClick={() => usePreset(id)}
          >
            {PRESETS[id].label}
          </button>
        ))}
        {!preset && <span className="hint">Personalizzata</span>}
      </div>
      {preset === 'editor' && (
        <p className="hint">
          Formato standard per editori e agenti: Times New Roman 12, interlinea doppia, margini di 2,5 cm, rientro di 1,25 cm, testo
          allineato a sinistra, capitoli a un terzo di pagina, «Cognome / Titolo / pagina» in alto, frontespizio con recapiti e lunghezza.
          Se l'editore chiede altro (ad esempio interlinea 1,5) basta cambiarlo qui sotto.
        </p>
      )}

      <div className="export-options">
        {isBook && (
          <label>
            <input type="checkbox" checked={titlePage} onChange={(e) => setTitlePage(e.target.checked)} /> Frontespizio con il titolo
          </label>
        )}
        {isBook && titlePage && (
          <>
            <label className="export-sub">
              Autore
              <input type="text" value={author} placeholder="(facoltativo)" onChange={(e) => setAuthor(e.target.value)} />
            </label>
            <label className="export-sub export-contacts">
              Recapiti
              <textarea
                rows={3}
                value={contacts}
                placeholder={'(facoltativi) indirizzo, e-mail, telefono\nuno per riga'}
                onChange={(e) => setContacts(e.target.value)}
              />
            </label>
            <label className="export-sub">
              <input type="checkbox" checked={prefs.wordCount} onChange={(e) => setPrefs((o) => ({ ...o, wordCount: e.target.checked }))} />{' '}
              Lunghezza sul frontespizio ({wordCountLine(exportRoot)})
            </label>
          </>
        )}
        {node.kind === 'group' && (
          <label>
            <input type="checkbox" checked={sceneTitles} onChange={(e) => setSceneTitles(e.target.checked)} /> Titoli delle scene
            (altrimenti le scene sono separate da «* * *»)
          </label>
        )}
      </div>

      {canAuto && (
        <fieldset className="export-auto">
          <label>
            <input
              type="checkbox"
              checked={auto}
              onChange={async (e) => {
                setAuto(e.target.checked)
                if (!e.target.checked && getAutoBook(node.name)) {
                  await setAutoBook(node.name, null)
                  dialogs.toast('Esportazione automatica spenta')
                }
              }}
            />{' '}
            Tieni aggiornato da solo mentre scrivo
          </label>
          {auto && (
            <>
              <div className="export-row">
                <span className="export-label">Formati</span>
                {(['docx', 'pdf'] as const).map((f) => (
                  <label key={f}>
                    <input
                      type="checkbox"
                      checked={autoFormats.includes(f)}
                      onChange={(e) =>
                        setAutoFormats((old) => (e.target.checked ? [...old.filter((x) => x !== f), f] : old.filter((x) => x !== f)))
                      }
                    />{' '}
                    {f === 'docx' ? 'Word' : 'PDF'}
                  </label>
                ))}
              </div>
              <div className="export-row">
                <span className="export-label">Cartella</span>
                <span className="export-dir" title={autoDir}>
                  {autoDir ?? 'Esportazioni (nella cartella del mondo)'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const d = await window.lore.chooseExportDir?.()
                    if (d) setAutoDir(d)
                  }}
                >
                  Cambia…
                </button>
                {autoDir && (
                  <button type="button" onClick={() => setAutoDir(undefined)}>
                    Predefinita
                  </button>
                )}
              </div>
              {autoSt && (
                <p className={'hint' + (autoSt.state === 'error' ? ' export-auto-error' : '')}>
                  {autoSt.state === 'working'
                    ? 'Sto aggiornando…'
                    : autoSt.state === 'error'
                      ? `Ultimo tentativo (${versionWhen(autoSt.time)}) non riuscito: ${autoSt.message}. Riprovo tra un minuto.`
                      : `Aggiornato ${versionWhen(autoSt.time)}.`}
                </p>
              )}
              <p className="hint">
                Premi «Salva ed esporta ora»: le scelte di questa finestra restano, e i file si riscrivono da soli circa mezzo minuto dopo
                che smetti di scrivere (anche per le modifiche fatte dal telefono, quando il PC è acceso). Il file con lo stesso nome viene
                sostituito.
              </p>
            </>
          )}
        </fieldset>
      )}

      <details className="export-layout" open>
        <summary>Impaginazione</summary>
        <div className="export-grid">
          <label htmlFor="exp-font">Carattere</label>
          <select id="exp-font" value={l.font} onChange={(e) => setLayout({ font: e.target.value as ExportLayout['font'] })}>
            <option value="garamond">Garamond</option>
            <option value="times">Times New Roman</option>
          </select>

          <label htmlFor="exp-size">Dimensione</label>
          <span>
            <input
              id="exp-size"
              type="number"
              min={6}
              max={30}
              step={0.5}
              value={Number.isFinite(l.fontSize) ? l.fontSize : ''}
              onChange={(e) => setLayout({ fontSize: num(e.target.value) })}
            />{' '}
            pt
          </span>

          <label htmlFor="exp-line">Interlinea</label>
          <select id="exp-line" value={String(l.lineSpacing)} onChange={(e) => setLayout({ lineSpacing: Number(e.target.value) })}>
            {!SPACINGS.some(([v]) => v === l.lineSpacing) && (
              <option value={String(l.lineSpacing)}>{String(l.lineSpacing).replace('.', ',')}</option>
            )}
            {SPACINGS.map(([v, label]) => (
              <option key={v} value={String(v)}>
                {label}
              </option>
            ))}
          </select>

          <label htmlFor="exp-indent">Rientro prima riga</label>
          <span>
            <input
              id="exp-indent"
              type="number"
              min={0}
              max={5}
              step={0.05}
              value={Number.isFinite(l.indentCm) ? l.indentCm : ''}
              onChange={(e) => setLayout({ indentCm: num(e.target.value) })}
            />{' '}
            cm
          </span>

          <label htmlFor="exp-after">Spazio tra paragrafi</label>
          <span>
            <input
              id="exp-after"
              type="number"
              min={0}
              max={48}
              step={1}
              value={Number.isFinite(l.paragraphSpacing) ? l.paragraphSpacing : ''}
              onChange={(e) => setLayout({ paragraphSpacing: num(e.target.value) })}
            />{' '}
            pt
          </span>

          <label htmlFor="exp-align">Allineamento</label>
          <select id="exp-align" value={l.align} onChange={(e) => setLayout({ align: e.target.value as ExportLayout['align'] })}>
            <option value="justify">Giustificato</option>
            <option value="left">A sinistra</option>
          </select>

          <label htmlFor="exp-chapter">Inizio capitolo</label>
          <select
            id="exp-chapter"
            value={l.chapterStart}
            onChange={(e) =>
              setLayout({
                chapterStart: e.target.value as ExportLayout['chapterStart']
              })
            }
          >
            <option value="newPage">Pagina nuova</option>
            <option value="third">Pagina nuova, titolo a un terzo</option>
            <option value="ownPage">Titolo da solo su una pagina</option>
          </select>

          <label htmlFor="exp-page">Pagina</label>
          <select
            id="exp-page"
            value={l.pageSize}
            onChange={(e) => {
              const pageSize = e.target.value as ExportLayout['pageSize']
              setLayout({ pageSize, marginMm: DEFAULT_MARGIN[pageSize] })
            }}
          >
            <option value="A4">A4 (21 × 29,7 cm)</option>
            <option value="A5">A5 (14,8 × 21 cm, formato libro)</option>
          </select>

          <label htmlFor="exp-margin">Margini</label>
          <span>
            <input
              id="exp-margin"
              type="number"
              min={5}
              max={60}
              step={1}
              value={Number.isFinite(l.marginMm) ? l.marginMm : ''}
              onChange={(e) => setLayout({ marginMm: num(e.target.value) })}
            />{' '}
            mm
          </span>

          <label htmlFor="exp-num">Numeri di pagina</label>
          <select
            id="exp-num"
            value={l.pageNumbers}
            onChange={(e) =>
              setLayout({
                pageNumbers: e.target.value as ExportLayout['pageNumbers']
              })
            }
          >
            <option value="none">Nessuno</option>
            <option value="footer">In basso al centro</option>
            <option value="header">In alto: Cognome / Titolo / pagina</option>
          </select>

          <label htmlFor="exp-sep" title="Dove nel testo c'è la riga «---» (nell'editor ⁂)">
            Separatore nella scena
          </label>
          <span className="export-sep">
            <select
              id="exp-sep"
              value={customSep ? 'altro' : l.separator}
              onChange={(e) => {
                const v = e.target.value
                setCustomSep(v === 'altro')
                if (v !== 'altro') setLayout({ separator: v })
              }}
            >
              {SEPARATOR_CHOICES.map((c) => (
                <option key={c.value || 'linea'} value={c.value}>
                  {c.label}
                </option>
              ))}
              <option value="altro">Altro…</option>
            </select>
            {customSep && (
              <input
                aria-label="Separatore scritto a mano"
                type="text"
                maxLength={20}
                placeholder="es. ◆ ◆ ◆"
                value={l.separator}
                onChange={(e) => setLayout({ separator: e.target.value })}
              />
            )}
          </span>
        </div>
      </details>

      <p className="hint">
        {pdf
          ? 'Il frontespizio non ha numero di pagina; un titolo non resta da solo in fondo alla pagina.'
          : 'Il file si può reimportare: capitoli e scene tornano uguali (il frontespizio viene saltato).'}
      </p>
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Annulla
        </button>
        <button type="button" className="primary" disabled={busy || (auto && autoFormats.length === 0)} onClick={go}>
          {busy ? 'Esporto…' : auto ? 'Salva ed esporta ora' : window.lore.platform === 'android' ? 'Esporta su OneDrive' : 'Esporta…'}
        </button>
      </div>
    </Modal>
  )
}
