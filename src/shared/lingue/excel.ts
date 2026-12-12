// Dizionario di una lingua in un vero file Excel (.xlsx): un foglio con intestazione in grassetto,
// prima riga bloccata e filtri. Un .xlsx è uno zip di file XML: si scrive a mano, senza librerie apposta.
import JSZip from 'jszip'
import type { Voce } from './lingua'

const COLONNE: { titolo: string; larghezza: number; di: (v: Voce) => string }[] = [
  { titolo: 'Italiano', larghezza: 28, di: (v) => v.it.split('|').join(', ') },
  { titolo: 'Parola', larghezza: 22, di: (v) => v.parola },
  { titolo: 'Gruppo', larghezza: 20, di: (v) => v.campo ?? '' },
  { titolo: 'Origine', larghezza: 40, di: (v) => v.origine ?? '' },
  { titolo: 'Note', larghezza: 40, di: (v) => v.note ?? '' }
]

/** Testo sicuro dentro l'XML (via anche i caratteri di controllo, che Excel rifiuta). */
const xml = (t: string): string =>
  // eslint-disable-next-line no-control-regex
  t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!)

/** «A», «B»… per le colonne (bastano le prime 26). */
const lettera = (i: number): string => String.fromCharCode(65 + i)

/** Il nome del foglio: al massimo 31 caratteri, senza quelli vietati da Excel. */
export const nomeFoglio = (nome: string): string => nome.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Dizionario'

export function foglioXml(voci: Voce[]): string {
  const cella = (r: number, c: number, t: string, stile = 0): string =>
    `<c r="${lettera(c)}${r}" t="inlineStr"${stile ? ` s="${stile}"` : ''}><is><t xml:space="preserve">${xml(t)}</t></is></c>`
  const righe = [`<row r="1">${COLONNE.map((col, c) => cella(1, c, col.titolo, 1)).join('')}</row>`]
  voci.forEach((v, i) => {
    const r = i + 2
    righe.push(`<row r="${r}">${COLONNE.map((col, c) => cella(r, c, col.di(v))).join('')}</row>`)
  })
  const ultima = `${lettera(COLONNE.length - 1)}${voci.length + 1}`
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    `<cols>${COLONNE.map((col, c) => `<col min="${c + 1}" max="${c + 1}" width="${col.larghezza}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${righe.join('')}</sheetData>` +
    `<autoFilter ref="A1:${ultima}"/>` +
    '</worksheet>'
  )
}

/** Il dizionario come file .xlsx. */
export async function vociInXlsx(voci: Voce[], nome: string): Promise<ArrayBuffer> {
  const foglio = nomeFoglio(nome)
  const zip = new JSZip()
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      '</Types>'
  )
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
      '</Relationships>'
  )
  zip.file(
    'xl/workbook.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
      `<sheets><sheet name="${xml(foglio)}" sheetId="1" r:id="rId1"/></sheets>` +
      `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${xml(foglio.replace(/'/g, "''"))}'!$A$1:$${lettera(COLONNE.length - 1)}$${voci.length + 1}</definedName></definedNames>` +
      '</workbook>'
  )
  zip.file(
    'xl/_rels/workbook.xml.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '</Relationships>'
  )
  zip.file(
    'xl/styles.xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
      '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' +
      '<fill><patternFill patternType="solid"><fgColor rgb="FFF1E4C3"/><bgColor indexed="64"/></patternFill></fill></fills>' +
      '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
      '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
  )
  zip.file('xl/worksheets/sheet1.xml', foglioXml(voci))
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}
