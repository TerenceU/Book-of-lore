import { describe, expect, it } from 'vitest'
import { grammarHints, tokenize } from './proofing'

const all = { accents: true, sentences: true }
const hints = (s: string, o = all): string[] => grammarHints(s, tokenize(s), o).map((h) => `${s.slice(h.from, h.to)}→${h.fix}`)
const none = (s: string): void => expect(hints(s)).toEqual([])

describe('accenti che dipendono dalla frase', () => {
  it('lì e là', () => {
    expect(hints('Da li a poco tornò.')).toEqual(['li→lì'])
    expect(hints('Era li vicino, poi andò di la.')).toEqual(['li→lì', 'la→là'])
    expect(hints('Mettilo li.')).toEqual(['li→lì'])
    expect(hints('Guarda la sotto!')).toEqual(['la→là'])
    expect(hints('Li per li non capì.')).toEqual(['Li per li→Lì per lì'])
    expect(hints('Andò più in la.')).toEqual(['più in la→più in là'])
    // pronomi e articoli restano
    none('Li vide e la prese con sé.')
    none('Dare il la.')
  })
  it('sì, sé, né, dà', () => {
    expect(hints('Disse di si e lei rispose: si.')).toEqual(['si→sì', 'si→sì'])
    expect(hints('Li divideva tra si e no. Si o no? No e si.')).toEqual(['si→sì', 'Si→Sì', 'si→sì'])
    none('Si alzò e non si mosse. Si o si accorse?'.replace(' Si o si accorse?', ''))
    expect(hints('Chi sa. Chi sa chi. E chi sa dove! Ma, chi sa, forse chisà.')).toEqual(['Chi sa→Chissà', 'Chi sa→Chissà', 'chi sa→chissà', 'chi sa→chissà', 'chisà→chissà'])
    none('Chi sa cosa è successo lo dica. Chissà che cosa è successo. Lo dica chi sa. Chi sa? Chi sa la strada?')
    expect(hints('Chissà che cosa è successo chi sa perché è successo.')).toEqual(['chi sa→chissà'])
    const soft = (x: string): string[] => grammarHints(x, tokenize(x), { ...all, doubts: true }).filter((h) => h.soft).map((h) => x.slice(h.from, h.to))
    expect(soft('E chi sa perché è successo. Chi sa dove sia andato.')).toEqual(['chi sa', 'Chi sa'])
    expect(soft('Chi sa perché è successo lo dica. Chi sa dove sia andato?')).toEqual([])
    expect(hints('Chi sa dove sia andato.')).toEqual([])
    expect(hints('Pensava solo a se.')).toEqual(['se→sé'])
    expect(hints('Parlava fra se e se.')).toEqual(['fra se e se→fra sé e sé'])
    expect(hints('Non voleva ne lui ne lei.')).toEqual(['ne→né', 'ne→né'])
    expect(hints('Gli da fastidio e si da da fare.')).toEqual(['da→dà', 'da→dà'])
    none('Se ne andò da solo, si alzò da terra.')
    none('Ne prese due.')
  })
  it('è, ha, ho, hai, hanno', () => {
    expect(hints('Non e vero, lui e stato qui.')).toEqual(['e→è', 'e→è'])
    expect(hints('E stato bello.')).toEqual(['E→È'])
    expect(hints('Lui a fatto tutto e io non o capito.')).toEqual(['a→ha', 'o→ho'])
    expect(hints('Ai visto? Loro anno detto di no.')).toEqual(['Ai→Hai', 'anno→hanno'])
    expect(hints('O fame.')).toEqual(['O→Ho'])
    none('Andò a lato, poi a casa. Che a proposito di te, un anno passato e io e te.')
    none('Pane e vino o gelato.')
  })
  it('forme sempre sbagliate', () => {
    expect(hints('Perchè un pò di più? Qual’è?')).toEqual(['Perchè→Perché', 'pò→po\'', 'Qual’è→Qual è'])
    expect(hints("E' qui, c'e tempo, un po di pane, ventitrè.")).toEqual(["E'→È", "c'e→c'è", "po→po'", 'ventitrè→ventitré'])
    expect(hints("Non so perche'. Piu' tardi.")).toEqual(["perche'→perché", "Piu'→Più"])
    expect(hints("Ce un problema e c'è ne sono due.")).toEqual(["Ce→C'è", "c'è ne→ce ne"])
  })
})

describe('forma della frase', () => {
  it('articoli', () => {
    expect(hints('Il studente vide il amico e un zaino.')).toEqual(['Il studente→Lo studente', 'il amico→l\'amico', 'un zaino→uno zaino'])
    expect(hints('Il casa, un sedia, una libro, nella libro.')).toEqual(['Il casa→La casa', 'un sedia→una sedia', 'una libro→un libro', 'nella libro→nel libro'])
    expect(hints('I amici e i studenti dei zii, i case.')).toEqual(['I amici→Gli amici', 'i studenti→gli studenti', 'dei zii→degli zii', 'i case→le case'])
    expect(hints("Un amica, un'altro, una idea.")).toEqual(["Un amica→Un'amica", "un'altro→un altro", "una idea→un'idea"])
    expect(hints('Degli cani.')).toEqual(['Degli cani→Dei cani'])
    none('Il problema, il poeta, la mano, una dopo l’altra, una molto bella, i due, i cinque, il prima e il dopo.')
    none('Lo vide, la porta, gli parla, uno pensa, la iena, lo iato, gli dei immortali.')
  })
  it('d eufonica', () => {
    expect(hints('Ed poi e ecco ad Roma, a andare.')).toEqual(['Ed→E', 'e→ed', 'ad→a', 'a→ad'])
    none('Ad hoc, ed ecco, ad Anna.')
  })
  it('maiuscola dopo il punto', () => {
    expect(hints('Venne. poi andò! e tornò? no.')).toEqual(['poi→Poi', 'e→E', 'no→No'])
    none('Il dott. rossi ecc. e altro… poi. 1. primo')
  })
  it('spazi e punteggiatura', () => {
    expect(hints('Ciao , come stai ?')).toEqual(['Ciao ,→Ciao,', 'stai ?→stai?'])
    expect(hints('Ciao,come stai?Bene. Fine.Poi')).toEqual(['Ciao,come→Ciao, come', 'stai?Bene→stai? Bene', 'Fine.Poi→Fine. Poi'])
    expect(hints('Due  spazi,, e due punti..')).toEqual(['  → ', ',,→,', '..→…'])
    none('E poi... niente. Ore 10,30 e 3.5 litri.')
  })
  it('dialoghi: spazio e maiuscola dopo «', () => {
    expect(hints('Senza esitazione disse:«Certo.»')).toEqual(['disse:«→disse: «'])
    expect(hints('Si scrollò di dosso la paura. «sei fantastica»')).toEqual(['sei→Sei'])
    expect(hints('Disse: «certo». «va bene»')).toEqual(['certo→Certo', 'va→Va'])
    none('La chiamavano «la strega», disse: «Certo.» Il dott. «noto» arrivò.')
  })
  it('i sui → i suoi', () => {
    expect(hints('Lei osservava i sui capelli neri e dai sui occhi.')).toEqual(['sui→suoi', 'sui→suoi'])
    none('Salì sui monti, gli dei sui troni.')
  })
  it('virgola prima del nome', () => {
    expect(hints('«Piano Lorna!» disse. Ciao Marco, come va? «No Finn.»')).toEqual(['Piano→Piano,', 'Ciao→Ciao,', 'No→No,'])
    none('«Piano, Lorna!» Disse Lorna. Allora Marco partì per Roma. Andò piano Lorna.')
  })
  it('periodo ipotetico e come se', () => {
    const soft = (x: string): string[] => grammarHints(x, tokenize(x), { ...all, doubts: true }).map((h) => `${x.slice(h.from, h.to)}→${h.fix}${h.soft ? '?' : ''}`)
    expect(soft('Sarebbe stato impossibile batterlo se si impegnava.')).toEqual(['impegnava→impegnasse?'])
    expect(soft('Parlava come se era stanco.')).toEqual(['era→fosse'])
    expect(soft('Non sapeva se era vero, ma sarebbe venuto. Anche se pioveva, sarebbe uscito. Se pioveva, restava a casa.')).toEqual([])
    expect(hints('Sarebbe stato impossibile batterlo se si impegnava.')).toEqual([])
  })
  it('virgolette e parentesi', () => {
    expect(hints('Disse» e (poi.')).toEqual(['»→null', '(→null'])
    none('a) primo, b) secondo')
    none('«Ciao (forse)». «Lungo dialogo che continua')
  })
  it('si possono spegnere', () => {
    expect(hints('Da li a poco. il studente', { accents: false, sentences: false })).toEqual([])
    expect(hints('Da li a poco. il studente', { accents: true, sentences: false })).toEqual(['li→lì'])
  })
})
