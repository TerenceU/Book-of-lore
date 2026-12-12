import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import { creaMotore, fusionePredefinita } from './fusione'
import { leggiLingua, scriviLingua, type Lingua, type Voce } from './lingua'
import { paroleDaVoci, risolviSorgenti, SORGENTI, type Sorgente } from './sorgenti'
import { foglioXml, nomeFoglio, vociInXlsx } from './excel'

const metowir: Voce[] = [
  { it: 'casa|dimora', parola: 'kelvar' },
  { it: 'fuoco', parola: 'shaen' },
  { it: 'Casa', parola: 'altra' }, // vale la prima voce
  { it: 'vuota', parola: '' }
]

describe('una lingua inventata come lingua di partenza', () => {
  it('il suo dizionario diventa l’elenco italiano → parola', () => {
    expect(paroleDaVoci(metowir)).toEqual({ casa: 'kelvar', dimora: 'kelvar', fuoco: 'shaen' })
  })

  it('le parole si prendono dalla lingua collegata, sempre aggiornate', () => {
    const so: Sorgente = { codice: 'me', nome: 'Metowir', abbr: 'met.', passi: [{ tipo: 'minuscole' }], lingua: 'id-metowir' }
    const [r] = risolviSorgenti([so], (id) => (id === 'id-metowir' ? { voci: metowir } : null))
    expect(r.parole).toEqual({ casa: 'kelvar', dimora: 'kelvar', fuoco: 'shaen' })
    // lingua non (ancora) letta: nessuna parola, ma la sorgente resta
    expect(risolviSorgenti([so], () => undefined)[0].parole).toEqual({})
  })

  it('l’elfico genera le parole partendo dal metowir', () => {
    const f = fusionePredefinita()
    f.gruppiCampi = [{ nome: 'Tutto', campi: [], radice: ['me'], mescola: ['fr'] }]
    f.gruppoPredefinito = 'Tutto'
    const so: Sorgente = { codice: 'me', nome: 'Metowir', abbr: 'met.', passi: [{ tipo: 'minuscole' }], lingua: 'm' }
    const m = creaMotore(f, risolviSorgenti([...SORGENTI, so], () => ({ voci: metowir })))
    expect(m.genera({ it: 'casa', fr: 'maison' }, 'noun.artifact', new Set())?.origine).toMatch(/met\. kelvar/)
  })

  it('si salva il collegamento, non le parole', () => {
    const l = leggiLingua(JSON.stringify({ nome: 'Elfico', modo: 'automatica', voci: [], sorgenti: [{ codice: 'me', nome: 'Metowir', lingua: 'm', parole: { casa: 'x' } }] })) as Lingua
    expect(l.sorgenti?.[0]).toMatchObject({ codice: 'me', lingua: 'm' })
    expect(l.sorgenti?.[0].parole).toBeUndefined()
    expect(JSON.parse(scriviLingua(l)).sorgenti[0].lingua).toBe('m')
  })
})

describe('dizionario in Excel', () => {
  it('un vero .xlsx: intestazione, una riga per voce, testo protetto', async () => {
    const voci: Voce[] = [{ it: 'io|me', parola: 'yaya', campo: 'persone', origine: 'ebr. <ani> & fr. moi', note: '' }]
    const zip = await JSZip.loadAsync(await vociInXlsx(voci, 'Metowir'))
    expect(Object.keys(zip.files)).toEqual(
      expect.arrayContaining(['[Content_Types].xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/styles.xml'])
    )
    const foglio = await zip.file('xl/worksheets/sheet1.xml')!.async('string')
    expect(foglio).toContain('>Italiano<')
    expect(foglio).toContain('>io, me<')
    expect(foglio).toContain('ebr. &lt;ani&gt; &amp; fr. moi')
    expect(foglio).toContain('<autoFilter ref="A1:E2"/>')
    expect(await zip.file('xl/workbook.xml')!.async('string')).toContain('name="Metowir"')
  })

  it('nome del foglio valido per Excel', () => {
    expect(nomeFoglio('Elfico: [alto]/antico, una lingua molto lunga')).toHaveLength(31)
    expect(nomeFoglio('a/b')).toBe('a b')
    expect(foglioXml([])).toContain('<autoFilter ref="A1:E1"/>')
  })
})
