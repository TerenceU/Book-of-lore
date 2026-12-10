// Aspetto delle segnalazioni nell'editor (errori, correzioni, consigli di stile): per ognuna si sceglie
// se colorare lo sfondo o sottolineare, e il colore. Da qui esce il CSS che l'editor usa.

export type MarkId =
  | 'errore'
  | 'correzione'
  | 'dubbio'
  | 'difficile'
  | 'moltoDifficile'
  | 'avverbio'
  | 'rafforzativo'
  | 'semplice'
  | 'passivo'
  | 'ripetizione'
  | 'ticParole'
  | 'ticEspressioni'
  | 'ticGesti'
  | 'ticFiltro'
  | 'ticInizi'
  | 'ticPunteggiatura'
  | 'ticLista'

export type MarkMode = 'sfondo' | 'sottolineato' | 'ondulato' | 'puntini'

export interface MarkLook {
  modo: MarkMode
  colore: string
}

export interface MarkDef {
  id: MarkId
  label: string
  /** Gruppo nelle Opzioni. */
  group: 'Ortografia' | 'Consigli di stile' | 'Tic di scrittura'
  /** Classe nel testo. */
  cls: string
  /** Classi del quadratino nel menu ☰ (oltre a cls). */
  swatch?: string
  /** Esempio da mostrare nelle Opzioni. */
  example: string
}

export const MARKS: MarkDef[] = [
  { id: 'errore', label: 'Errori di ortografia', group: 'Ortografia', cls: 'sp-err', swatch: 'sw-err', example: 'sarrebbe' },
  { id: 'correzione', label: 'Correzioni (accenti, forma della frase)', group: 'Ortografia', cls: 'sp-gram', swatch: 'sw-gram', example: 'un pò' },
  { id: 'dubbio', label: 'Casi dubbi', group: 'Ortografia', cls: 'sp-maybe', swatch: 'sw-maybe', example: 'chi sa' },
  { id: 'difficile', label: 'Frasi difficili', group: 'Consigli di stile', cls: 'st-difficile', example: 'Una frase lunga e contorta…' },
  { id: 'moltoDifficile', label: 'Frasi molto difficili', group: 'Consigli di stile', cls: 'st-moltoDifficile', example: 'Una frase lunghissima…' },
  { id: 'avverbio', label: 'Avverbi', group: 'Consigli di stile', cls: 'st-avverbio', example: 'lentamente' },
  { id: 'rafforzativo', label: 'Rafforzativi', group: 'Consigli di stile', cls: 'st-rafforzativo', example: 'molto' },
  { id: 'semplice', label: 'Parole più semplici', group: 'Consigli di stile', cls: 'st-semplice', example: 'effettuare' },
  { id: 'passivo', label: 'Forma passiva', group: 'Consigli di stile', cls: 'st-passivo', example: 'venne ucciso' },
  { id: 'ripetizione', label: 'Ripetizioni', group: 'Consigli di stile', cls: 'st-ripetizione', example: 'corona' },
  { id: 'ticParole', label: 'Parole', group: 'Tic di scrittura', cls: 'tc-parole', example: 'improvvisamente' },
  { id: 'ticEspressioni', label: 'Espressioni tue', group: 'Tic di scrittura', cls: 'tc-espressioni', example: 'si avvicinò' },
  { id: 'ticGesti', label: 'Gesti', group: 'Tic di scrittura', cls: 'tc-gesti', example: 'annuì' },
  { id: 'ticFiltro', label: 'Verbi filtro', group: 'Tic di scrittura', cls: 'tc-filtro', example: 'si accorse' },
  { id: 'ticInizi', label: 'Inizi di frase', group: 'Tic di scrittura', cls: 'tc-inizi', example: 'Poi' },
  { id: 'ticPunteggiatura', label: 'Punteggiatura', group: 'Tic di scrittura', cls: 'tc-punteggiatura', example: '…' },
  { id: 'ticLista', label: 'Tic della tua lista', group: 'Tic di scrittura', cls: 'tc-lista', example: 'sospirò' }
]

export const MARK_MODES: { id: MarkMode; label: string }[] = [
  { id: 'sfondo', label: 'Colorato' },
  { id: 'sottolineato', label: 'Sottolineato' },
  { id: 'ondulato', label: 'Ondulato' },
  { id: 'puntini', label: 'Puntini' }
]

export const DEFAULT_LOOKS: Record<MarkId, MarkLook> = {
  errore: { modo: 'ondulato', colore: '#c0392b' },
  correzione: { modo: 'ondulato', colore: '#2a6fd6' },
  dubbio: { modo: 'puntini', colore: '#2a6fd6' },
  difficile: { modo: 'sfondo', colore: '#deb234' },
  moltoDifficile: { modo: 'sfondo', colore: '#c44e3a' },
  avverbio: { modo: 'sfondo', colore: '#4074c4' },
  rafforzativo: { modo: 'sfondo', colore: '#4074c4' },
  semplice: { modo: 'sfondo', colore: '#8854a8' },
  passivo: { modo: 'sfondo', colore: '#568a40' },
  ripetizione: { modo: 'sottolineato', colore: '#d6781e' },
  ticParole: { modo: 'puntini', colore: '#b8326e' },
  ticEspressioni: { modo: 'puntini', colore: '#b8326e' },
  ticGesti: { modo: 'puntini', colore: '#7a4fb0' },
  ticFiltro: { modo: 'puntini', colore: '#2f7f8a' },
  ticInizi: { modo: 'puntini', colore: '#a0661c' },
  ticPunteggiatura: { modo: 'sfondo', colore: '#b8326e' },
  ticLista: { modo: 'sottolineato', colore: '#b8326e' }
}

const isColor = (c: unknown): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)
const isMode = (m: unknown): m is MarkMode => MARK_MODES.some((x) => x.id === m)

/** Aspetti salvati, completati con quelli di partenza e ripuliti dai valori sbagliati. */
export function cleanLooks(raw: unknown): Record<MarkId, MarkLook> {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, Partial<MarkLook>>) : {}
  const out = {} as Record<MarkId, MarkLook>
  for (const m of MARKS) {
    const v = r[m.id] ?? {}
    out[m.id] = { modo: isMode(v.modo) ? v.modo : DEFAULT_LOOKS[m.id].modo, colore: isColor(v.colore) ? v.colore : DEFAULT_LOOKS[m.id].colore }
  }
  return out
}

/** Il CSS dell'aspetto scelto: nel testo e nei quadratini del menu ☰. */
export function marksCss(looks: Record<MarkId, MarkLook>): string {
  const rules: string[] = []
  for (const m of MARKS) {
    const { modo, colore } = looks[m.id]
    const text =
      modo === 'sfondo'
        ? `background: color-mix(in srgb, ${colore} 26%, transparent); text-decoration: none;`
        : `background: none; text-decoration: underline ${modo === 'ondulato' ? 'wavy' : modo === 'puntini' ? 'dotted' : 'solid'} ${colore};` +
          ` text-decoration-thickness: ${modo === 'ondulato' ? 1 : 2}px; text-underline-offset: 3px; text-decoration-skip-ink: none;`
    const swatch =
      modo === 'sfondo'
        ? `background: color-mix(in srgb, ${colore} 40%, transparent); border: 1px solid var(--line);`
        : `background: none; border: none; border-bottom: 2px ${modo === 'puntini' ? 'dotted' : 'solid'} ${colore};`
    // .mark-sample: l'esempio nelle Opzioni
    rules.push(`body .ProseMirror .${m.cls}, body .mark-sample.${m.cls} { ${text} }`)
    rules.push(`body .cm-swatch.${m.cls}${m.swatch ? `, body .cm-swatch.${m.swatch}` : ''} { ${swatch} }`)
  }
  return rules.join('\n')
}
