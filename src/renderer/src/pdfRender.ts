// Il PDF vero e proprio, con pdfmake: EB Garamond (incluso) o Times (carattere standard del PDF).
// Si carica solo quando si esporta.

import pdfMake from 'pdfmake/build/pdfmake'
import timesContainer from 'pdfmake/build/standard-fonts/Times.js'
import regular from '@fontsource/eb-garamond/files/eb-garamond-latin-400-normal.woff?url'
import italic from '@fontsource/eb-garamond/files/eb-garamond-latin-400-italic.woff?url'
import bold from '@fontsource/eb-garamond/files/eb-garamond-latin-700-normal.woff?url'
import boldItalic from '@fontsource/eb-garamond/files/eb-garamond-latin-700-italic.woff?url'
import type { ExportNode, ExportOptions } from '@shared/exportCommon'
import { PDF_FONTS, buildPdfDefinition } from '@shared/pdfExport'

const FILES = { 'gar-r.woff': regular, 'gar-i.woff': italic, 'gar-b.woff': bold, 'gar-bi.woff': boldItalic }

let ready: Promise<void> | null = null

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

function loadFonts(): Promise<void> {
  ready ??= (async () => {
    const vfs: Record<string, string> = {}
    for (const [name, url] of Object.entries(FILES)) {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`Carattere ${name} non trovato`)
      vfs[name] = toBase64(await r.arrayBuffer())
    }
    pdfMake.addVirtualFileSystem(vfs)
    pdfMake.addFontContainer(timesContainer)
    pdfMake.addFonts({
      [PDF_FONTS.garamond]: { normal: 'gar-r.woff', italics: 'gar-i.woff', bold: 'gar-b.woff', bolditalics: 'gar-bi.woff' }
    })
  })().catch((e) => {
    ready = null
    throw e
  })
  return ready
}

/** Il PDF del libro (o di una sua parte), pronto da salvare. */
export async function buildPdf(root: ExportNode, opts: ExportOptions): Promise<ArrayBuffer> {
  await loadFonts()
  const buf: Uint8Array = await pdfMake.createPdf(buildPdfDefinition(root, opts)).getBuffer()
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}
