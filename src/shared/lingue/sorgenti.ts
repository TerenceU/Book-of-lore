// Le lingue vere da cui il sistema automatico può prendere le parole, con la trascrizione proposta.
// Ogni lingua inventata ne tiene una copia e può cambiarla.
import { semplifica, type Passo } from './trascrivi'
import type { Voce } from './lingua'

export interface Sorgente {
  /** Codice breve: he, fi, is, eg, fr, it, en (o uno scelto a mano). */
  codice: string
  nome: string
  /** Abbreviazione nell'origine delle parole: «radice ebr. lêb + fr. sein». */
  abbr: string
  passi: Passo[]
  /** Lettere speciali da offrire come pulsanti nella Forgia. */
  caratteri?: string[]
  /** Elenco di parole caricato a mano (italiano → parola), per le lingue che non sono nel vocabolario. */
  parole?: Record<string, string>
  /** Una lingua inventata del mondo (id della sua scheda): le parole si prendono dal suo dizionario, sempre aggiornate. */
  lingua?: string
}

/** Il dizionario di una lingua inventata come elenco «italiano → parola» (vale la prima voce per ogni forma). */
export function paroleDaVoci(voci: Voce[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const v of voci) {
    if (!v.parola) continue
    for (const f of v.it.split('|')) {
      const k = f.trim().toLowerCase()
      if (k && !(k in out)) out[k] = v.parola
    }
  }
  return out
}

/** Le lingue di partenza con le parole delle lingue inventate collegate (quelle non ancora lette restano senza parole). */
export function risolviSorgenti(sorgenti: Sorgente[], cerca: (id: string) => { voci: Voce[] } | null | undefined): Sorgente[] {
  return sorgenti.map((so) => {
    if (!so.lingua) return so
    const l = cerca(so.lingua)
    return { ...so, parole: l ? paroleDaVoci(l.voci) : {} }
  })
}

const s = (da: string, a = ''): Passo => ({ tipo: 'sostituisci', da, a })
const MIN: Passo = { tipo: 'minuscole' }
const ACC: Passo = { tipo: 'togliAccenti' }

const EGIZIANO: Record<string, string> = {
  ꜣ: 'a',
  Ꜣ: 'a',
  ꜥ: "'",
  Ꜥ: "'",
  j: 'i',
  y: 'i',
  w: 'u',
  ḥ: 'h',
  ḫ: 'kh',
  ẖ: 'kh',
  š: 'sh',
  z: 's',
  ś: 's',
  ḏ: 'dj',
  ṯ: 'tj',
  q: 'q',
  ḳ: 'q',
  k: 'k',
  g: 'g',
  t: 't',
  d: 'd',
  b: 'b',
  p: 'p',
  f: 'f',
  m: 'm',
  n: 'n',
  r: 'r',
  l: 'l',
  h: 'h',
  s: 's',
  i: 'i',
  e: 'e',
  a: 'a',
  u: 'u',
  o: 'o'
}

/** Cirillico russo → lettere latine (come si pronuncia, senza segni). */
const RUSSO: Record<string, string> = {
  а: 'a',
  б: 'b',
  в: 'v',
  г: 'g',
  д: 'd',
  е: 'e',
  ё: 'yo',
  ж: 'zh',
  з: 'z',
  и: 'i',
  й: 'y',
  к: 'k',
  л: 'l',
  м: 'm',
  н: 'n',
  о: 'o',
  п: 'p',
  р: 'r',
  с: 's',
  т: 't',
  у: 'u',
  ф: 'f',
  х: 'kh',
  ц: 'ts',
  ч: 'ch',
  ш: 'sh',
  щ: 'shch',
  ъ: '',
  ы: 'y',
  ь: '',
  э: 'e',
  ю: 'yu',
  я: 'ya'
}
/** Cirillico ucraino: г è una h, и una y, і una i. */
const UCRAINO: Record<string, string> = {
  ...RUSSO,
  г: 'h',
  ґ: 'g',
  и: 'y',
  і: 'i',
  ї: 'yi',
  є: 'ye',
  е: 'e'
}
delete UCRAINO['ё']
delete UCRAINO['ы']
delete UCRAINO['э']
delete UCRAINO['ъ']

const SORGENTI_SCRITTE: Sorgente[] = [
  {
    codice: 'he',
    nome: 'Ebraico',
    abbr: 'ebr.',
    passi: [
      s('ᵉ', 'e'),
      s('[ʼ’]'),
      s('ʻ', "'"),
      s('[çÇ]', 's'),
      ACC,
      MIN,
      s("[^a-z']"),
      s('ow', 'o'),
      s('uw', 'u'),
      s('iy', 'i'),
      s('ch', 'kh'),
      s('ts', 'tz'),
      s('ph', 'f'),
      s('th', 't'),
      s('bh', 'v'),
      s('([aeiou])h$', '$1'),
      s("^'+"),
      s("'+$"),
      s("([^aeiou'])\\1+", '$1'),
      s('([aeiou])\\1+', '$1')
    ]
  },
  {
    codice: 'fi',
    nome: 'Finlandese',
    abbr: 'finl.',
    passi: [MIN, s('j', 'y_'), s('ä', 'e'), s('ö', 'eu'), s('y(?!_)', 'i'), s('y_', 'y'), s('å', 'o'), s('[^a-z]')]
  },
  {
    codice: 'is',
    nome: 'Islandese',
    abbr: 'isl.',
    passi: [
      MIN,
      s('þ', 'th'),
      s('ð', 'dh'),
      s('æ', 'ai'),
      s('ö', 'eu'),
      s('á', 'au'),
      s('é', 'ie'),
      s('[íý]', 'i'),
      s('ó', 'ou'),
      s('ú', 'u'),
      s('y', 'i'),
      s('j', 'y'),
      s('^hv', 'kv'),
      // eldur → eld, ma solo nelle parole lunghe
      s('(?<=^.{3,})(ur|ir)$'),
      ACC,
      s('[^a-z]')
    ]
  },
  {
    codice: 'eg',
    nome: 'Egiziano antico',
    abbr: 'egiz.',
    caratteri: ['ꜣ', 'ꜥ', 'ḥ', 'ḫ', 'ẖ', 'š', 'ḏ', 'ṯ', 'ḳ'],
    passi: [
      s('i̯', 'i'),
      s('u̯', 'u'),
      s('\\(.*?\\)'),
      s('[.=\\-\\s⸗~ʾ\\[\\]⸢⸣〈〉]'),
      { tipo: 'mappa', tabella: EGIZIANO },
      // come pronunciano gli egittologi: «e» tra due consonanti, «a» accanto al colpo '
      { tipo: 'vocaleTraConsonanti', vocale: 'e', gruppi: ['kh', 'sh', 'dj', 'tj'], vicino: { "'": 'a' } },
      s("^'", 'a'),
      s("'$", 'a'),
      s('([aeiou])\\1+', '$1')
    ]
  },
  {
    codice: 'fr',
    nome: 'Francese',
    abbr: 'fr.',
    passi: [
      MIN,
      s('œ', 'oe'),
      s('æ', 'ae'),
      s('ç', 's'),
      ACC,
      s('[^a-z]'),
      s('c(?=[aou])', 'k'),
      s('c$', 'k'),
      s('eaux?$', 'o'),
      s('eau', 'o'),
      s('au', 'o'),
      s('oeu', 'eu'),
      s('oe', 'eu'),
      s('oi', 'wa'),
      s('ai|ei', 'e'),
      s('ch', 'sh'),
      s('qu', 'k'),
      s('ph', 'f'),
      s('th', 't'),
      s('gn', 'ny'),
      s('ill(e)?$', 'y'),
      s('c([eiy])', 's$1'),
      s('c', 'k'),
      s('gu([ei])', 'g$1'),
      s('g([ei])', 'j$1'),
      s('^h'),
      s('y', 'i'),
      // finali mute
      s('(er|ez)$', 'e'),
      s('[stdxzp]+$'),
      s('([^aeiou])e$', '$1'),
      s('(?<=^.{3,})e$'),
      s('([^aeiou])\\1+', '$1'),
      { tipo: 'seVuotaOriginale' }
    ]
  },
  {
    codice: 'it',
    nome: 'Italiano',
    abbr: 'it.',
    passi: [
      MIN,
      ACC,
      s('[^a-z]'),
      s('ch', 'k'),
      s('gh', 'g'),
      s('h'),
      s('sci(?=[aeou])', 'sh'),
      s('sc(?=[ei])', 'sh'),
      s('gli', 'li'),
      s('gn', 'ny'),
      s('ci(?=[aou])', 'c'),
      s('gi(?=[aou])', 'j'),
      s('g(?=[ei])', 'j'),
      s('c(?![ei])', 'k'),
      s('qu', 'kw'),
      s('([^aeiou])\\1+', '$1')
    ]
  },
  {
    codice: 'en',
    nome: 'Inglese',
    abbr: 'ingl.',
    passi: [
      MIN,
      ACC,
      s('[^a-z]'),
      s('ph', 'f'),
      s('ck', 'k'),
      s('qu', 'kw'),
      s('c(?=[eiy])', 's'),
      s('c', 'k'),
      s('x', 'ks'),
      s('ee', 'i'),
      s('oo', 'u'),
      s('y$', 'i'),
      s('(?<=^.{3,})e$'),
      s('([^aeiou])\\1+', '$1')
    ]
  },
  {
    codice: 'ru',
    nome: 'Russo',
    abbr: 'russ.',
    caratteri: ['ж', 'х', 'ц', 'ч', 'ш', 'щ', 'ы', 'ь', 'ю', 'я'],
    passi: [MIN, { tipo: 'mappa', tabella: RUSSO }, s('([^aeiouy])\\1+', '$1')]
  },
  {
    codice: 'uk',
    nome: 'Ucraino',
    abbr: 'ucr.',
    caratteri: ['ж', 'х', 'ц', 'ч', 'ш', 'щ', 'і', 'ї', 'є', 'ґ'],
    passi: [MIN, s("['’ʼ]"), { tipo: 'mappa', tabella: UCRAINO }, s('([^aeiouy])\\1+', '$1')]
  },
  {
    codice: 'pl',
    nome: 'Polacco',
    abbr: 'pol.',
    caratteri: ['ą', 'ę', 'ł', 'ś', 'ż', 'ź', 'ć', 'ń', 'ó'],
    passi: [
      MIN,
      s('ch', 'kh'),
      // ci, si, zi, ni davanti a vocale: una sola consonante morbida (cie = «che»)
      s('ci(?=[aeouyąęó])', 'ć'),
      s('si(?=[aeouyąęó])', 'ś'),
      s('zi(?=[aeouyąęó])', 'ź'),
      s('ni(?=[aeouyąęó])', 'ń'),
      s('w', 'v'),
      s('szcz', 'shch'),
      s('sz', 'sh'),
      s('cz', 'ch'),
      s('rz', 'zh'),
      s('[żź]', 'zh'),
      s('ś', 'sh'),
      s('ć', 'ch'),
      s('ń', 'nj'),
      s('ł', 'w'),
      s('ó', 'u'),
      s('ą', 'on'),
      s('ę', 'en'),
      s('j', 'y_'),
      s('y(?!_)', 'i'),
      s('y_', 'y'),
      s('c(?!h)', 'ts'),
      s('[^a-z]'),
      s('([^aeiouy])\\1+', '$1')
    ]
  }
]

/** Le lingue pronte, con le regole scritte nel modo più semplice da leggere. */
export const SORGENTI: Sorgente[] = SORGENTI_SCRITTE.map((s) => ({ ...s, passi: semplifica(s.passi) }))

/** Le lingue di cui l'app ha già il vocabolario: le loro parole si trovano da sole. */
/** Le lingue con cui parte una lingua nuova: le altre (russo, ucraino, polacco) si aggiungono da «Lingue di partenza». */
export const SORGENTI_INIZIALI: Sorgente[] = SORGENTI.filter((x) => !['ru', 'uk', 'pl'].includes(x.codice))

export const CON_VOCABOLARIO = new Set(SORGENTI.map((s) => s.codice))

export const sorgentePredefinita = (codice: string): Sorgente | undefined => SORGENTI.find((x) => x.codice === codice)
