// Controlli in blu oltre al dizionario: accenti che dipendono dalla frase (da li a poco → da lì a poco,
// lui a fatto → lui ha fatto) e forma della frase (il studente → lo studente, maiuscola dopo il punto,
// spazi e punteggiatura). Regole prudenti: meglio un errore non visto che una sottolineatura sbagliata.

import type { Hint, Token } from './proofing'

const plainApos = (w: string): string => w.replace(/’/g, "'")

const set = (s: string): Set<string> => new Set(s.trim().split(/\s+/))

const keepCap = (typed: string, fix: string): string => (/^\p{Lu}/u.test(typed) ? fix[0].toUpperCase() + fix.slice(1) : fix)

// ---------------------------------------------------------------------------
// Parole sbagliate sempre, a prescindere dalla frase

/** Accenti sbagliati o mancanti: la forma scritta non è mai giusta. */
const ACCENT_WORDS: Record<string, string> = {
  perchè: 'perché', poichè: 'poiché', affinchè: 'affinché', finchè: 'finché', benchè: 'benché', nonchè: 'nonché',
  sicchè: 'sicché', cosicchè: 'cosicché', giacchè: 'giacché', purchè: 'purché', anzichè: 'anziché', macchè: 'macché',
  perche: 'perché', poiche: 'poiché', affinche: 'affinché', benche: 'benché', finche: 'finché', nonche: 'nonché',
  nè: 'né', sè: 'sé', trè: 'tre', quì: 'qui', quà: 'qua', sù: 'su', fà: 'fa', stà: 'sta', và: 'va', fù: 'fu',
  sò: 'so', blù: 'blu', rè: 're', mè: 'me', pò: "po'", lá: 'là', lí: 'lì',
  sà: 'sa', chissa: 'chissà', chisà: 'chissà', chisa: 'chissà',
  piu: 'più', cioe: 'cioè', puo: 'può', gia: 'già',
  "c'e": "c'è", "cos'e": "cos'è", "dov'e": "dov'è", "com'e": "com'è", "quand'e": "quand'è",
  "qual'è": 'qual è', "qual'e": 'qual è', "qual'era": 'qual era', "e'": 'è'
}

/** Accentate scritte con l'apostrofo (piu' → più), se il dizionario non c'è. */
const APOS_ACCENT = set(
  "piu' perche' poiche' gia' puo' cioe' pero' cosi' citta' virtu' liberta' verita' eta' meta' perche' affinche' benche' finche' nonche' caffe' gioventu' tribu' falo' lunedi' martedi' mercoledi' giovedi' venerdi'"
)

const accentLast = (w: string): string => {
  const v = w.slice(-1)
  const base = w.slice(0, -1)
  if (v === 'e') return base + (/(ch|tr)$/.test(base) || base === 's' || base === 'n' ? 'é' : 'è')
  return base + ({ a: 'à', i: 'ì', o: 'ò', u: 'ù' } as Record<string, string>)[v]
}

// ---------------------------------------------------------------------------
// Insiemi di parole

/** Prima di «lì»/«là» (da lì, di là, fin lì). */
const PLACE_PREV_LI = set('da di fin fino giù')
const PLACE_PREV_LA = set('di fin fino')
/** Verbi dopo i quali «li» è per forza un luogo: i pronomi vanno prima del verbo. */
const VERB_BEFORE_LI = set(
  'è era erano sono sei siamo siete fu furono sarà sarò sarebbe sta stava stavano stette stai sto resta restava restò ' +
    'rimase rimasero rimane rimani rimasto rimasta rimasti rimaste seduto seduta seduti sedute fermo ferma fermi ferme ' +
    'lasciato lasciata messo messa posato posata nato nata morto morta eccolo eccola eccoli eccole eccomi eccoci'
)
/** Dopo «lì»/«là»: vicino, dentro, sotto… */
const PLACE_NEXT = set('vicino accanto dentro fuori sotto sopra dietro davanti presso intorno attorno giù su')
const PLACE_NEXT_IN = set('fondo mezzo alto basso cima')

/** Pronomi e parole che stanno prima del verbo: «lui a fatto» → «lui ha fatto». */
const SUBJ = set(
  'lui lei egli ella esso essa chi che non ci ne si mi ti gli le lo li glielo gliela glieli gliele gliene ciò ' +
    'nessuno qualcuno ognuno niente nulla mai già cosa loro essi esse tutti tutte molti alcuni quelli questi entrambi'
)
const PLURAL_SUBJ = set('loro essi esse tutti tutte molti alcuni quelli questi entrambi')
const SUBJ_IO =set('io non ne ci mi ti gli lo la li le glielo gliela glieli gliele gliene già mai')

/** Participi irregolari (fatto, detto…); i regolari si riconoscono da -ato, -uto, -ito. */
const IRREG_PART = set(
  'fatto detto visto preso messo scritto letto chiesto risposto perso vinto chiuso aperto rotto corso deciso ucciso ' +
    'offerto sofferto scelto tolto colto spento acceso mosso nascosto posto promesso permesso scoperto coperto raggiunto ' +
    'dipinto spinto pianto sorriso riso diviso condotto prodotto tradotto ridotto dato stretto vissuto'
)
/** Nomi che finiscono come un participio (a lato, a proposito, al minuto). */
const NOT_PART = set(
  'lato stato mercato prato fiato senato gelato soldato peccato palato avvocato reato risultato mandato attentato trattato ' +
    'agguato dettato primato privato appartato agiato beato grato caso dito sito minuto imbuto liuto rifiuto aiuto saluto ' +
    'tributo istituto statuto contenuto partito invito rito mito gomito spirito merito credito debito deposito proposito ' +
    'ruggito nitrito vagito appetito quesito infinito circuito biscotto'
)
const isParticiple = (w: string): boolean =>
  IRREG_PART.has(w) || (/^\p{Ll}{2,}(?:at|ut|it)o$/u.test(w) && !NOT_PART.has(w))

/** Participio in tutte le forme (ucciso, uccisa, uccisi, uccise): per la forma passiva. */
export function isParticipleAny(w: string): boolean {
  const m = /^(\p{Ll}+)[oaie]$/u.exec(w)
  if (!m) return false
  const sing = m[1] + 'o'
  if (/^stat/.test(w)) return false
  return isParticiple(sing)
}
/** Avere + nome: ho fame, ha paura. */
const AVERE_NOUN = set('bisogno fame sete paura sonno voglia freddo caldo')

/** Dopo «è»: lui e stato → lui è stato. */
const E_SUBJ = set('che chi non ci ne si mi ti gli le lui lei ciò questo questa quello quella dove quando come cosa tutto niente nulla qui qua')
const E_PRED = set(
  'stato stata stati state vero vera meglio peggio possibile impossibile giusto giusta inutile utile facile difficile ' +
    'chiaro chiara certo certa successo accaduto capitato arrivato arrivata andato andata venuto venuta morto morta nato ' +
    'nata finito finita rimasto rimasta tornato tornata partito partita entrato entrata uscito uscita caduto caduta'
)

/** Dopo «né» (né io né tu, né di giorno né di notte). «ne» partitivo sta sempre prima del verbo. */
const NE_NEXT = set('io tu lui lei noi voi loro essi esse egli ella il lo i gli un uno una di con per in su tra fra questo questa quello quella più meno')

/** Pronomi prima di «dà» (gli dà, si dà, me lo dà). */
const DA_PREV = set('mi ti ci vi gli si ne glielo gliela glieli gliele gliene')
const DA_PREV2 = set('me te ce ve se')
const DA_NOT_NEXT = set('solo sola soli sole sé se parte')
const DA_NOUN = set('retta fastidio ragione torto')

/** Dopo «c'è»: ce un → c'è un. */
const CE_NEXT = set('un uno una il qualcosa qualcuno nessuno niente nulla sempre ancora bisogno posto')

/** Dopo «chissà»: chissà dove, chissà chi. */
const QUESTION_WORDS = set('chi cosa che come dove quando perché quanto quanta quanti quante quale quali se')
const CHISSA_WHY = '«Chissà» (forse, mi domando) si scrive attaccato; «chi sa» è «la persona che sa»'
/** Verbi che reggono «chi sa» come soggetto: Chi sa perché è successo lo dica / non parla. */
const LITERAL_VERBS = set(
  'dica dicano parli parlino risponda rispondano alzi alzino venga vengano faccia facciano taccia tacciano scriva scrivano ' +
    'chiami avvisi avverta informi spieghi racconti confessi parla tace mente deve devono può possono dovrebbe potrebbe ' +
    'dirà parlerà risponde dice tacerà spiega racconta'
)
/** Prima di «chissà» a metà frase: e chissà, ma chissà. */
const LEAD_CHISSA = set('e ma o poi forse però')

/** Soggetti di terza persona: «lui si scrollo» → «lui si scrollò». */
const SUBJ_3 = set('lui lei egli ella esso essa')
/** Pronomi atoni e «non» tra soggetto e verbo (lui non gli parlo). */
const CLITIC = set('non si mi ti ci vi gli le lo la li ne glielo gliela glieli gliele gliene se me te ce ve')
/** Prima di «lui»/«lei» fanno di lui un complemento: «a lui parlo spesso» è giusto. */
const PREP_BEFORE_SUBJ = set('a di da in con su per tra fra verso contro senza come dopo prima sopra sotto dietro presso oltre')

/** «i sui capelli» → «i suoi»: dopo l'articolo «sui» (su + i) non può stare. */
const SUI_PREV = set('i ai dai nei coi dei pei')
/** Parole in -o che dopo «lui»/«lei» non sono verbi: lui solo, lei molto. */
const NOT_REMOTE = set('solo poco tanto molto troppo quanto altro stesso')

/** Verbi dopo i quali «se» vuol dire «se o no»: «non sapeva se era vero» va bene. */
const WHETHER_VERB = /^(?:sap|seppe|chie|chied|domand|cap|ved|vid|vist|guard|controll|verific|dubit|accert|scopr|indovin|decid|pens|chiss)/
/** Condizionale nella frase: sarebbe, avrei, potresti… */
const CONDITIONAL = /^\p{Ll}{2,}(?:rebbe|rebbero|resti|remmo|reste)$|^\p{Ll}{3,}rei$/u
const NOT_CONDITIONAL = set('ebrei')

/** Imperfetto indicativo → congiuntivo imperfetto (se si impegnava → se si impegnasse); null se la parola non lo è. */
export function imperfectToSubjunctive(w: string): string | null {
  const ESSERE: Record<string, string> = { ero: 'fossi', eri: 'fossi', era: 'fosse', eravamo: 'fossimo', eravate: 'foste', erano: 'fossero' }
  if (ESSERE[w]) return ESSERE[w]
  const m = /^(\p{Ll}{2,}[aei])v(o|i|a|amo|ate|ano)$/u.exec(w)
  if (!m) return null
  const end = { o: 'ssi', i: 'ssi', a: 'sse', amo: 'ssimo', ate: 'ste', ano: 'ssero' }[m[2]]!
  return m[1] + end
}

/** Esclamazioni e saluti che vogliono la virgola prima del nome: «Piano, Lorna!», «Ciao, Marco». */
const VOCATIVE_LEAD = set(
  'ciao piano buongiorno buonasera buonanotte salve grazie scusa scusami scusate aspetta aspettate ascolta ascoltami senti ' +
    'guarda dai forza coraggio presto basta calma silenzio attenta attento attenti sì no ehi oh ah beh bravo brava bravi ' +
    'addio arrivederci benvenuto benvenuta prego fermo ferma fermi vieni andiamo aiuto perdonami perdono svelta svelto ' +
    'insomma ok okay muoviti sbrigati smettila tranquillo tranquilla'
)

/** Locuzioni latine con «ad» (ad hoc). */
const AD_LATIN = set('hoc libitum personam maiora majora honorem nauseam interim')

// ---------------------------------------------------------------------------
// Articoli

type Start = 'vowel' | 'impura' | 'normal' | 'other'

/** Come comincia una parola, per scegliere l'articolo: amico, studente (s impura, z, gn, ps…), cane. */
function startOf(w: string): Start {
  if (/^i[aeiouàèéìòù]/.test(w)) return 'other' // iato, iena: lo iato, la iena
  if (/^[aeiouàèéìòù]/.test(w)) return 'vowel'
  if (/^(?:s[bcdfgklmnpqrstvwz]|z|gn|ps|pn|x)/.test(w)) return 'impura'
  if (/^[bcdfglmnpqrstv]/.test(w)) return 'normal'
  return 'other'
}

/** Nomi maschili in -a (il problema) e nomi di persona in -ista, -cida… (il/la collega). */
const MASC_A = set(
  'papa poeta profeta pianeta atleta collega pilota idiota patriota despota duca monarca patriarca gerarca oligarca boia ' +
    'vaglia sosia pigiama gorilla koala panda puma cobra boa delta yoga messia nirvana karma nulla prima sopra contra ' +
    'trenta quaranta cinquanta sessanta settanta ottanta novanta'
)
const AMBI_A = /(?:ista|cida|iatra|arca|nauta|asta|ma)$/
/** Nomi femminili in -o (la mano, la foto). */
const FEM_O = set('mano radio foto moto auto eco dinamo biro virago libido metro soprano')
/** Avverbi e preposizioni in -o che possono seguire «una» (una dopo l'altra, una molto bella). */
const FUNC_O = set(
  'molto poco tanto troppo quanto altrettanto piuttosto alquanto proprio solo dopo sotto dentro contro verso presso ' +
    'accanto attraverso dietro intorno attorno addosso lontano vicino intanto incontro appresso'
)
/** Parole in -e che non sono femminili plurali: numeri (i due, i cinque), re, i come e i perché. */
const NOT_FEM_E = set('re sire vice specie serie come bene male sempre insieme oltre dove forse')
const NUM_E = /(?:due|tre|cinque|sette|nove|mille)$/

type Gender = 'm' | 'f'

/** Parole che non dicono il genere (la loro casa) e nomi composti (il retrobottega, il parabrezza). */
const INVARIABLE = set('loro crocevia')
const COMPOUND =
  /^(?:retro|sotto|sopra|contro|para|salva|porta|cava|guarda|ferma|gira|batti|spazza|lava|asciuga|tosta|apri|copri|passa|scaccia|ammazza|accendi|fuori|dopo|anti|super|mini|maxi|auto|multi|tergi)/

/** Il genere che fa pensare la fine della parola (casa → f, libro → m), solo quando è sicuro. */
function genderOf(w: string, plural: boolean): Gender | null {
  if (w.length < 3 || INVARIABLE.has(w) || (COMPOUND.test(w) && w.length > 6)) return null
  if (plural) return /e$/.test(w) && !NOT_FEM_E.has(w) && !NUM_E.test(w) ? 'f' : null
  if (/a$/.test(w)) return MASC_A.has(w) || AMBI_A.test(w) ? null : 'f'
  if (/o$/.test(w)) return FEM_O.has(w) || FUNC_O.has(w) ? null : 'm'
  return null
}

interface Article {
  /** de, a, da, ne, su per le preposizioni articolate; '' per l'articolo semplice. */
  prep: string
  def: boolean
  plural: boolean
  gender: Gender
}

/** Gli articoli che si riconoscono senza dubbi (lo, la, gli, le, uno possono essere pronomi: si lasciano stare). */
const ARTICLES: Record<string, Article> = {}
{
  const preps: [string, string][] = [['de', 'de'], ['a', 'a'], ['da', 'da'], ['ne', 'ne'], ['su', 'su']]
  ARTICLES.il = { prep: '', def: true, plural: false, gender: 'm' }
  ARTICLES.i = { prep: '', def: true, plural: true, gender: 'm' }
  for (const [p] of preps) {
    ARTICLES[p + 'l'] = { prep: p, def: true, plural: false, gender: 'm' }
    ARTICLES[p + 'llo'] = { prep: p, def: true, plural: false, gender: 'm' }
    ARTICLES[p + 'lla'] = { prep: p, def: true, plural: false, gender: 'f' }
    ARTICLES[p + 'gli'] = { prep: p, def: true, plural: true, gender: 'm' }
    if (p !== 'da') ARTICLES[p + 'i'] = { prep: p, def: true, plural: true, gender: 'm' } // «dai» è anche un'esclamazione
  }
  ARTICLES.un = { prep: '', def: false, plural: false, gender: 'm' }
  ARTICLES.una = { prep: '', def: false, plural: false, gender: 'f' }
}

/** L'articolo giusto per genere, numero e inizio della parola; null se non si sa. Con l'apostrofo finale va attaccato. */
function articleFor(a: Article, g: Gender, s: Start): string | null {
  if (s === 'other') return null
  if (!a.def) return g === 'f' ? (s === 'vowel' ? "un'" : 'una') : s === 'impura' ? 'uno' : 'un'
  const p = a.prep
  if (a.plural) {
    if (g === 'f') return p ? p + 'lle' : 'le'
    const gli = s === 'normal' ? false : true
    if (!p) return gli ? 'gli' : 'i'
    return gli ? p + 'gli' : p + 'i'
  }
  if (s === 'vowel') return p ? p + "ll'" : "l'"
  if (g === 'f') return p ? p + 'lla' : 'la'
  if (s === 'impura') return p ? p + 'llo' : 'lo'
  return p ? p + 'l' : 'il'
}

// ---------------------------------------------------------------------------

export interface GrammarOptions {
  /** Accenti che dipendono dalla frase: lì/li, là/la, è/e, ha/a, né/ne, sì/si, sé/se, dà/da. */
  accents?: boolean
  /** Forma della frase: articoli, maiuscole dopo il punto, spazi e punteggiatura, parentesi e virgolette. */
  sentences?: boolean
  /** Il dizionario, per le accentate scritte con l'apostrofo (citta' → città). */
  isWord?: (w: string) => boolean
  /** Segnala anche i casi dubbi (sottolineatura tratteggiata): chi sa perché… → forse chissà. */
  doubts?: boolean
}

/** Abbreviazioni dopo le quali il punto non chiude la frase. */
export const ABBR = set(
  'ecc etc es pag pagg sig sigg sigra dott dr prof avv ing arch geom rag sr jr vs cfr ca cap art nn pp vol voll ed fig tab ' +
    'cit op ibid id ss sez par sec ms mss gen col ten magg cav on sen fr mons rev spett egr gent ill tel nr num sg circ rif prot'
)

export function contextHints(text: string, tokens: Token[], o: GrammarOptions = {}): Hint[] {
  const accents = o.accents ?? true
  const sentences = o.sentences ?? true
  const out: Hint[] = []
  const n = tokens.length
  const low = tokens.map((t) => plainApos(t.text).toLowerCase())
  /** Le parole i e i+1 sono separate solo da spazi. */
  const adj = (i: number): boolean => i >= 0 && i + 1 < n && /^ +$/.test(text.slice(tokens[i].to, tokens[i + 1].from))
  const prev = (i: number): string | null => (adj(i - 1) ? low[i - 1] : null)
  const next = (i: number): string | null => (adj(i) ? low[i + 1] : null)
  /** Dopo la parola c'è punteggiatura o finisce il paragrafo. */
  const endsClause = (i: number): boolean => {
    const g = text.slice(tokens[i].to, i + 1 < n ? tokens[i + 1].from : text.length).trimStart()
    // non dopo … e trattini: «la… piaga», «Si-Signore» sono parole interrotte
    return (i + 1 >= n && g === '') || /^[.,;:!?»”"')\]](?!\.)/.test(g)
  }
  /** La parola apre una frase. */
  const startsSentence = (i: number): boolean => i === 0 || /[.!?…]/.test(text.slice(tokens[i - 1].to, tokens[i].from))
  /** La parola apre una frase o una battuta di dialogo. */
  const opensSpeech = (i: number): boolean => startsSentence(i) || /[«“"—–]/.test(text.slice(tokens[i - 1].to, tokens[i].from))
  const lowerWord = (i: number): boolean => /^\p{Ll}+$/u.test(tokens[i].text)
  /** Sostituisce le parole da i a j. */
  const put = (i: number, j: number, fix: string, why: string): void => {
    const typed = text.slice(tokens[i].from, tokens[j].to)
    out.push({ from: tokens[i].from, to: tokens[j].to, fix: keepCap(typed, fix), why })
  }
  const word = (i: number, fix: string, why: string): void => put(i, i, fix, why)

  if (accents) {
    for (let i = 0; i < n; i++) {
      const w = low[i]
      const nx = next(i)
      const pv = prev(i)

      // forme sempre sbagliate
      const fixed = ACCENT_WORDS[w]
      if (fixed) {
        word(i, fixed, `Si scrive «${fixed}»`)
        continue
      }
      if (/\p{L}tr[èe]$/u.test(w) && w.endsWith('è')) {
        word(i, w.slice(0, -1) + 'é', 'Si scrive con l’accento acuto: ventitré')
        continue
      }
      const ap = /^(\p{Ll}{2,}[aeiou])'$/u.exec(w)
      if (ap && (o.isWord ? o.isWord(accentLast(ap[1])) : APOS_ACCENT.has(w))) {
        const f = accentLast(ap[1])
        word(i, f, `Si scrive con l’accento: «${f}»`)
        continue
      }
      if (w === 'po' && pv === 'un') {
        word(i, "po'", "Si scrive «po'» (con l’apostrofo)")
        continue
      }

      // lì / là
      if (w === 'li' || w === 'la') {
        const li = w === 'li'
        const place = li ? 'lì' : 'là'
        const music = pv !== null && set('il un del al dal nel sul lo le i gli').has(pv)
        const before = pv !== null && (li ? PLACE_PREV_LI.has(pv) || VERB_BEFORE_LI.has(pv) : PLACE_PREV_LA.has(pv))
        const after = nx !== null && (PLACE_NEXT.has(nx) || (nx === 'in' && i + 2 < n && adj(i + 1) && PLACE_NEXT_IN.has(low[i + 2])))
        if (!music && (before || after || endsClause(i))) {
          word(i, place, `Avverbio di luogo: «${place}» con l’accento (${li ? 'li' : 'la'} senza accento è un pronome o un articolo)`)
          continue
        }
      }

      // sì
      // chissà: «Chi sa.», «chissà dove.», «e, chi sa, forse…»; non «Chi sa cosa è successo lo dica» (la persona che sa)
      if (w === 'chi' && nx === 'sa') {
        const k = i + 2 < n && adj(i + 1) && QUESTION_WORDS.has(low[i + 2]) ? i + 2 : i + 1
        const end = text.slice(tokens[k].to, k + 1 < n ? tokens[k + 1].from : text.length).trimStart()
        const lead = i === 0 || startsSentence(i) || /,\s*$/.test(text.slice(tokens[i - 1].to, tokens[i].from)) || (pv !== null && LEAD_CHISSA.has(pv))
        if (lead && (/^[.,;:!»”"')…]/.test(end) || (k + 1 >= n && end === ''))) {
          put(i, i + 1, 'chissà', CHISSA_WHY)
          i++
          continue
        }
        // chi sa perché…: si guarda il resto della frase
        if (k === i + 2) {
          const sStart = Math.max(...['.', '!', '?', '…'].map((c) => text.lastIndexOf(c, tokens[i].from - 1))) + 1
          const after = text.slice(tokens[k].to)
          const stop = after.search(/[.!?…]/)
          const rest = stop < 0 ? after : after.slice(0, stop)
          const question = stop >= 0 && after[stop] === '?'
          const restWords = rest.toLowerCase().split(/[^\p{L}]+/u)
          const literal = question || restWords.some((x) => LITERAL_VERBS.has(x))
          // «Chissà cosa è successo, chi sa perché»: stessa frase, stesso senso
          const twin = /chissà/i.test(text.slice(sStart, tokens[i].from))
          if (twin) {
            put(i, i + 1, 'chissà', CHISSA_WHY)
            i++
            continue
          }
          if (!literal && o.doubts) {
            put(i, i + 1, 'chissà', `Da controllare: se vuol dire «mi domando», si scrive «chissà».\n«Chi sa» = la persona che sa (Chi sa cosa è successo lo dica).`)
            out[out.length - 1].soft = true
            i++
            continue
          }
        }
      }

      // tra sì e no, sì o no, no e sì
      const yesNo =
        ((nx === 'e' || nx === 'o') && adj(i + 1) && low[i + 2] === 'no') ||
        ((pv === 'e' || pv === 'o') && i >= 2 && adj(i - 2) && (low[i - 2] === 'no' || low[i - 2] === 'né'))
      if (w === 'si' && (yesNo || pv === 'di' || (endsClause(i) && pv !== 'il' && pv !== 'un'))) {
        word(i, 'sì', '«Sì» affermativo vuole l’accento (si senza accento è un pronome)')
        continue
      }

      // sé
      if (w === 'se' && pv !== null && set('da per tra fra a di con su verso contro').has(pv) && endsClause(i)) {
        word(i, 'sé', '«Sé» pronome vuole l’accento (se senza accento è «se» ipotetico)')
        continue
      }

      // né
      if (w === 'ne' && nx !== null && NE_NEXT.has(nx)) {
        word(i, 'né', '«Né» (né… né…) vuole l’accento; «ne» senza accento sta prima di un verbo')
        continue
      }

      // dà
      if (w === 'da' && nx !== null) {
        const clitic = pv !== null && (DA_PREV.has(pv) || (set('lo la li le ne').has(pv) && i >= 2 && adj(i - 2) && DA_PREV2.has(low[i - 2])))
        if ((clitic && !DA_NOT_NEXT.has(nx)) || DA_NOUN.has(nx)) {
          word(i, 'dà', '«Dà» verbo (dare) vuole l’accento; «da» è la preposizione')
          continue
        }
      }

      // è
      if (w === 'e' && nx !== null) {
        if (pv === 'non' || (pv !== null && E_SUBJ.has(pv) && E_PRED.has(nx)) || (tokens[i].text === 'E' && startsSentence(i) && E_PRED.has(nx))) {
          word(i, 'è', '«È» verbo (essere) vuole l’accento; «e» è la congiunzione')
          continue
        }
      }

      // ha, ho, hai, hanno
      if (nx !== null && (w === 'a' || w === 'o' || w === 'ai' || w === 'anno')) {
        const part = isParticiple(nx) || AVERE_NOUN.has(nx)
        const h = { a: 'ha', o: 'ho', ai: 'hai', anno: 'hanno' }[w]!
        let ok = false
        if (w === 'ai') ok = part || nx === 'ragione' || nx === 'torto'
        else if (w === 'o') ok = (part || nx === 'ragione' || nx === 'torto') && ((pv !== null && SUBJ_IO.has(pv)) || startsSentence(i))
        else if (w === 'a') ok = part && pv !== null && SUBJ.has(pv) && !PLURAL_SUBJ.has(pv)
        else ok = part && pv !== null && SUBJ.has(pv)
        if (ok) {
          word(i, h, `Verbo avere: «${h}» con l’acca`)
          continue
        }
      }

      // c'è
      if (w === 'ce' && nx !== null && CE_NEXT.has(nx)) {
        word(i, "c'è", "Forse «c'è» (ci è)")
        continue
      }

      // passato remoto senza accento: lui si scrollo → lui si scrollò (serve il dizionario)
      if (o.isWord && SUBJ_3.has(w) && !(pv !== null && PREP_BEFORE_SUBJ.has(pv))) {
        let k = i + 1
        while (k < n && k - i <= 3 && adj(k - 1) && CLITIC.has(low[k])) k++
        if (k < n && adj(k - 1) && /^\p{Ll}{3,}o$/u.test(low[k]) && tokens[k].text === low[k]) {
          const f = low[k].slice(0, -1) + 'ò'
          if (o.isWord(f) && !NOT_REMOTE.has(low[k])) {
            word(k, f, `Con «${w}» il verbo è alla terza persona: «${f}» (passato remoto, con l’accento)`)
            i = k
            continue
          }
        }
      }
    }
  }
  for (const h of out) h.group = 'accenti'

  if (sentences) {
    for (let i = 0; i < n; i++) {
      const w = low[i]
      const nx = next(i)

      // i sui capelli → i suoi capelli
      if (w === 'sui' && i > 0 && adj(i - 1) && SUI_PREV.has(low[i - 1]) && !(low[i - 1] === 'dei' && i > 1 && set('gli degli agli dagli negli sugli').has(low[i - 2]))) {
        word(i, 'suoi', '«Sui» è «su + i»; dopo l’articolo ci vuole il possessivo «suoi»')
        continue
      }

      // articoli: il studente → lo studente, un casa → una casa, il amico → l'amico
      const art = ARTICLES[w]
      if (art && nx !== null && lowerWord(i + 1) && nx.length >= 2) {
        // «gli dei immortali»: qui «dei» è un nome
        if (w === 'dei' && i > 0 && set('gli degli agli dagli negli sugli').has(low[i - 1])) continue
        const g = genderOf(nx, art.plural) ?? art.gender
        const want = articleFor(art, g, startOf(nx))
        if (want && want !== w) {
          // con l'apostrofo l'articolo si attacca alla parola
          const fix = want.endsWith("'") ? want + tokens[i + 1].text : `${want} ${tokens[i + 1].text}`
          const soft = !art.def && art.gender === 'f' && want === "un'"
          put(i, i + 1, fix, soft ? `Di solito «una» davanti a vocale perde la a: «${fix}»` : `Articolo da accordare: «${fix}»`)
          i++
          continue
        }
      }
      // un'altro → un altro
      const un = /^un'(\p{Ll}{2,})$/u.exec(w)
      if (un && genderOf(un[1], false) === 'm') {
        const fix = 'un ' + tokens[i].text.slice(3)
        word(i, fix, `Al maschile niente apostrofo: «${fix}»`)
        continue
      }

      // Piano Lorna! → Piano, Lorna!
      if (VOCATIVE_LEAD.has(w) && i + 1 < n && adj(i) && /^\p{Lu}\p{Ll}+$/u.test(tokens[i + 1].text) && opensSpeech(i)) {
        const after = text.slice(tokens[i + 1].to, i + 2 < n ? tokens[i + 2].from : text.length).trimStart()
        if (/^[!?,.…»”"]/.test(after) || i + 2 >= n) {
          word(i, tokens[i].text + ',', `Ci vuole la virgola prima del nome di chi si chiama: «${tokens[i].text}, ${tokens[i + 1].text}»`)
          i++
          continue
        }
      }

      // periodo ipotetico: «se si impegnava» con «sarebbe» → «se si fosse impegnato / impegnasse»; «come se era» → «come se fosse»
      if (w === 'se') {
        let k = i + 1
        while (k < n && k - i <= 3 && adj(k - 1) && (CLITIC.has(low[k]) || set('io tu lui lei noi voi loro egli ella').has(low[k]))) k++
        const sub = k < n && adj(k - 1) ? imperfectToSubjunctive(low[k]) : null
        if (sub && (!o.isWord || o.isWord(sub))) {
          const pw = i > 0 && adj(i - 1) ? low[i - 1] : null
          if (pw === 'come') {
            word(k, sub, `Dopo «come se» ci vuole il congiuntivo: «${sub}»`)
            i = k
            continue
          }
          const sFrom = Math.max(...['.', '!', '?', '…', '«', '»'].map((c) => text.lastIndexOf(c, tokens[i].from - 1))) + 1
          const stop = text.slice(tokens[k].to).search(/[.!?…«»]/)
          const sTo = stop < 0 ? text.length : tokens[k].to + stop
          const cond = tokens.some((t, x) => t.from >= sFrom && t.to <= sTo && x !== k && CONDITIONAL.test(low[x]) && !NOT_CONDITIONAL.has(low[x]))
          if (cond && pw !== 'anche' && !(pw !== null && WHETHER_VERB.test(pw)) && o.doubts) {
            word(k, sub, `Periodo ipotetico: con il condizionale («sarebbe…») dopo «se» ci vuole il congiuntivo: «se ${sub}…»`)
            out[out.length - 1].soft = true
            i = k
            continue
          }
        }
      }

      // d eufonica: ed poi → e poi; e ecco → ed ecco
      if (nx !== null && (w === 'ed' || w === 'ad' || w === 'od') && /^[bcdfgjklmnpqrstvwxyz]/.test(nx) && !(w === 'ad' && AD_LATIN.has(nx))) {
        word(i, w[0], `Davanti a consonante si scrive «${w[0]}»`)
        continue
      }
      if (nx !== null && ((w === 'e' && /^[eèé]/.test(nx)) || (w === 'a' && /^[aà]/.test(nx)))) {
        word(i, w + 'd', `Davanti alla stessa vocale si scrive «${w}d»`)
        continue
      }
    }

    // maiuscola dopo il punto
    for (const m of text.matchAll(/([.!?])( +)(\p{Ll}[\p{L}'’]*)/gu)) {
      const at = m.index!
      if (m[1] === '.') {
        if (text[at - 1] === '.') continue
        const before = /([\p{L}.]+)$/u.exec(text.slice(0, at))?.[1] ?? ''
        if (before.length <= 1 || before.includes('.') || ABBR.has(before.toLowerCase())) continue
      }
      const from = at + 1 + m[2].length
      out.push({ from, to: from + m[3].length, fix: m[3][0].toUpperCase() + m[3].slice(1), why: 'Dopo il punto la frase comincia con la maiuscola' })
    }

    // dialogo che comincia con la minuscola: «paura. «sei» → «Sei», «disse: «certo» → «Certo»
    for (const m of text.matchAll(/(^|[.!?:] *)([«“]) *(\p{Ll}[\p{L}'’]*)/gu)) {
      const at = m.index!
      if (m[1].startsWith('.') && text[at - 1] === '.') continue
      if (m[1].startsWith('.') && /\p{L}/u.test(text[at - 1] ?? '')) {
        const before = /([\p{L}.]+)$/u.exec(text.slice(0, at))?.[1] ?? ''
        if (before.length <= 1 || before.includes('.') || ABBR.has(before.toLowerCase())) continue
      }
      const from = at + m[0].length - m[3].length
      out.push({ from, to: from + m[3].length, fix: m[3][0].toUpperCase() + m[3].slice(1), why: 'Il dialogo comincia con la maiuscola' })
    }

    // spazio mancante prima del dialogo: «disse:«Certo» → «disse: «Certo»
    for (const m of text.matchAll(/(\p{L}+|[»”)])([,;:!?])([«“])/gu)) {
      out.push({ from: m.index!, to: m.index! + m[0].length, fix: `${m[1]}${m[2]} ${m[3]}`, why: 'Ci vuole uno spazio prima delle virgolette' })
    }

    // spazio prima della punteggiatura: «ciao , come» → «ciao, come»
    for (const m of text.matchAll(/([\p{L}\p{N}]+|[»”)])( +)([,;:!?]|\.(?!\.))/gu)) {
      out.push({ from: m.index!, to: m.index! + m[0].length, fix: m[1] + m[3], why: 'Niente spazio prima della punteggiatura' })
    }

    // spazio mancante dopo la punteggiatura: «ciao,come» → «ciao, come»
    for (const m of text.matchAll(/([\p{L}]+|[»”)])([,;:!?])(\p{L}+)/gu)) {
      if (m[2] === ':' && text.slice(m.index! + m[0].length - m[3].length - 1).startsWith('://')) continue
      out.push({ from: m.index!, to: m.index! + m[0].length, fix: `${m[1]}${m[2]} ${m[3]}`, why: 'Ci vuole uno spazio dopo la punteggiatura' })
    }
    for (const m of text.matchAll(/(\p{L}+\p{Ll})\.(\p{Lu}\p{Ll}+)/gu)) {
      out.push({ from: m.index!, to: m.index! + m[0].length, fix: `${m[1]}. ${m[2]}`, why: 'Ci vuole uno spazio dopo il punto' })
    }

    // spazi doppi
    for (const m of text.matchAll(/(?<=\S) {2,}(?=\S)/g)) {
      out.push({ from: m.index!, to: m.index! + m[0].length, fix: ' ', why: 'Spazio doppio' })
    }

    // punteggiatura ripetuta
    for (const m of text.matchAll(/([,;:])\1+|(?<!\.)\.\.(?!\.)/g)) {
      out.push({ from: m.index!, to: m.index! + m[0].length, fix: m[1] ?? '…', why: m[1] ? 'Punteggiatura ripetuta' : 'Due punti di fila: forse i puntini (…)' })
    }

    // virgolette e parentesi: chiuse senza aprire, aperte senza chiudere
    let quotes = 0
    const open: number[] = []
    for (let k = 0; k < text.length; k++) {
      const c = text[k]
      if (c === '«') quotes++
      else if (c === '»') {
        if (quotes > 0) quotes--
        else out.push({ from: k, to: k + 1, fix: null, why: '» chiude senza « di apertura' })
      } else if (c === '(') open.push(k)
      else if (c === ')') open.pop() // «a) primo» negli elenchi: una chiusa da sola va bene
    }
    // (le « aperte e non chiuse no: nei dialoghi lunghi il paragrafo si apre e si chiude solo all'ultimo)
    for (const k of open) out.push({ from: k, to: k + 1, fix: null, why: 'Parentesi aperta e mai chiusa' })
  }
  for (const h of out) h.group ??= 'frasi'

  return out
}
