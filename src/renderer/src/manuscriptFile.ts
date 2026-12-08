// Legge un file scelto per l'importazione del manoscritto: Word (.docx), Markdown o testo semplice.

import mammoth from 'mammoth'
import TurndownService from 'turndown'

export interface ManuscriptSource {
  text: string
  kind: 'md' | 'txt'
}

/** Word → HTML (mammoth) → Markdown (turndown). Titoli, grassetto, corsivo, elenchi restano; le immagini no. */
export async function docxToMarkdown(data: ArrayBuffer): Promise<string> {
  // nell'app (browser) mammoth vuole arrayBuffer; nei test (Node) vuole buffer
  const NodeBuffer = (globalThis as { Buffer?: { from(d: ArrayBuffer): unknown } }).Buffer
  const input = (NodeBuffer ? { buffer: NodeBuffer.from(data) } : { arrayBuffer: data }) as { arrayBuffer: ArrayBuffer }
  const { value: html } = await mammoth.convertToHtml(
    input,
    {
      // titoli scritti con gli stili italiani di Word
      styleMap: ["p[style-name='Titolo 1'] => h1:fresh", "p[style-name='Titolo 2'] => h2:fresh", "p[style-name='Titolo 3'] => h3:fresh"]
    }
  )
  const td = new TurndownService({ headingStyle: 'atx', emDelimiter: '*', strongDelimiter: '**', bulletListMarker: '-' })
  td.remove(['img', 'style', 'script'])
  return td.turndown(html)
}

export async function readManuscriptFile(file: File): Promise<ManuscriptSource> {
  const ext = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? ''
  if (ext === 'doc') throw new Error('I vecchi file .doc non si leggono: aprilo con Word e salvalo come .docx')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b // "PK": .docx, .odt, .zip…
  if (ext === 'docx' || (zip && ext !== 'odt')) {
    try {
      return { text: await docxToMarkdown(bytes.buffer), kind: 'md' }
    } catch {
      throw new Error(`"${file.name}" non è un documento Word leggibile`)
    }
  }
  if (zip || bytes.subarray(0, 4096).includes(0))
    throw new Error(`"${file.name}" non è un file di testo: si importano .docx, .md e .txt`)
  return { text: new TextDecoder('utf-8').decode(bytes), kind: ext === 'md' || ext === 'markdown' ? 'md' : 'txt' }
}
