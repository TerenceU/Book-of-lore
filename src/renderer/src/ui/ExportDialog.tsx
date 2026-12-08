// «Esporta in Word»: un libro, un atto, un capitolo o una scena del manoscritto in un .docx.

import { useState } from 'react'
import type { ExportNode } from '@shared/docxExport'
import { LEVEL_LABEL, MsNode } from '@shared/manuscript'
import { vault } from '../store'
import { Modal, useDialogs } from './dialogs'

const AUTHOR_KEY = 'bol-autore'

function toExport(n: MsNode): ExportNode {
  return {
    kind: n.kind,
    level: n.level,
    name: n.name,
    body: n.kind === 'scene' ? (vault.notes.get(n.path)?.body ?? '') : undefined,
    children: n.children.map(toExport)
  }
}

export function ExportDialog({ node, onClose }: { node: MsNode; onClose: () => void }): React.JSX.Element {
  const dialogs = useDialogs()
  const isBook = node.level === 'libro'
  const [titlePage, setTitlePage] = useState(isBook)
  const [sceneTitles, setSceneTitles] = useState(false)
  const [author, setAuthor] = useState(() => {
    try {
      return localStorage.getItem(AUTHOR_KEY) ?? ''
    } catch {
      return ''
    }
  })
  const [busy, setBusy] = useState(false)
  const what = node.kind === 'scene' ? 'la scena' : `${node.level === 'atto' ? "l'" : 'il '}${LEVEL_LABEL[node.level!].toLowerCase()}`

  const go = async (): Promise<void> => {
    setBusy(true)
    try {
      try {
        localStorage.setItem(AUTHOR_KEY, author.trim())
      } catch {
        /* solo comodità */
      }
      // la libreria per Word si carica solo quando serve
      const { buildDocx, exportFileName } = await import('@shared/docxExport')
      const data = await buildDocx(toExport(node), { titlePage: isBook && titlePage, author: author.trim() || undefined, sceneTitles })
      const where = await window.lore.saveExport(exportFileName(node.name), data)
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
    <Modal title="Esporta in Word" onClose={onClose}>
      <p>
        Esporta {what} «{node.name}» ({node.words.toLocaleString('it-IT')} parole) in un documento .docx.
      </p>
      <div className="export-options">
        {isBook && (
          <label>
            <input type="checkbox" checked={titlePage} onChange={(e) => setTitlePage(e.target.checked)} /> Frontespizio con il titolo
          </label>
        )}
        {isBook && titlePage && (
          <label className="export-author">
            Autore
            <input type="text" value={author} placeholder="(facoltativo)" onChange={(e) => setAuthor(e.target.value)} />
          </label>
        )}
        {node.kind === 'group' && (
          <label>
            <input type="checkbox" checked={sceneTitles} onChange={(e) => setSceneTitles(e.target.checked)} /> Titoli delle scene (altrimenti
            le scene sono separate da «* * *»)
          </label>
        )}
      </div>
      <p className="hint">
        Ogni capitolo comincia su una pagina nuova, con i numeri di pagina in basso. Il file si può reimportare: capitoli e scene
        tornano uguali.
      </p>
      <div className="modal-buttons">
        <button type="button" onClick={onClose}>
          Annulla
        </button>
        <button type="button" className="primary" disabled={busy} onClick={go}>
          {busy ? 'Esporto…' : window.lore.platform === 'android' ? 'Esporta su OneDrive' : 'Esporta…'}
        </button>
      </div>
    </Modal>
  )
}
