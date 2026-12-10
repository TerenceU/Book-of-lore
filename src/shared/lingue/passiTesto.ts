// Le regole di trascrizione scritte come testo, una per riga, per modificarle a mano nella scheda della lingua:
//   ch → kh                      sostituzione (a sinistra un'espressione regolare, $1 per i gruppi)
//   [^a-z] →                     cancella
//   minuscole | togli accenti | se vuota: originale
//   mappa: ꜣ=a ꜥ=' ḥ=h           lettera per lettera: le lettere che non ci sono spariscono
//   vocale tra consonanti: e | gruppi: kh sh | vicino: '=a
//   # commento
import { modelloTesto, semplifica, type Passo } from './trascrivi'

const FRECCIA = /\s*(?:→|->)\s?/

function coppie(s: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const c of s.trim().split(/\s+/).filter(Boolean)) {
    const i = c.indexOf('=', 1)
    if (i < 0) out[c] = ''
    else out[c.slice(0, i)] = c.slice(i + 1)
  }
  return out
}

const testoCoppie = (t: Record<string, string>): string =>
  Object.entries(t)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ')

export function passiInTesto(passi: Passo[]): string {
  return passi
    .map((p) => {
      switch (p.tipo) {
        case 'sostituisci':
          return `${p.testo ? modelloTesto(p.da, p.dove) : p.da} → ${p.a}`.trimEnd()
        case 'minuscole':
          return 'minuscole'
        case 'togliAccenti':
          return 'togli accenti'
        case 'seVuotaOriginale':
          return 'se vuota: originale'
        case 'mappa':
          return `mappa: ${testoCoppie(p.tabella)}`
        case 'vocaleTraConsonanti':
          return (
            `vocale tra consonanti: ${p.vocale}` +
            (p.gruppi.length ? ` | gruppi: ${p.gruppi.join(' ')}` : '') +
            (p.vicino && Object.keys(p.vicino).length ? ` | vicino: ${testoCoppie(p.vicino)}` : '')
          )
      }
    })
    .join('\n')
}

export function testoInPassi(testo: string): { passi: Passo[]; errori: string[] } {
  const passi: Passo[] = []
  const errori: string[] = []
  testo.split(/\r?\n/).forEach((riga, n) => {
    const r = riga.trim()
    if (!r || r.startsWith('#')) return
    const low = r.toLowerCase()
    if (low === 'minuscole') passi.push({ tipo: 'minuscole' })
    else if (low === 'togli accenti') passi.push({ tipo: 'togliAccenti' })
    else if (low === 'se vuota: originale') passi.push({ tipo: 'seVuotaOriginale' })
    else if (low.startsWith('mappa:')) passi.push({ tipo: 'mappa', tabella: coppie(r.slice(6)) })
    else if (low.startsWith('vocale tra consonanti:')) {
      const parti = r.slice(22).split('|')
      const p: Passo = { tipo: 'vocaleTraConsonanti', vocale: parti[0].trim(), gruppi: [] }
      for (const x of parti.slice(1)) {
        const [k, ...v] = x.split(':')
        const val = v.join(':')
        if (k.trim() === 'gruppi') p.gruppi = val.trim().split(/\s+/).filter(Boolean)
        else if (k.trim() === 'vicino') p.vicino = coppie(val)
      }
      passi.push(p)
    } else {
      const m = FRECCIA.exec(riga)
      if (!m) {
        errori.push(`Riga ${n + 1}: non capisco «${r}»`)
        return
      }
      const da = riga.slice(0, m.index).trim()
      const a = riga.slice(m.index + m[0].length).replace(/\s+$/, '')
      try {
        new RegExp(da, 'g')
      } catch (e) {
        errori.push(`Riga ${n + 1}: modello non valido (${(e as Error).message})`)
        return
      }
      if (!da) errori.push(`Riga ${n + 1}: manca cosa sostituire`)
      else passi.push({ tipo: 'sostituisci', da, a })
    }
  })
  return { passi: semplifica(passi), errori }
}
