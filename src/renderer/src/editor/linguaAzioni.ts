// Le lingue inventate nell'editor: tradurre il testo selezionato, segnarlo come scritto in una lingua,
// ritradurlo o rimettere l'italiano. Servono al pulsante 🗣 della barra e al menu del tasto destro.
import { getMarkRange, type Editor } from '@tiptap/core'
import type { MenuItem } from '../ui/dialogs'
import { lingueDelMondo, traduciNellaLingua, type LinguaDelMondo } from '../lingue/strumenti'
import type { LinguaAttrs } from './linguaMark'

interface Pezzo {
  from: number
  to: number
  testo: string
}

/** Il testo selezionato diviso per paragrafo, senza gli spazi ai bordi. */
function pezziSelezionati(editor: Editor): Pezzo[] {
  const { from, to } = editor.state.selection
  const doc = editor.state.doc
  const out: Pezzo[] = []
  doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isTextblock) return true
    let a = Math.max(from, pos + 1)
    let b = Math.min(to, pos + 1 + node.content.size)
    const t = doc.textBetween(a, b, ' ', ' ')
    const lead = t.length - t.trimStart().length
    const trail = t.length - t.trimEnd().length
    a += lead
    b -= trail
    if (b > a) out.push({ from: a, to: b, testo: t.trim() })
    return false
  })
  return out
}

/** Il pezzo di testo in lingua sotto il cursore, se c'è. */
function segnoQui(editor: Editor): (Pezzo & LinguaAttrs) | null {
  const type = editor.schema.marks.lingua
  if (!type) return null
  const { $from } = editor.state.selection
  const mark = $from.marks().find((m) => m.type === type) ?? $from.nodeAfter?.marks.find((m) => m.type === type)
  if (!mark) return null
  const r = getMarkRange($from, type, mark.attrs) ?? getMarkRange(editor.state.doc.resolve($from.pos + 1), type, mark.attrs)
  if (!r) return null
  const a = mark.attrs as LinguaAttrs
  return { ...r, testo: editor.state.doc.textBetween(r.from, r.to, ' '), lingua: a.lingua, it: a.it }
}

const conSegno = (testo: string, attrs: LinguaAttrs) => ({ type: 'text', text: testo, marks: [{ type: 'lingua', attrs }] })

/** Traduce i pezzi (dall'ultimo al primo, così le posizioni restano giuste) e li mette al loro posto. */
async function traduciPezzi(editor: Editor, l: LinguaDelMondo, pezzi: Pezzo[], toast: (m: string) => void): Promise<void> {
  const doc = editor.state.doc
  const fatti: { p: Pezzo; testo: string }[] = []
  const generate: string[] = []
  const mancanti = new Set<string>()
  try {
    for (const p of pezzi) {
      const r = await traduciNellaLingua(l.id, p.testo, toast)
      if (!r) return toast(`«${l.nome}» non ha ancora un dizionario: aprila in Mondo › Lingue`)
      fatti.push({ p, testo: r.testo })
      generate.push(...r.generate)
      r.mancanti.forEach((m) => mancanti.add(m))
    }
  } catch (e) {
    return toast(`Traduzione non riuscita: ${(e as Error).message}`)
  }
  if (editor.isDestroyed) return
  if (editor.state.doc !== doc) return toast('Il testo è cambiato durante la traduzione: riprova')
  let chain = editor.chain().focus()
  for (const { p, testo } of [...fatti].reverse())
    chain = chain.insertContentAt({ from: p.from, to: p.to }, conSegno(testo, { lingua: l.nome, it: p.testo }))
  chain.run()
  const msg = [
    `Tradotto in ${l.nome}`,
    generate.length ? `parole nuove: ${generate.join(', ')}` : '',
    mancanti.size ? `mancano: ${[...mancanti].join(', ')} (tra parentesi quadre)` : ''
  ]
  toast(msg.filter(Boolean).join(' · '))
}

/** Le voci del menu Lingue per la selezione o il cursore. */
export function vociLingue(editor: Editor, toast: (m: string) => void): MenuItem[] {
  const items: MenuItem[] = []
  const lingue = lingueDelMondo()
  const sel = !editor.state.selection.empty
  const qui = segnoQui(editor)
  if (qui) {
    items.push({ label: `🗣 ${qui.lingua}${qui.it ? `: «${qui.it}»` : ''}`, disabled: true })
    const l = lingue.find((x) => x.nome.toLowerCase() === qui.lingua.toLowerCase())
    if (qui.it && l)
      items.push({
        label: 'Ritraduci dall’italiano',
        action: () => void traduciPezzi(editor, l, [{ from: qui.from, to: qui.to, testo: qui.it! }], toast)
      })
    if (qui.it)
      items.push({
        label: 'Rimetti l’italiano',
        action: () => editor.chain().focus().insertContentAt({ from: qui.from, to: qui.to }, qui.it!).run()
      })
    items.push({
      label: 'Togli il segno di lingua',
      action: () => editor.chain().focus().setTextSelection({ from: qui.from, to: qui.to }).unsetMark('lingua').run()
    })
  }
  if (sel) {
    if (!lingue.length) items.push({ label: 'Nessuna lingua: creane una in Mondo › Lingue', disabled: true })
    else {
      items.push({
        label: 'Traduci in',
        children: lingue.map((l) => ({ label: l.nome, action: () => void traduciPezzi(editor, l, pezziSelezionati(editor), toast) }))
      })
      items.push({
        label: 'Segna come scritto in',
        children: lingue.map((l) => ({
          label: l.nome,
          action: () => {
            const { from, to } = editor.state.selection
            editor.chain().focus().setTextSelection({ from, to }).setMark('lingua', { lingua: l.nome, it: null }).run()
          }
        }))
      })
    }
  }
  if (!items.length) items.push({ label: 'Seleziona del testo da tradurre o da segnare in una lingua', disabled: true })
  return items
}
