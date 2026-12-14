import { describe, expect, it } from 'vitest'
import { findFolder, folderMenu, type TreeNode } from './tree'

const folder = (path: string, children: TreeNode[] = []): TreeNode => ({
  key: path,
  kind: 'folder',
  name: path.split('/').pop()!,
  path,
  children
})
const note = (path: string): TreeNode => ({ key: path, kind: 'note', name: path, path, children: [] })

describe('folderMenu', () => {
  it('una cartella vuota è una voce semplice', () => {
    const picked: [string, boolean][] = []
    const it = folderMenu(folder('Personaggi'), 'Personaggio', (p, n) => picked.push([p, n]))
    expect(it.children).toBeUndefined()
    it.action!()
    expect(picked).toEqual([['Personaggi', false]])
  })

  it('mostra cartelle e schede: ogni voce può fare da contenitore', () => {
    const picked: [string, boolean][] = []
    const tree = folder('Luoghi', [folder('Luoghi/Nord', [folder('Luoghi/Nord/Monti')]), folder('Luoghi/Sud'), note('Luoghi/Noas.md')])
    const it = folderMenu(tree, 'Luogo', (p, n) => picked.push([p, n]))
    const kids = it.children!
    expect(kids.map((k) => k.label)).toEqual(['📂 Qui, in «Luoghi»', '', '📁 Nord', '📁 Sud', '📄 Luoghi/Noas.md'])
    kids[0].action!()
    kids[3].action!()
    kids[4].action!()
    const nord = kids[2].children!
    expect(nord.map((k) => k.label)).toEqual(['📂 Qui, in «Nord»', '', '📁 Monti'])
    nord[2].action!()
    expect(picked).toEqual([
      ['Luoghi', false],
      ['Luoghi/Sud', false],
      ['Luoghi/Noas.md', true],
      ['Luoghi/Nord/Monti', false]
    ])
  })

  it('la scheda aperta nell\'editor resta visibile ma non si può scegliere', () => {
    const it = folderMenu(folder('Luoghi', [note('Luoghi/Noas.md'), note('Luoghi/Fertin.md')]), 'Luogo', () => {}, 'Luoghi/Noas.md')
    expect(it.children![2]).toMatchObject({ disabled: true })
    expect(it.children![3].disabled).toBeUndefined()
  })
})

describe('findFolder', () => {
  it('trova cartelle annidate ignorando le maiuscole', () => {
    const tree = [folder('Luoghi', [folder('Luoghi/Nord')]), folder('Personaggi')]
    expect(findFolder(tree, 'luoghi/nord')?.path).toBe('Luoghi/Nord')
    expect(findFolder(tree, 'Personaggi')?.path).toBe('Personaggi')
    expect(findFolder(tree, 'Razze')).toBeUndefined()
  })
})
