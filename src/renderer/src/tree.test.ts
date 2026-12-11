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
  it('senza sottocartelle è una voce semplice', () => {
    const picked: string[] = []
    const it = folderMenu(folder('Personaggi', [note('Personaggi/Doaar.md')]), 'Personaggio', (f) => picked.push(f))
    expect(it.children).toBeUndefined()
    it.action!()
    expect(picked).toEqual(['Personaggi'])
  })

  it('con sottocartelle: «Qui» in cima e sottomenu annidati', () => {
    const picked: string[] = []
    const tree = folder('Luoghi', [folder('Luoghi/Nord', [folder('Luoghi/Nord/Monti')]), folder('Luoghi/Sud'), note('Luoghi/Noas.md')])
    const it = folderMenu(tree, 'Luogo', (f) => picked.push(f))
    const kids = it.children!
    expect(kids.map((k) => k.label)).toEqual(['📂 Qui, in «Luoghi»', '', '📁 Nord', '📁 Sud'])
    kids[0].action!()
    kids[3].action!()
    const nord = kids[2].children!
    expect(nord.map((k) => k.label)).toEqual(['📂 Qui, in «Nord»', '', '📁 Monti'])
    nord[2].action!()
    expect(picked).toEqual(['Luoghi', 'Luoghi/Sud', 'Luoghi/Nord/Monti'])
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
