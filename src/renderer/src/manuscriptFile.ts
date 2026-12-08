// Legge un file scelto per l'importazione del manoscritto: Word (.docx), Markdown o testo semplice.

import mammoth from 'mammoth'
import TurndownService from 'turndown'
import JSZip from 'jszip'
import { LINE_MARKER, wordLinesToMarkers } from '@shared/manuscript'

export interface ManuscriptSource {
  text: string
  kind: 'md' | 'txt'
}

/** Word → HTML (mammoth) → Markdown (turndown). Titoli, grassetto, corsivo, elenchi restano; le immagini no. */
export async function docxToMarkdown(source: ArrayBuffer): Promise<string> {
  const data = await markWordLines(source)
  // nell'app (browser) mammoth vuole arrayBuffer; nei test (Node) vuole buffer
  const NodeBuffer = (globalThis as { Buffer?: { from(d: ArrayBuffer): unknown } }).Buffer
  const input = (NodeBuffer ? { buffer: NodeBuffer.from(data) } : { arrayBuffer: data }) as { arrayBuffer: ArrayBuffer }
  const { value: html } = await mammoth.convertToHtml(
    input,
    {
      // titoli scritti con gli stili italiani di Word
      styleMap: [
        "p[style-name='Titolo 1'] => h1:fresh",
        "p[style-name='Titolo 2'] => h2:fresh",
        "p[style-name='Titolo 3'] => h3:fresh",
        // frontespizio (titolo del libro, sottotitolo o autore): non è testo del libro
        "p[style-name='Title'] => !",
        "p[style-name='Titolo'] => !",
        "p[style-name='Subtitle'] => !",
        "p[style-name='Sottotitolo'] => !"
      ]
    }
  )
  const td = new TurndownService({ headingStyle: 'atx', emDelimiter: '*', strongDelimiter: '**', bulletListMarker: '-' })
  td.remove(['img', 'style', 'script'])
  // il segnaposto delle righe di Word diventa la riga Markdown (nell'editor ⁂)
  return td
    .turndown(html)
    .split('\n')
    .map((l) => (l.includes(LINE_MARKER) ? '\n---\n' : l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
}

/** Mammoth ignora i bordi dei paragrafi: prima segno le righe di Word nel documento. */
async function markWordLines(data: ArrayBuffer): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(data)
  const doc = zip.file('word/document.xml')
  if (!doc) return data
  const xml = await doc.async('string')
  const marked = wordLinesToMarkers(xml)
  if (marked === xml) return data
  zip.file('word/document.xml', marked)
  return zip.generateAsync({ type: 'arraybuffer' })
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
