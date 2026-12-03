import { describe, expect, it } from 'vitest'
import { parseNote, serializeNote } from './note'

describe('note', () => {
  it('legge frontmatter e corpo', () => {
    const n = parseNote('---\nid: abc\nrazze:\n  - "[[Umani]]"\n---\n\nCiao [[Lonstadrek]]\n')
    expect(n.frontmatter).toEqual({ id: 'abc', razze: ['[[Umani]]'] })
    expect(n.body).toBe('Ciao [[Lonstadrek]]\n')
  })

  it('senza frontmatter', () => {
    expect(parseNote('# Titolo\ntesto')).toEqual({ frontmatter: {}, body: '# Titolo\ntesto' })
  })

  it('CRLF e BOM', () => {
    const n = parseNote('\uFEFF---\r\nid: x\r\n---\r\ntesto\r\n')
    expect(n.frontmatter).toEqual({ id: 'x' })
    expect(n.body).toBe('testo\r\n')
  })

  it('conserva un frontmatter non valido', () => {
    const n = parseNote('---\nid: [rotto\n---\ntesto')
    expect(n.frontmatterError).toBeTruthy()
    expect(serializeNote(n.frontmatter, n.body, n.rawFrontmatter)).toBe('---\nid: [rotto\n---\n\ntesto\n')
  })

  it('andata e ritorno, senza i campi vuoti, link tra virgolette', () => {
    const text = serializeNote(
      { id: 'abc', tipo: 'personaggi', razze: ['[[Umani]]'], vuoto: '', lista: [], morto: false, ordine: 0 },
      'Corpo'
    )
    expect(text).toBe('---\nid: abc\ntipo: personaggi\nrazze:\n  - "[[Umani]]"\nordine: 0\n---\n\nCorpo\n')
    const back = parseNote(text)
    expect(back.frontmatter.razze).toEqual(['[[Umani]]'])
    expect(back.body).toBe('Corpo\n')
  })

  it('nota senza campi', () => {
    expect(serializeNote({}, 'solo testo')).toBe('solo testo\n')
  })
})
