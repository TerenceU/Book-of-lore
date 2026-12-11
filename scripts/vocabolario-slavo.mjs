// Aggiunge russo, ucraino e polacco al vocabolario delle lingue vere (src/renderer/src/lingue/vocabolario.json).
// Dati: Open Multilingual Wordnet, https://github.com/omwn/omw-data (cartella wns):
//   wikt/wn-wikt-rus.tab, wikt/wn-wikt-ukr.tab, wikt/wn-wikt-pol.tab (Wiktionary, CC BY-SA 3.0)
//   pol/wn-data-pol.tab (plWordNet, licenza plWordNet in stile WordNet)
// Uso: node scripts/vocabolario-slavo.mjs <cartella con i quattro file .tab>
// Ogni significato riceve le posizioni 7 (ru), 8 (uk), 9 (pl): una parola sola, o null.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
if (!dir) throw new Error('manca la cartella dei file .tab')
const FILE = new URL('../src/renderer/src/lingue/vocabolario.json', import.meta.url)
const voc = JSON.parse(readFileSync(FILE, 'utf8'))

/** synset → lemmi, nell'ordine del file. */
function leggi(nome) {
  const m = new Map()
  for (const riga of readFileSync(join(dir, nome), 'utf8').split('\n')) {
    const [sid, tipo, lemma] = riga.split('\t')
    if (!tipo?.endsWith(':lemma') || !lemma) continue
    if (!m.has(sid)) m.set(sid, [])
    m.get(sid).push(lemma.trim())
  }
  return m
}

const SINGOLA = { ru: /^[а-яё]+$/i, uk: /^[а-щьюяєіїґ'’ʼ]+$/i, pl: /^[a-ząćęłńóśźż]+$/i }
const migliore = (lemmi, cod) => (lemmi ?? []).find((l) => SINGOLA[cod].test(l)) ?? null

const ru = leggi('wn-wikt-rus.tab')
const uk = leggi('wn-wikt-ukr.tab')
const plW = leggi('wn-wikt-pol.tab')
const plP = leggi('wn-data-pol.tab')

const conta = { ru: 0, uk: 0, pl: 0 }
for (const [sid, x] of Object.entries(voc.syn)) {
  const r = migliore(ru.get(sid), 'ru')
  const u = migliore(uk.get(sid), 'uk')
  const p = migliore(plW.get(sid), 'pl') ?? migliore(plP.get(sid), 'pl')
  x.length = 7
  x.push(r, u, p)
  if (r) conta.ru++
  if (u) conta.uk++
  if (p) conta.pl++
}

// parole grammaticali scritte a mano, nello stesso ordine del vocabolario
const GRAMMATICALI = `я я ja|ты ти ty|он він on|она вона ona|мы ми my|вы ви wy|они вони oni|этот цей ten|тот той tamten|кто хто kto|что що co|где де gdzie|как як jak|почему чому dlaczego|когда коли kiedy|здесь тут tu|там там tam|в в w|вне поза poza|на на na|под під pod|между між między|с з z|без без bez|к до ku|от від od|до до do|против проти przeciw|перед перед przed|за за za|вокруг навколо wokół|но але ale|или або albo|если якщо jeśli|поэтому тому więc|тоже також też|не не nie|да так tak|вот ось oto|может може może|правда справді naprawdę|так так tak|много багато dużo|мало мало mało|всё все wszystko|каждый кожен każdy|никто ніхто nikt|ничто ніщо nic|больше більше więcej|меньше менше mniej|всегда завжди zawsze|никогда ніколи nigdy|ещё ще jeszcze|уже вже już|сейчас зараз teraz|тогда тоді wtedy|сегодня сьогодні dziś|вчера вчора wczoraj|завтра завтра jutro|раньше раніше wcześniej|после після po|пока поки podczas|привет привіт cześć|спасибо дякую dziękuję|быть бути być|иметь мати mieć|мой мій mój|твой твій twój|его його jego|наш наш nasz|ваш ваш wasz|один один jeden|два два dwa|три три trzy|четыре чотири cztery|пять п'ять pięć|шесть шість sześć|семь сім siedem|восемь вісім osiem|девять дев'ять dziewięć|десять десять dziesięć|сто сто sto|тысяча тисяча tysiąc`
  .split('|')
  .map((r) => r.split(' '))
if (GRAMMATICALI.length !== voc.grammaticali.length) throw new Error(`grammaticali: ${GRAMMATICALI.length} invece di ${voc.grammaticali.length}`)
voc.grammaticali.forEach((g, i) => Object.assign(g, { ru: GRAMMATICALI[i][0], uk: GRAMMATICALI[i][1], pl: GRAMMATICALI[i][2] }))

const AGGIUNTA =
  ' Russo e ucraino: Wiktionary tramite Open Multilingual Wordnet (CC BY-SA 3.0). Polacco: Wiktionary (CC BY-SA 3.0) e plWordNet (licenza plWordNet).'
voc.licenze = voc.licenze.replace(/ Russo e ucraino:.*$/, '') + AGGIUNTA

writeFileSync(FILE, JSON.stringify(voc))
console.log('significati con la parola:', conta, 'su', Object.keys(voc.syn).length)
