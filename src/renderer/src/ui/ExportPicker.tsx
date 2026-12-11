// Nella finestra Esporta: l'albero del manoscritto con le caselle, per scegliere che cosa esportare.
// Una scena con più versioni (bozza, revisioni, finita) se ne esporta una sola: si sceglie dal menu accanto.

import { LEVEL_LABEL, type MsNode } from '@shared/manuscript'
import { type ExportPick, pickedVersion } from '../exportTree'

const fmt = (n: number): string => n.toLocaleString('it-IT')

export function ExportPicker({ root, pick, onChange }: { root: MsNode; pick: ExportPick; onChange: (p: ExportPick) => void }): React.JSX.Element {
  const toggle = (path: string, on: boolean): void => {
    const skip = new Set(pick.skip)
    if (on) skip.delete(path)
    else skip.add(path)
    onChange({ ...pick, skip })
  }
  const choose = (scene: string, version: string): void => {
    const map = new Map(pick.version)
    if (version === scene) map.delete(scene)
    else map.set(scene, version)
    onChange({ ...pick, version: map })
  }

  const row = (n: MsNode, off: boolean): React.JSX.Element => {
    const mine = pick.skip.has(n.path)
    const label = n.kind === 'scene' ? n.name : `${LEVEL_LABEL[n.level ?? 'capitolo']} · ${n.name}`
    return (
      <li key={n.path} className={n.kind === 'scene' ? 'xp-scene' : 'xp-group'}>
        <label className={off ? 'xp-off' : undefined}>
          <input type="checkbox" checked={!mine} disabled={off} onChange={(e) => toggle(n.path, e.target.checked)} />
          <span>{label}</span>
        </label>
        {n.kind === 'scene' && n.versions && (
          <select
            aria-label={`Versione di «${n.name}» da esportare`}
            value={pickedVersion(n, pick)}
            disabled={off || mine}
            onChange={(e) => choose(n.path, e.target.value)}
          >
            {n.versions.map((v) => (
              <option key={v.path} value={v.path}>
                {v.label}
                {v.path === n.path ? ' (ultima)' : ''} · {fmt(v.words)} parole
              </option>
            ))}
          </select>
        )}
        {n.kind === 'group' && n.children.length > 0 && <ul>{n.children.map((c) => row(c, off || mine))}</ul>}
      </li>
    )
  }

  if (root.kind === 'scene')
    return (
      <label className="xp-one">
        Versione:{' '}
        <select value={pickedVersion(root, pick)} onChange={(e) => choose(root.path, e.target.value)}>
          {(root.versions ?? []).map((v) => (
            <option key={v.path} value={v.path}>
              {v.label}
              {v.path === root.path ? ' (ultima)' : ''} · {fmt(v.words)} parole
            </option>
          ))}
        </select>
      </label>
    )
  return <ul className="xp-tree">{root.children.map((c) => row(c, false))}</ul>
}
