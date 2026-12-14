import { baseName, dirName, normalizeKey } from '@shared/links'
import { TypeDef, TYPE_BY_FOLDER } from '@shared/schema'
import { Note, isFolderNote, vault } from './store'
import type { MenuItem } from './ui/dialogs'

export interface TreeNode {
  /** Chiave unica: percorso della cartella o del file. */
  key: string
  kind: 'folder' | 'note'
  name: string
  /** Cartella: percorso; nota: percorso del file. */
  path: string
  /** Scheda associata (anche per le cartelle con nota cartella). */
  note?: Note
  type?: TypeDef
  children: TreeNode[]
  order?: number
}

const collator = new Intl.Collator('it', { numeric: true, sensitivity: 'base' })

function sortNodes(list: TreeNode[]): TreeNode[] {
  return list.sort((a, b) => {
    const oa = a.order ?? Infinity
    const ob = b.order ?? Infinity
    if (oa !== ob) return oa - ob
    return collator.compare(a.name, b.name)
  })
}

function orderOf(n?: Note): number | undefined {
  const o = n?.fm.ordine
  return typeof o === 'number' ? o : typeof o === 'string' && o.trim() && !isNaN(+o) ? +o : undefined
}

/** Albero del mondo: le cartelle dei tipi in alto, in ordine di schema; poi le altre. */
export function buildTree(): TreeNode[] {
  const folders = new Map<string, TreeNode>()
  const getFolder = (path: string): TreeNode => {
    let f = folders.get(path)
    if (f) return f
    f = { key: path, kind: 'folder', name: baseName(path), path, children: [] }
    folders.set(path, f)
    const parent = dirName(path)
    if (parent) getFolder(parent).children.push(f)
    return f
  }
  for (const f of vault.folders) getFolder(f)
  // i tipi senza ancora una cartella compaiono comunque, per poterci creare schede
  const existing = new Set([...vault.folders].map((f) => f.toLowerCase()))
  for (const t of new Set(TYPE_BY_FOLDER.values()))
    if (![t.folder, ...(t.legacyFolders ?? [])].some((f) => existing.has(f.toLowerCase()))) getFolder(t.folder)
  const rootNotes: TreeNode[] = []
  for (const n of vault.notes.values()) {
    const dir = dirName(n.path)
    if (isFolderNote(n.path)) {
      const f = getFolder(dir)
      f.note = n
      f.name = n.title
      f.order = orderOf(n)
      continue
    }
    const node: TreeNode = {
      key: n.path,
      kind: 'note',
      name: n.title,
      path: n.path,
      note: n,
      type: n.type,
      children: [],
      order: orderOf(n)
    }
    if (dir) getFolder(dir).children.push(node)
    else rootNotes.push(node)
  }
  const sortDeep = (list: TreeNode[]): TreeNode[] => {
    for (const n of list) if (n.children.length) sortDeep(n.children)
    return sortNodes(list)
  }
  const top = [...folders.values()].filter((f) => !dirName(f.path))
  for (const f of folders.values()) f.type = f.note?.type ?? TYPE_BY_FOLDER.get(f.path.split('/')[0].toLowerCase())
  for (const f of top) sortDeep(f.children)
  const typed = top.filter((f) => TYPE_BY_FOLDER.has(f.path.toLowerCase()))
  const other = sortNodes(top.filter((f) => !TYPE_BY_FOLDER.has(f.path.toLowerCase())))
  const typeOrder = [...TYPE_BY_FOLDER.keys()]
  typed.sort((a, b) => typeOrder.indexOf(a.path.toLowerCase()) - typeOrder.indexOf(b.path.toLowerCase()))
  return [...typed, ...other, ...sortNodes(rootNotes)]
}

/**
 * Voce di menu per scegliere dove creare dentro `node`: senza figli è una voce semplice, altrimenti un sottomenu
 * con «Qui» in cima e poi tutti i figli, cartelle e schede. Una scheda semplice scelta come contenitore arriva con
 * `isNote`: chi crea la trasforma in nota cartella (vault.makeFolderNote), così diventa la madre della nuova scheda.
 * `busy`: la scheda aperta nell'editor, che non si può spostare mentre la si scrive (resta visibile ma spenta).
 */
export function folderMenu(node: TreeNode, label: string, onPick: (path: string, isNote: boolean) => void, busy?: string): MenuItem {
  if (node.kind === 'note')
    return node.path === busy ? { label: `${label} (è questa scheda)`, disabled: true } : { label, action: () => onPick(node.path, true) }
  if (!node.children.length) return { label, action: () => onPick(node.path, false) }
  return {
    label,
    children: [
      { label: `📂 Qui, in «${node.name}»`, action: () => onPick(node.path, false) },
      { label: '', separator: true },
      ...node.children.map((c) => folderMenu(c, `${c.kind === 'folder' ? '📁' : '📄'} ${c.name}`, onPick, busy))
    ]
  }
}

/** Il nodo dell'albero con questo percorso di cartella (maiuscole ignorate). */
export function findFolder(nodes: TreeNode[], path: string): TreeNode | undefined {
  const p = path.toLowerCase()
  for (const n of nodes) {
    if (n.kind !== 'folder') continue
    if (n.path.toLowerCase() === p) return n
    if (p.startsWith(n.path.toLowerCase() + '/')) return findFolder(n.children, path)
  }
  return undefined
}

/** Filtra l'albero tenendo i rami che contengono corrispondenze (nome o altri nomi). */
export function filterTree(nodes: TreeNode[], query: string): TreeNode[] {
  const q = normalizeKey(query)
  if (!q) return nodes
  const words = q.split(/\s+/)
  const match = (n: TreeNode): boolean => {
    const aliases = Array.isArray(n.note?.fm.aliases) ? (n.note!.fm.aliases as unknown[]).join(' ') : ''
    const hay = normalizeKey(`${n.name} ${aliases}`)
    return words.every((w) => hay.includes(w))
  }
  const walk = (list: TreeNode[]): TreeNode[] =>
    list.flatMap((n) => {
      if (match(n)) return [n]
      const kids = walk(n.children)
      return kids.length ? [{ ...n, children: kids }] : []
    })
  return walk(nodes)
}
