// Pagina di scrittura di una scena: colonna centrale, carattere a scelta, zoom, schermo intero,
// i suoi comandi (parole, stato, carattere, versioni…) vanno nella barra di stato in fondo alla finestra.

import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStatusSlot } from './StatusBar'
import { Frontmatter, serializeNote } from '@shared/note'
import { bookOf, countText, sceneStatus, scenesInOrder } from '@shared/manuscript'
import { type StatusChoice, currentChoice, revLabel, revOf, statusChoices } from '@shared/revisions'
import { changeSceneStatus, isLatestVersion, renameScene, sceneBaseName, versionsOf } from '../revisionsStore'
import { Note, vault } from '../store'
import { Editor } from '../editor/Editor'
import { useDialogs } from './dialogs'
import { MANUSCRIPT_TAB, manuscriptTree } from './ManuscriptView'
import { countWords, flushWriting, updateWriting, useWriting } from '../writingStore'
import { VersionsDialog } from './VersionsDialog'
import { afterSave, beginSession } from '../versionsStore'
import { APP_SHORTCUTS, BUTTON_SHORTCUTS as BS, buttonAttrs, comboText, keyAttrs, titleWith } from '../shortcuts'

interface Props {
  note: Note
  onOpenLink: (target: string, newTab: boolean) => void
  onOpenPath: (path: string, newTab: boolean) => void
  onRenamed: (oldPath: string, newPath: string) => void
  /** È nel riquadro attivo: i suoi comandi vanno nella barra di stato in fondo alla finestra. */
  active?: boolean
}

const SAVE_DELAY = 700
const fmt = (n: number): string => n.toLocaleString('it-IT')
const FULL = 'scrittura-piena'

let lastCount: { md: string; counts: { words: number; chars: number } } | null = null
/** Parole e caratteri del testo: a ogni tasto servono due volte (parole del giorno e barra in basso). */
function count(md: string): { words: number; chars: number } {
  if (lastCount?.md !== md) lastCount = { md, counts: countText(md) }
  return lastCount.counts
}

export function WritingView({ note, onOpenLink, onOpenPath, onRenamed, active = true }: Props): React.JSX.Element {
  const slot = useStatusSlot()
  const dialogs = useDialogs()
  const stats = useWriting()
  const [fm, setFm] = useState<Frontmatter>(note.fm)
  const [body, setBody] = useState(note.body)
  const [saveState, setSaveState] = useState<'salvato' | 'modificato' | 'errore'>('salvato')
  const [full, setFull] = useState(false)
  const [versions, setVersions] = useState(false)
  /** Testo del file all'apertura: è la prima versione che si conserva, se si cambia qualcosa. */
  const opened = useRef(note.text)
  const pending = useRef<{ fm: Frontmatter; body: string } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const pathRef = useRef(note.path)
  const mine = useRef(note.text)
  /** Parole al momento dell'ultimo conteggio: la differenza va nelle parole del giorno. */
  const counted = useRef(countText(note.body).words)
  pathRef.current = note.path

  const flush = async (): Promise<void> => {
    window.clearTimeout(timer.current)
    const p = pending.current
    if (!p) return
    pending.current = null
    mine.current = serializeNote(p.fm, p.body, note.fmError ? note.rawFm : undefined)
    try {
      await vault.save(pathRef.current, p.fm, p.body)
      if (!pending.current) setSaveState('salvato')
      if (p.fm.id) void afterSave(String(p.fm.id), opened.current, mine.current)
    } catch (e) {
      setSaveState('errore')
      dialogs.toast(`Salvataggio non riuscito: ${(e as Error).message}`)
    }
  }

  const schedule = (nfm: Frontmatter, nbody: string): void => {
    // le versioni stanno sotto l'id della scena: chi arriva da Obsidian senza id lo riceve alla prima modifica
    if (!nfm.id) {
      nfm = { ...nfm, id: crypto.randomUUID() }
      setFm(nfm)
    }
    pending.current = { fm: nfm, body: nbody }
    setSaveState('modificato')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, SAVE_DELAY)
  }

  useEffect(() => {
    if (note.fm.id) beginSession(String(note.fm.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const onUnload = (): void => {
      void flush()
      flushWriting()
    }
    window.addEventListener('beforeunload', onUnload)
    return () => {
      window.removeEventListener('beforeunload', onUnload)
      void flush()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // modifica arrivata da fuori: si ricarica senza contarla come scritta oggi
  useEffect(() => {
    if (pending.current || note.text === mine.current) return
    mine.current = note.text
    setFm(note.fm)
    setBody(note.body)
    counted.current = countText(note.body).words
  }, [note.text, note.fm, note.body])

  // schermo intero: nasconde barra in alto ed elenco; Esc per uscire
  useEffect(() => {
    document.body.classList.toggle(FULL, full)
    if (!full) return
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && !document.querySelector('.modal-back')) setFull(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove(FULL)
    }
  }, [full])
  useEffect(() => {
    if (!full || window.lore.platform === 'android') return
    document.documentElement.requestFullscreen?.().catch(() => undefined)
    const onChange = (): void => {
      if (!document.fullscreenElement) setFull(false)
    }
    document.addEventListener('fullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    }
  }, [full])

  const onText = (md: string): void => {
    setBody(md)
    schedule(fm, md)
    const words = count(md).words
    countWords(words - counted.current, bookOf(pathRef.current))
    counted.current = words
  }

  const rename = async (): Promise<void> => {
    const base = sceneBaseName(note)
    const name = (await dialogs.prompt('Rinomina la scena', base, 'Rinomina'))?.trim()
    if (!name || name === base) return
    await flush()
    try {
      // con le revisioni si rinominano tutte le versioni
      for (const r of await renameScene(note.path, name)) onRenamed(r.from, r.to)
    } catch (e) {
      dialogs.toast((e as Error).message)
    }
  }

  /** Nuovo stato: la versione di prima resta in un file a parte e si continua in quella nuova. */
  const changeStatus = async (choice: StatusChoice): Promise<void> => {
    await flush()
    const was = revOf(fm)
    try {
      const r = await changeSceneStatus(note.path, choice)
      if (r.path === note.path) return
      onRenamed(note.path, r.path)
      dialogs.toast(`${revLabel(was)} salvata a parte${r.archived ? ` in «${vault.notes.get(r.archived)?.title ?? ''}»` : ''}: ora scrivi in «${vault.notes.get(r.path)?.title ?? ''}»`)
    } catch (e) {
      dialogs.toast(`Cambio di stato non riuscito: ${(e as Error).message}`)
    }
  }

  const go = async (path: string): Promise<void> => {
    await flush()
    onOpenPath(path, false)
  }

  /** Apre le versioni; se la scena non ha ancora un id gliene dà uno. */
  const openVersions = async (): Promise<void> => {
    if (!fm.id) {
      schedule({ ...fm }, body)
      await flush()
    } else await flush()
    setVersions(true)
  }

  /** Rimette il testo di una versione: non conta come parole scritte oggi. */
  const restore = async (b: string): Promise<void> => {
    setBody(b)
    counted.current = countText(b).words
    schedule(fm, b)
    await flush()
  }

  // l'ordine delle scene cambia solo quando cambiano i file, non a ogni tasto
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scenes = useMemo(() => scenesInOrder(manuscriptTree()), [vault.version])
  const idx = scenes.findIndex((s) => s.path === note.path)
  const prev = idx > 0 ? scenes[idx - 1] : undefined
  const next = idx >= 0 && idx < scenes.length - 1 ? scenes[idx + 1] : undefined
  const crumbs = note.path.split('/').slice(1, -1)
  const status = sceneStatus(fm.stato)
  const rev = revOf(fm)
  // una versione vecchia (bozza o revisione già superata): si rilegge, lo stato non si cambia da qui
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const latest = useMemo(() => isLatestVersion(note.path), [vault.version, note.path])
  const live = latest ? undefined : versionsOf(note.path).at(-1)
  const { words, chars } = count(body)

  return (
    <article className={'writing font-' + stats.carattere}>
      <header className="writing-head">
        <nav className="writing-nav">
          <button type="button" onClick={() => onOpenPath(MANUSCRIPT_TAB, false)} title={titleWith(APP_SHORTCUTS.manuscript, 'Torna al manoscritto')} {...keyAttrs(APP_SHORTCUTS.manuscript)}>
            📖
          </button>
          <span className="note-crumbs" title={note.path}>
            {crumbs.join(' › ')}
          </span>
          <span className="writing-arrows">
            <button type="button" disabled={!prev} title={prev ? `Scena precedente: ${prev.name} (${comboText(BS.prevScene.combo)})` : undefined} {...buttonAttrs(BS.prevScene)} onClick={() => prev && go(prev.path)}>
              ‹
            </button>
            <button type="button" disabled={!next} title={next ? `Scena seguente: ${next.name} (${comboText(BS.nextScene.combo)})` : undefined} {...buttonAttrs(BS.nextScene)} onClick={() => next && go(next.path)}>
              ›
            </button>
          </span>
        </nav>
        <h1 className="writing-title">
          <button type="button" className="title-button" title={titleWith(BS.rename)} {...buttonAttrs(BS.rename)} onClick={rename}>
            {sceneBaseName(note)}
          </button>
          {typeof fm.scena === 'string' && <small className="writing-rev">{revLabel(rev)}</small>}
        </h1>
        {live && (
          <p className="writing-old">
            Questa è una versione passata della scena.{' '}
            <button type="button" className="link-button" onClick={() => void go(live.path)}>
              Vai all'ultima ({revLabel(revOf(live.fm))})
            </button>
          </p>
        )}
      </header>
      <section className="writing-page" style={{ fontSize: `${stats.zoom * 100}%` }} aria-label="Testo della scena">
        <Editor key={note.path} value={body} onChange={onText} onOpenLink={onOpenLink} placeholder="C'era una volta…" worldNames path={note.path} onRenamed={onRenamed} />
      </section>
      {active && slot
        ? createPortal(
            <>
              <span className="wb-count" title={`${fmt(chars)} caratteri`}>
                <b>{fmt(words)}</b> parole · {fmt(chars)} car.
              </span>
              <select
                aria-label="Stato della scena"
                title={titleWith(BS.status)}
                {...buttonAttrs(BS.status)}
                className={'wb-status ' + status}
                value={currentChoice(rev)}
                disabled={!latest}
                onChange={(e) => void changeStatus(e.target.value as StatusChoice)}
              >
                {statusChoices(rev).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <span className="wb-tools">
                <button type="button" title={titleWith(BS.zoomOut)} {...buttonAttrs(BS.zoomOut)} onClick={() => updateWriting((s) => ({ ...s, zoom: Math.max(0.6, +(s.zoom - 0.1).toFixed(2)) }))}>
                  A−
                </button>
                <button type="button" title={titleWith(BS.zoomIn)} {...buttonAttrs(BS.zoomIn)} onClick={() => updateWriting((s) => ({ ...s, zoom: Math.min(2, +(s.zoom + 0.1).toFixed(2)) }))}>
                  A+
                </button>
                <button
                  type="button"
                  title={titleWith(BS.font, stats.carattere === 'serif' ? 'Carattere da macchina da scrivere' : 'Carattere da libro')}
                  {...buttonAttrs(BS.font)}
                  onClick={() => updateWriting((s) => ({ ...s, carattere: s.carattere === 'serif' ? 'macchina' : 'serif' }))}
                >
                  {stats.carattere === 'serif' ? '⌨' : '𝔄'}
                </button>
                <button type="button" title={titleWith(BS.versions, 'Versioni della scena: vedere, confrontare, tornare indietro')} {...buttonAttrs(BS.versions)} onClick={openVersions}>
                  🕘
                </button>
                <button type="button" title={full ? 'Esci dallo schermo intero (Esc)' : titleWith(BS.fullscreen)} {...buttonAttrs(BS.fullscreen)} aria-pressed={full} onClick={() => setFull(!full)}>
                  ⛶
                </button>
              </span>
              <span className={'save-status ' + saveState}>{saveState === 'salvato' ? 'Salvato' : saveState === 'errore' ? 'Errore!' : '…'}</span>
            </>,
            slot
          )
        : null}
      {versions && fm.id ? (
        <VersionsDialog
          id={String(fm.id)}
          title={note.title}
          currentText={mine.current}
          currentBody={body}
          onRestore={restore}
          onClose={() => setVersions(false)}
        />
      ) : null}
    </article>
  )
}
