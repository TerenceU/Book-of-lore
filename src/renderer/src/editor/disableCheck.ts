// «Disattiva questo tipo» dalla scheda al passaggio del mouse: quale preferenza spegnere per una segnalazione.
// I nomi sono quelli del menu ☰, da dove si riaccende.

import type { EditorPrefs } from '@shared/autocorrect'
import { TIC_CATEGORIES } from '@shared/tics'
import type { StyleKind } from '@shared/style'
import type { ProofSpec } from './proofing'

export interface DisableCheck {
  /** Il nome del controllo come si legge nel menu ☰. */
  name: string
  /** Le preferenze da cambiare per spegnerlo. */
  patch: (p: EditorPrefs) => Partial<EditorPrefs>
}

const STYLE_PREF: Record<StyleKind, [keyof EditorPrefs, string]> = {
  difficile: ['stileFrasi', 'Frasi difficili'],
  moltoDifficile: ['stileFrasi', 'Frasi difficili'],
  avverbio: ['stileAvverbi', 'Avverbi e rafforzativi'],
  rafforzativo: ['stileAvverbi', 'Avverbi e rafforzativi'],
  troppiAvverbi: ['stileAvverbi', 'Avverbi e rafforzativi'],
  semplice: ['stileSemplici', 'Parole più semplici'],
  passivo: ['stilePassivo', 'Forma passiva'],
  ripetizione: ['stileRipetizioni', 'Ripetizioni nel paragrafo']
}

const off = (key: keyof EditorPrefs, name: string): DisableCheck => ({ name, patch: () => ({ [key]: false }) as Partial<EditorPrefs> })

/** Il controllo che ha prodotto la segnalazione, da spegnere; null se non ce n'è uno solo. */
export function disableCheckFor(spec: ProofSpec): DisableCheck | null {
  switch (spec.kind) {
    case 'spell':
      return off('ortografia', 'Errori e correzioni')
    case 'gram':
      if (spec.soft) return off('dubbi', 'Casi dubbi')
      if (spec.group === 'accenti') return off('accenti', 'Accenti')
      if (spec.group === 'frasi') return off('frasi', 'Forma della frase')
      return off('ortografia', 'Errori e correzioni')
    case 'style': {
      const [key, name] = STYLE_PREF[spec.style]
      return off(key, name)
    }
    case 'tic': {
      if (spec.tic === 'lista') return off('tic', 'Evidenzia i tic')
      const cat = TIC_CATEGORIES.find((c) => c.id === spec.tic)
      if (!cat) return null
      return {
        name: `Tic: ${cat.label.toLowerCase()}`,
        patch: (p) => ({ tics: { ...p.tics, categorie: { ...p.tics.categorie, [cat.id]: false } } })
      }
    }
    default:
      return null
  }
}
