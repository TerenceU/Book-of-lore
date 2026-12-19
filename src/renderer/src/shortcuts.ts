// Le scorciatoie da tastiera, tutte in un posto: servono all'editor (per eseguirle),
// ai pulsanti (per il suggerimento e per «premerli») e all'aiuto che compare tenendo premuto Ctrl.
// Le combinazioni devono valere con ogni tastiera (italiana, Colemak, AZERTY, russa…):
// - lettere: conta la lettera che il tasto scrive (event.key), così Ctrl+I è la «I» della tastiera
//   scelta; se la tastiera non scrive lettere latine (russo, greco) conta la posizione (event.code);
// - numeri: conta la posizione, perché con Maiusc ogni tastiera scrive un simbolo diverso
//   (Maiusc+8 in italiano è «(») e in AZERTY i numeri si scrivono proprio con Maiusc;
// - simboli: il carattere scritto, o la posizione se il tasto non scrive una lettera.
// Niente Ctrl+Maiusc+numero: Windows li usa per cambiare tastiera e all'app non arrivano.

/** Una combinazione: Ctrl è sempre sottinteso. */
export interface Combo {
  alt?: boolean
  shift?: boolean
  /** La posizione del tasto (KeyboardEvent.code): 'KeyI' (lettera), 'Digit1' (numero), 'Comma'… */
  code: string
  /** Come si scrive il tasto, es. 'I', '1', 'Spazio'. */
  key: string
  /** Per i tasti che non sono lettere né numeri: i valori di event.key che vanno bene. */
  chars?: string[]
}

export interface Shortcut {
  id: string
  combo: Combo
  /** Cosa fa, detto in breve. */
  label: string
  /** Scrittura (dentro l'editor), finestra (in App.tsx) o pulsante (lo «preme» pressShortcutButton). */
  group: 'testo' | 'finestra' | 'pulsante'
}

type Mods = { alt?: boolean; shift?: boolean }
const c = (code: string, key: string, mods: Mods = {}, chars?: string[]): Combo => ({ code, key, ...mods, ...(chars ? { chars } : {}) })
/** Una lettera. */
const k = (letter: string, mods: Mods = {}): Combo => c('Key' + letter, letter, mods)

/** Scorciatoie dell'editor di testo. */
export const EDITOR_SHORTCUTS = {
  bold: { id: 'bold', combo: k('B'), label: 'Grassetto', group: 'testo' },
  italic: { id: 'italic', combo: k('I'), label: 'Corsivo', group: 'testo' },
  underline: { id: 'underline', combo: k('U'), label: 'Sottolineato', group: 'testo' },
  strike: { id: 'strike', combo: k('S', { shift: true }), label: 'Barrato', group: 'testo' },
  paragraph: { id: 'paragraph', combo: c('Digit0', '0'), label: 'Testo normale', group: 'testo' },
  h1: { id: 'h1', combo: c('Digit1', '1'), label: 'Titolo', group: 'testo' },
  h2: { id: 'h2', combo: c('Digit2', '2'), label: 'Sezione', group: 'testo' },
  h3: { id: 'h3', combo: c('Digit3', '3'), label: 'Sottosezione', group: 'testo' },
  bulletList: { id: 'bulletList', combo: c('Digit8', '8', { shift: true }), label: 'Elenco puntato', group: 'testo' },
  orderedList: { id: 'orderedList', combo: c('Digit7', '7', { shift: true }), label: 'Elenco numerato', group: 'testo' },
  blockquote: { id: 'blockquote', combo: k('B', { shift: true }), label: 'Citazione', group: 'testo' },
  rule: { id: 'rule', combo: k('H', { shift: true }), label: 'Linea divisoria', group: 'testo' },
  // con Alt e un numero: i numeri contano per posizione, quindi vanno con ogni tastiera
  alignLeft: { id: 'alignLeft', combo: c('Digit1', '1', { alt: true }), label: 'Allinea a sinistra', group: 'testo' },
  alignCenter: { id: 'alignCenter', combo: c('Digit2', '2', { alt: true }), label: 'Centra', group: 'testo' },
  alignRight: { id: 'alignRight', combo: c('Digit3', '3', { alt: true }), label: 'Allinea a destra', group: 'testo' },
  alignJustify: { id: 'alignJustify', combo: c('Digit4', '4', { alt: true }), label: 'Giustifica', group: 'testo' },
  undo: { id: 'undo', combo: k('Z'), label: 'Annulla', group: 'testo' },
  redo: { id: 'redo', combo: k('Y'), label: 'Ripeti', group: 'testo' },
  find: { id: 'find', combo: k('F'), label: 'Trova e sostituisci', group: 'testo' }
} satisfies Record<string, Shortcut>

export type EditorShortcutId = keyof typeof EDITOR_SHORTCUTS

/** Scorciatoie della finestra (gestite in App.tsx). */
export const APP_SHORTCUTS = {
  search: { id: 'search', combo: c('Space', 'Spazio', {}, [' ']), label: 'Cerca', group: 'finestra' },
  manuscript: { id: 'manuscript', combo: k('M'), label: 'Manoscritto', group: 'finestra' },
  timeline: { id: 'timeline', combo: k('L'), label: 'Linea del tempo', group: 'finestra' },
  split: { id: 'split', combo: c('Backslash', '\\', {}, ['\\']), label: 'Vista affiancata', group: 'finestra' },
  closeTab: { id: 'closeTab', combo: k('W'), label: 'Chiudi la scheda', group: 'finestra' },
  nextTab: { id: 'nextTab', combo: c('Tab', 'Tab', {}, ['Tab']), label: 'Scheda seguente', group: 'finestra' },
  tree: { id: 'tree', combo: k('T'), label: "Dall'elenco al testo e ritorno", group: 'finestra' },
  menu: { id: 'menu', combo: c('Period', '.', {}, ['.']), label: 'Menu del tasto destro', group: 'finestra' }
} satisfies Record<string, Shortcut>

/**
 * Pulsanti a schermo: la scorciatoia «preme» il pulsante visibile segnato con buttonAttrs.
 * Niente Ctrl+Maiusc+L/M/W/T/F (le prende App.tsx anche con Maiusc), né Ctrl+Maiusc+C/I/V (sistema).
 */
export const BUTTON_SHORTCUTS = {
  newBook: { id: 'newBook', combo: k('N'), label: 'Nuovo libro', group: 'pulsante' },
  importText: { id: 'importText', combo: k('O'), label: 'Importa un manoscritto', group: 'pulsante' },
  toggleList: { id: 'toggleList', combo: k('E'), label: "Mostra o nascondi l'elenco", group: 'pulsante' },
  closeWorld: { id: 'closeWorld', combo: k('Q', { shift: true }), label: 'Chiudi il mondo', group: 'pulsante' },
  options: { id: 'options', combo: c('Comma', ',', {}, [',']), label: 'Opzioni', group: 'pulsante' },
  rename: { id: 'rename', combo: k('R'), label: 'Rinomina', group: 'pulsante' },
  prevScene: { id: 'prevScene', combo: c('PageUp', 'PagSu', {}, ['PageUp']), label: 'Scena precedente', group: 'pulsante' },
  nextScene: { id: 'nextScene', combo: c('PageDown', 'PagGiù', {}, ['PageDown']), label: 'Scena seguente', group: 'pulsante' },
  status: { id: 'status', combo: k('E', { shift: true }), label: 'Stato della scena', group: 'pulsante' },
  timer: { id: 'timer', combo: k('P'), label: 'Avvia o ferma il timer', group: 'pulsante' },
  timerTime: { id: 'timerTime', combo: k('D', { shift: true }), label: 'Durata del timer', group: 'pulsante' },
  timerReset: { id: 'timerReset', combo: k('P', { shift: true }), label: 'Azzera il timer', group: 'pulsante' },
  goal: { id: 'goal', combo: k('O', { shift: true }), label: 'Obiettivo di parole', group: 'pulsante' },
  diary: { id: 'diary', combo: k('D'), label: 'Diario di scrittura', group: 'pulsante' },
  zoomOut: { id: 'zoomOut', combo: c('Minus', '−', {}, ['-']), label: 'Testo più piccolo', group: 'pulsante' },
  zoomIn: { id: 'zoomIn', combo: c('Equal', '+', {}, ['+', '=']), label: 'Testo più grande', group: 'pulsante' },
  font: { id: 'font', combo: k('J'), label: 'Cambia carattere', group: 'pulsante' },
  versions: { id: 'versions', combo: k('H'), label: 'Versioni della scena', group: 'pulsante' },
  fullscreen: { id: 'fullscreen', combo: k('G'), label: 'Schermo intero', group: 'pulsante' },
  checks: { id: 'checks', combo: k('K'), label: 'Controlli del testo', group: 'pulsante' },
  langAuto: { id: 'langAuto', combo: k('A', { shift: true }), label: 'Lingua automatica', group: 'pulsante' },
  langManual: { id: 'langManual', combo: k('N', { shift: true }), label: 'Lingua manuale', group: 'pulsante' },
  langTranslate: { id: 'langTranslate', combo: c('Digit4', '4'), label: 'Lingua: Traduci', group: 'pulsante' },
  langForge: { id: 'langForge', combo: c('Digit5', '5'), label: 'Lingua: Forgia', group: 'pulsante' },
  langDict: { id: 'langDict', combo: c('Digit6', '6'), label: 'Lingua: Dizionario', group: 'pulsante' },
  langRules: { id: 'langRules', combo: c('Digit9', '9'), label: 'Lingua: Come funziona', group: 'pulsante' },
  langInvert: { id: 'langInvert', combo: k('U', { shift: true }), label: 'Inverti la traduzione', group: 'pulsante' },
  langCopy: { id: 'langCopy', combo: k('Y', { shift: true }), label: 'Copia la traduzione', group: 'pulsante' },
  langGenerate: { id: 'langGenerate', combo: k('G', { shift: true }), label: 'Genera parole', group: 'pulsante' },
  langAdd: { id: 'langAdd', combo: k('J', { shift: true }), label: 'Aggiungi', group: 'pulsante' },
  langImport: { id: 'langImport', combo: k('K', { shift: true }), label: 'Importa un dizionario', group: 'pulsante' },
  langExport: { id: 'langExport', combo: k('X', { shift: true }), label: 'Esporta', group: 'pulsante' },
  langCard: { id: 'langCard', combo: k('T', { shift: true }), label: 'Lingua: Scheda', group: 'pulsante' },
  langRegen: { id: 'langRegen', combo: k('L', { shift: true }), label: 'Rigenera le parole selezionate', group: 'pulsante' },
  langAlt: { id: 'langAlt', combo: k('I', { shift: true }), label: 'Altra fusione per le selezionate', group: 'pulsante' },
  langDelete: { id: 'langDelete', combo: k('M', { shift: true }), label: 'Elimina le parole selezionate', group: 'pulsante' },
  langMenu: { id: 'langMenu', combo: k('R', { shift: true }), label: 'Lingue: traduci o segna il testo', group: 'pulsante' },
  langReroll: { id: 'langReroll', combo: k('A', { alt: true }), label: 'Lingua: altra proposta', group: 'pulsante' },
  langCreate: { id: 'langCreate', combo: k('C', { alt: true }), label: 'Lingua: usa la proposta', group: 'pulsante' },
  langPropose: { id: 'langPropose', combo: k('P', { alt: true }), label: 'Lingua: nuova proposta di impostazioni', group: 'pulsante' }
} satisfies Record<string, Shortcut>

/** Ctrl+Maiusc+F: l'altro modo di aprire la ricerca. */
export const SEARCH_ALT: Shortcut = { id: 'searchAlt', combo: k('F', { shift: true }), label: 'Cerca', group: 'finestra' }

/** True se il tasto premuto è questa combinazione (Ctrl, o Cmd sul Mac, più i modificatori giusti). */
export function matches(e: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>, combo: Combo): boolean {
  if (!(e.ctrlKey || e.metaKey) || e.altKey !== !!combo.alt || e.shiftKey !== !!combo.shift) return false
  if (combo.code.startsWith('Digit')) return e.code === combo.code
  // tastiera che non scrive in caratteri latini (russa, greca…): conta la posizione del tasto
  // (le lettere accentate italiane e i simboli no: Ctrl+ò non deve diventare Ctrl+qualcos'altro)
  const foreign = e.key.length === 1 && /\p{L}/u.test(e.key) && !/\p{Script=Latin}/u.test(e.key)
  if (foreign) return e.code === combo.code
  if (combo.code.startsWith('Key')) return e.key.toLowerCase() === combo.key.toLowerCase()
  return (combo.chars ?? [combo.key]).includes(e.key)
}

/** Per i suggerimenti dei pulsanti: «Ctrl+Maiusc+8». */
export function comboText(combo: Combo): string {
  return ['Ctrl', combo.alt && 'Alt', combo.shift && 'Maiusc', combo.key].filter(Boolean).join('+')
}

/** Per l'etichetta che compare tenendo Ctrl (Ctrl è già premuto): «I», «Alt+K», «⇧8». */
export function hintText(combo: Combo): string {
  return (combo.alt ? 'Alt+' : '') + (combo.shift ? '⇧' : '') + combo.key
}

/** «Corsivo (Ctrl+I)»; con `text` si usa quello al posto del nome. */
export function titleWith(s: Shortcut, text = s.label): string {
  return `${text} (${comboText(s.combo)})`
}

/** Gli attributi da mettere su un pulsante perché l'aiuto di Ctrl ne mostri il tasto. */
export function keyAttrs(s: Shortcut): { 'data-shortcut': string; 'data-shortcut-alt'?: string; 'data-shortcut-shift'?: string } {
  return {
    'data-shortcut': hintText(s.combo),
    ...(s.combo.alt ? { 'data-shortcut-alt': '' } : {}),
    ...(s.combo.shift ? { 'data-shortcut-shift': '' } : {})
  }
}

/** Come keyAttrs, e in più la scorciatoia preme questo pulsante (vedi pressShortcutButton). */
export function buttonAttrs(s: Shortcut): ReturnType<typeof keyAttrs> & { 'data-shortcut-id': string } {
  return { ...keyAttrs(s), 'data-shortcut-id': s.id }
}

const PRESSABLE: Shortcut[] = Object.values(BUTTON_SHORTCUTS)

/** Un elemento si vede (ha una casella dentro la finestra). */
function onScreen(el: HTMLElement): boolean {
  const r = el.getBoundingClientRect()
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
}

/**
 * Se il tasto è la scorciatoia di un pulsante visibile, lo preme (o, se è un campo, ci porta il cursore).
 * Con una finestra aperta valgono solo i suoi pulsanti; con la vista affiancata, prima il riquadro attivo.
 */
export function pressShortcutButton(e: KeyboardEvent): boolean {
  const s = PRESSABLE.find((x) => matches(e, x.combo))
  if (!s) return false
  const modal = [...document.querySelectorAll<HTMLElement>('.modal-back')].pop()
  const all = [...(modal ?? document).querySelectorAll<HTMLElement>(`[data-shortcut-id="${s.id}"]`)].filter(
    (el) => onScreen(el) && !(el as HTMLButtonElement).disabled
  )
  const el = all.find((x) => x.closest('.pane.focused')) ?? all[0]
  if (!el) return false
  e.preventDefault()
  e.stopPropagation()
  if (el.matches('input, select, textarea')) {
    el.focus()
    return true
  }
  // alcuni pulsanti agiscono già alla pressione del mouse (come il menu ☰ dell'editor)
  const at = { bubbles: true, cancelable: true, view: window, button: 0 }
  el.dispatchEvent(new MouseEvent('mousedown', at))
  el.dispatchEvent(new MouseEvent('mouseup', at))
  el.click()
  return true
}
