// Dal manoscritto in memoria all'albero da esportare (libro → atti → capitoli → scene con il testo).

import type { ExportNode } from '@shared/exportCommon'
import type { MsNode } from '@shared/manuscript'
import { vault } from './store'

export function toExport(n: MsNode): ExportNode {
  return {
    kind: n.kind,
    level: n.level,
    name: n.name,
    body: n.kind === 'scene' ? (vault.notes.get(n.path)?.body ?? '') : undefined,
    children: n.children.map(toExport)
  }
}
