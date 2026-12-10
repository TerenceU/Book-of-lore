// Ingranaggio: finestra delle opzioni: informazioni, manoscritto, aggiornamenti.
import { useEffect, useRef, useState } from 'react'
import { settingsKeys } from './arrowNav'
import type { UpdateState } from '@shared/api'
import { Modal } from './dialogs'
import { PrefsForm } from './WritingDiary'
import { EditorPrefsForm } from './EditorPrefsForm'
import { MarksPrefsForm } from './MarksPrefsForm'
import { PersonalFixesEditor } from './PersonalFixes'
import { TicPrefsForm } from './TicPrefsForm'
import { BUTTON_SHORTCUTS as BS, buttonAttrs, titleWith } from '../shortcuts'

const REPO = 'https://github.com/TerenceU/Book-of-lore'

type Section = 'info' | 'manoscritto' | 'editor' | 'correzioni' | 'personali' | 'tic' | 'updates'

export function SettingsButton({ className }: { className?: string }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className={'icon-button' + (className ? ' ' + className : '')}
        title={titleWith(BS.options)}
        {...buttonAttrs(BS.options)}
        aria-label="Opzioni"
        onClick={() => setOpen(true)}
      >
        ⚙
      </button>
      {open && <SettingsDialog onClose={() => setOpen(false)} />}
    </>
  )
}

/** Versione scritta piccola in basso. */
export function VersionTag(): React.JSX.Element {
  return <div className="app-version">Book Of Lore {__APP_VERSION__}</div>
}

function SettingsDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const [section, setSection] = useState<Section>('info')
  const wrap = useRef<HTMLDivElement>(null)
  // si parte dalla sezione scelta: da lì le frecce (vedi settingsKeys)
  useEffect(() => wrap.current?.querySelector<HTMLElement>('.settings-nav button.active')?.focus(), [])
  return (
    <Modal title="Opzioni" onClose={onClose} wide>
      <div className="settings-keys" ref={wrap} onKeyDown={settingsKeys}>
      <div className="settings">
        <nav className="settings-nav" aria-label="Sezioni delle opzioni">
          <button type="button" className={section === 'info' ? 'active' : ''} onClick={() => setSection('info')}>
            Informazioni
          </button>
          <button type="button" className={section === 'manoscritto' ? 'active' : ''} onClick={() => setSection('manoscritto')}>
            Manoscritto
          </button>
          <button type="button" className={'sub' + (section === 'editor' ? ' active' : '')} onClick={() => setSection('editor')}>
            Editor di testo
          </button>
          <button type="button" className={'sub' + (section === 'correzioni' ? ' active' : '')} onClick={() => setSection('correzioni')}>
            Correzioni
          </button>
          <button type="button" className={'sub sub2' + (section === 'personali' ? ' active' : '')} onClick={() => setSection('personali')}>
            Correzioni personali
          </button>
          <button type="button" className={'sub sub2' + (section === 'tic' ? ' active' : '')} onClick={() => setSection('tic')}>
            Ricerca tic
          </button>
          <button type="button" className={section === 'updates' ? 'active' : ''} onClick={() => setSection('updates')}>
            Aggiornamenti
          </button>
        </nav>
        <div className="settings-body">{section === 'info' ? (
            <Info />
          ) : section === 'manoscritto' ? (
            <PrefsForm />
          ) : section === 'editor' ? (
            <EditorPrefsForm />
          ) : section === 'correzioni' ? (
            <MarksPrefsForm onPersonal={() => setSection('personali')} />
          ) : section === 'personali' ? (
            <PersonalFixesEditor />
          ) : section === 'tic' ? (
            <TicPrefsForm onLooks={() => setSection('correzioni')} />
          ) : (
            <UpdatesPanel />
          )}</div>
      </div>
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Chiudi
        </button>
      </div>
      </div>
    </Modal>
  )
}

function Info(): React.JSX.Element {
  const mobile = window.lore.platform === 'android'
  return (
    <dl className="settings-info">
      <dt>Versione</dt>
      <dd>{__APP_VERSION__}</dd>
      <dt>Dispositivo</dt>
      <dd>{mobile ? 'Telefono Android, mondi su OneDrive' : 'PC Windows, mondi in una cartella'}</dd>
      <dt>Codice e versioni</dt>
      <dd>
        <a href={REPO} target="_blank" rel="noreferrer">
          GitHub
        </a>{' '}
        ·{' '}
        <a href={`${REPO}/releases`} target="_blank" rel="noreferrer">
          tutte le versioni
        </a>
      </dd>
      <dt>Licenza</dt>
      <dd>MIT. Mappe e stemmi in arrivo grazie ad Azgaar (Fantasy Map Generator, Armoria).</dd>
    </dl>
  )
}

function describe(s: UpdateState): string {
  switch (s.state) {
    case 'idle':
      return 'Non ancora controllato.'
    case 'checking':
      return 'Controllo in corso…'
    case 'none':
      return 'Hai già la versione più recente.'
    case 'downloading':
      return `Scarico la versione ${s.version ?? 'nuova'}${s.percent != null ? ` (${s.percent}%)` : ''}…`
    case 'ready':
      return `Versione ${s.version} scaricata: riavvia per usarla.`
    case 'apk':
      return `Versione ${s.version}: serve il nuovo APK.`
    case 'error':
      return `Controllo non riuscito: ${s.message}`
    case 'manual':
      return s.message
  }
}

function UpdatesPanel(): React.JSX.Element {
  const up = window.lore.updates
  const [s, setS] = useState<UpdateState>({ state: 'idle' })
  useEffect(() => {
    if (!up) return
    void up.status().then(setS)
    return up.onStatus(setS)
  }, [up])
  if (!up) return <p>Questa copia dell'app non si aggiorna da sola.</p>
  const busy = s.state === 'checking' || s.state === 'downloading'
  return (
    <div className="settings-updates">
      <p>
        Versione in uso: <b>{__APP_VERSION__}</b>
      </p>
      <p className={'update-state ' + s.state} role="status">
        {describe(s)}
      </p>
      <div className="modal-buttons left">
        {s.state === 'ready' || s.state === 'apk' ? (
          <button type="button" className="primary" onClick={() => void up.install()}>
            {s.state === 'apk' ? "Scarica l'APK" : 'Riavvia e aggiorna'}
          </button>
        ) : (
          <button
            type="button"
            className="primary"
            disabled={busy || s.state === 'manual'}
            onClick={async () => setS(await up.check())}
          >
            Controlla adesso
          </button>
        )}
      </div>
      <p className="hint">
        Le novità arrivano dalle Release su GitHub. L'app controlla da sola all'avvio
        {window.lore.platform === 'android' ? ' e quando torna in primo piano.' : ' e ogni 6 ore.'}
      </p>
    </div>
  )
}
