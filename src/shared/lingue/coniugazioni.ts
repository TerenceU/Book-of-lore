// Coniugazioni dei verbi italiani: da una forma («sarò») e dal suo infinito («essere») si ricava
// il tempo e la persona (futuro, io). Serve al traduttore per mettere l'inizio e la fine scelti
// per quel tempo e quella persona.

export type Tempo =
  | 'presente'
  | 'imperfetto'
  | 'remoto'
  | 'futuro'
  | 'condizionale'
  | 'congiuntivo'
  | 'congiuntivoImperfetto'
  | 'imperativo'
  | 'infinito'
  | 'gerundio'
  | 'participio'

export const TEMPI: { id: Tempo; nome: string; esempio: string; persone: boolean }[] = [
  { id: 'presente', nome: 'Presente', esempio: 'io sono, tu canti', persone: true },
  { id: 'imperfetto', nome: 'Imperfetto', esempio: 'io ero, tu cantavi', persone: true },
  { id: 'remoto', nome: 'Passato remoto', esempio: 'io fui, tu cantasti', persone: true },
  { id: 'futuro', nome: 'Futuro', esempio: 'io sarò, tu canterai', persone: true },
  { id: 'condizionale', nome: 'Condizionale', esempio: 'io sarei, tu canteresti', persone: true },
  { id: 'congiuntivo', nome: 'Congiuntivo presente', esempio: 'che io sia, che tu canti', persone: true },
  { id: 'congiuntivoImperfetto', nome: 'Congiuntivo imperfetto', esempio: 'se io fossi, se tu cantassi', persone: true },
  { id: 'imperativo', nome: 'Imperativo', esempio: 'canta!, cantate!', persone: true },
  { id: 'infinito', nome: 'Infinito', esempio: 'essere, cantare', persone: false },
  { id: 'gerundio', nome: 'Gerundio', esempio: 'essendo, cantando', persone: false },
  { id: 'participio', nome: 'Participio passato', esempio: 'stato, cantato', persone: false }
]

export const PERSONE = ['io', 'tu', 'lui, lei', 'noi', 'voi', 'loro'] as const

export interface Analisi {
  tempo: Tempo
  /** 0 = io … 5 = loro; assente per infinito, gerundio, participio. */
  persona?: number
}

type Tab = Partial<Record<Tempo, string>>

/** Verbi irregolari: le forme per tempo, sei persone separate da spazio («-» = manca, «a/b» = due forme). */
const IRREGOLARI: Record<string, Tab> = {
  essere: {
    presente: 'sono sei è siamo siete sono',
    imperfetto: 'ero eri era eravamo eravate erano',
    remoto: 'fui fosti fu fummo foste furono',
    futuro: 'sarò sarai sarà saremo sarete saranno',
    condizionale: 'sarei saresti sarebbe saremmo sareste sarebbero',
    congiuntivo: 'sia sia sia siamo siate siano',
    congiuntivoImperfetto: 'fossi fossi fosse fossimo foste fossero',
    imperativo: '- sii sia siamo siate siano',
    gerundio: 'essendo',
    participio: 'stato/stata/stati/state'
  },
  avere: {
    presente: 'ho hai ha abbiamo avete hanno',
    remoto: 'ebbi avesti ebbe avemmo aveste ebbero',
    futuro: 'avrò avrai avrà avremo avrete avranno',
    condizionale: 'avrei avresti avrebbe avremmo avreste avrebbero',
    congiuntivo: 'abbia abbia abbia abbiamo abbiate abbiano',
    imperativo: '- abbi abbia abbiamo abbiate abbiano'
  },
  fare: {
    presente: 'faccio fai fa facciamo fate fanno',
    remoto: 'feci facesti fece facemmo faceste fecero',
    futuro: 'farò farai farà faremo farete faranno',
    condizionale: 'farei faresti farebbe faremmo fareste farebbero',
    congiuntivo: 'faccia faccia faccia facciamo facciate facciano',
    imperativo: '- fa/fai faccia facciamo fate facciano',
    participio: 'fatto/fatta/fatti/fatte'
  },
  dire: {
    presente: 'dico dici dice diciamo dite dicono',
    remoto: 'dissi dicesti disse dicemmo diceste dissero',
    congiuntivo: 'dica dica dica diciamo diciate dicano',
    imperativo: '- di/dì dica diciamo dite dicano',
    participio: 'detto/detta/detti/dette'
  },
  andare: {
    presente: 'vado vai va andiamo andate vanno',
    futuro: 'andrò andrai andrà andremo andrete andranno',
    condizionale: 'andrei andresti andrebbe andremmo andreste andrebbero',
    congiuntivo: 'vada vada vada andiamo andiate vadano',
    imperativo: '- va/vai vada andiamo andate vadano'
  },
  venire: {
    presente: 'vengo vieni viene veniamo venite vengono',
    remoto: 'venni venisti venne venimmo veniste vennero',
    futuro: 'verrò verrai verrà verremo verrete verranno',
    condizionale: 'verrei verresti verrebbe verremmo verreste verrebbero',
    congiuntivo: 'venga venga venga veniamo veniate vengano',
    imperativo: '- vieni venga veniamo venite vengano',
    participio: 'venuto/venuta/venuti/venute'
  },
  dare: {
    presente: 'do dai dà diamo date danno',
    remoto: 'diedi/detti desti diede/dette demmo deste diedero/dettero',
    futuro: 'darò darai darà daremo darete daranno',
    condizionale: 'darei daresti darebbe daremmo dareste darebbero',
    congiuntivo: 'dia dia dia diamo diate diano',
    congiuntivoImperfetto: 'dessi dessi desse dessimo deste dessero',
    imperativo: '- da/dai dia diamo date diano'
  },
  stare: {
    presente: 'sto stai sta stiamo state stanno',
    remoto: 'stetti stesti stette stemmo steste stettero',
    futuro: 'starò starai starà staremo starete staranno',
    condizionale: 'starei staresti starebbe staremmo stareste starebbero',
    congiuntivo: 'stia stia stia stiamo stiate stiano',
    congiuntivoImperfetto: 'stessi stessi stesse stessimo steste stessero',
    imperativo: '- sta/stai stia stiamo state stiano'
  },
  potere: {
    presente: 'posso puoi può possiamo potete possono',
    futuro: 'potrò potrai potrà potremo potrete potranno',
    condizionale: 'potrei potresti potrebbe potremmo potreste potrebbero',
    congiuntivo: 'possa possa possa possiamo possiate possano'
  },
  volere: {
    presente: 'voglio vuoi vuole vogliamo volete vogliono',
    remoto: 'volli volesti volle volemmo voleste vollero',
    futuro: 'vorrò vorrai vorrà vorremo vorrete vorranno',
    condizionale: 'vorrei vorresti vorrebbe vorremmo vorreste vorrebbero',
    congiuntivo: 'voglia voglia voglia vogliamo vogliate vogliano'
  },
  dovere: {
    presente: 'devo/debbo devi deve dobbiamo dovete devono/debbono',
    futuro: 'dovrò dovrai dovrà dovremo dovrete dovranno',
    condizionale: 'dovrei dovresti dovrebbe dovremmo dovreste dovrebbero',
    congiuntivo: 'debba debba debba dobbiamo dobbiate debbano'
  },
  sapere: {
    presente: 'so sai sa sappiamo sapete sanno',
    remoto: 'seppi sapesti seppe sapemmo sapeste seppero',
    futuro: 'saprò saprai saprà sapremo saprete sapranno',
    condizionale: 'saprei sapresti saprebbe sapremmo sapreste saprebbero',
    congiuntivo: 'sappia sappia sappia sappiamo sappiate sappiano',
    imperativo: '- sappi sappia sappiamo sappiate sappiano'
  },
  tenere: {
    presente: 'tengo tieni tiene teniamo tenete tengono',
    remoto: 'tenni tenesti tenne tenemmo teneste tennero',
    futuro: 'terrò terrai terrà terremo terrete terranno',
    condizionale: 'terrei terresti terrebbe terremmo terreste terrebbero',
    congiuntivo: 'tenga tenga tenga teniamo teniate tengano'
  },
  uscire: {
    presente: 'esco esci esce usciamo uscite escono',
    congiuntivo: 'esca esca esca usciamo usciate escano',
    imperativo: '- esci esca usciamo uscite escano'
  },
  bere: {
    presente: 'bevo bevi beve beviamo bevete bevono',
    remoto: 'bevvi bevesti bevve bevemmo beveste bevvero',
    futuro: 'berrò berrai berrà berremo berrete berranno',
    condizionale: 'berrei berresti berrebbe berremmo berreste berrebbero'
  },
  morire: {
    presente: 'muoio muori muore moriamo morite muoiono',
    congiuntivo: 'muoia muoia muoia moriamo moriate muoiano',
    participio: 'morto/morta/morti/morte'
  },
  rimanere: {
    presente: 'rimango rimani rimane rimaniamo rimanete rimangono',
    remoto: 'rimasi rimanesti rimase rimanemmo rimaneste rimasero',
    futuro: 'rimarrò rimarrai rimarrà rimarremo rimarrete rimarranno'
  },
  porre: {
    presente: 'pongo poni pone poniamo ponete pongono',
    remoto: 'posi ponesti pose ponemmo poneste posero',
    futuro: 'porrò porrai porrà porremo porrete porranno'
  }
}

/** Verbi con l'infinito accorciato: le altre forme vengono dalla forma lunga (fare → facere: facevo, facessi). */
const LUNGHI: Record<string, string> = {
  fare: 'facere',
  dire: 'dicere',
  bere: 'bevere',
  porre: 'ponere',
  trarre: 'traere',
  condurre: 'conducere',
  produrre: 'producere',
  tradurre: 'traducere'
}

const cache = new Map<string, Map<string, Analisi[]>>()

/** Tutte le forme semplici di un verbo, con il loro tempo e persona. */
export function paradigma(infinito: string): Map<string, Analisi[]> {
  const pronto = cache.get(infinito)
  if (pronto) return pronto
  const out = new Map<string, Analisi[]>()
  const add = (forma: string, tempo: Tempo, persona?: number): void => {
    if (!forma || forma === '-') return
    const l = out.get(forma) ?? []
    if (!l.some((a) => a.tempo === tempo && a.persona === persona)) l.push(persona === undefined ? { tempo } : { tempo, persona })
    out.set(forma, l)
  }
  const sei = (tempo: Tempo, forme: string[]): void => forme.forEach((f, p) => f.split('/').forEach((x) => add(x, tempo, p)))

  // prima le forme irregolari: valgono più di quelle regolari
  const irr = IRREGOLARI[infinito]
  if (irr)
    for (const [t, s] of Object.entries(irr) as [Tempo, string][]) {
      const parti = s.split(' ')
      if (TEMPI.find((x) => x.id === t)?.persone) sei(t, parti)
      else for (const f of parti.join('/').split('/')) add(f, t)
    }

  add(infinito, 'infinito')
  const lungo = LUNGHI[infinito] ?? infinito
  const m = /^(.*)(are|ere|ire)$/.exec(lungo)
  if (m) {
    const r = m[1]
    const c = m[2]
    // le forme regolari solo per i tempi che il verbo irregolare non elenca
    const se = (t: Tempo, forme: string[]): void => {
      if (!irr?.[t]) sei(t, forme)
    }
    const uno = (t: Tempo, ...forme: string[]): void => {
      if (!irr?.[t]) for (const f of forme) add(f, t)
    }
    if (c === 'are') {
      const rH = /[cg]$/.test(r) ? r + 'h' : r // cerc-are → cerchi
      const rI = /i$/.test(r) ? r.slice(0, -1) : rH // mangi-are → mangi
      const rE = /[cg]i$/.test(r) ? r.slice(0, -1) : rH // mangi-are → mangerò
      se('presente', [r + 'o', rI + 'i', r + 'a', rI + 'iamo', r + 'ate', r + 'ano'])
      se('imperfetto', [r + 'avo', r + 'avi', r + 'ava', r + 'avamo', r + 'avate', r + 'avano'])
      se('remoto', [r + 'ai', r + 'asti', r + 'ò', r + 'ammo', r + 'aste', r + 'arono'])
      se('futuro', [rE + 'erò', rE + 'erai', rE + 'erà', rE + 'eremo', rE + 'erete', rE + 'eranno'])
      se('condizionale', [rE + 'erei', rE + 'eresti', rE + 'erebbe', rE + 'eremmo', rE + 'ereste', rE + 'erebbero'])
      se('congiuntivo', [rI + 'i', rI + 'i', rI + 'i', rI + 'iamo', rI + 'iate', rI + 'ino'])
      se('congiuntivoImperfetto', [r + 'assi', r + 'assi', r + 'asse', r + 'assimo', r + 'aste', r + 'assero'])
      se('imperativo', ['-', r + 'a', rI + 'i', rI + 'iamo', r + 'ate', rI + 'ino'])
      uno('gerundio', r + 'ando')
      uno('participio', r + 'ato', r + 'ata', r + 'ati', r + 'ate')
    } else {
      const t = c === 'ere' ? 'e' : 'i'
      // i verbi in -ire con -isc- (finire → finisco) hanno anche quelle forme
      const isc = c === 'ire'
      se('presente', [r + 'o', r + 'i', r + 'e', r + 'iamo', r + t + 'te', r + 'ono'])
      if (isc && !irr?.presente) sei('presente', [r + 'isco', r + 'isci', r + 'isce', '-', '-', r + 'iscono'])
      se('imperfetto', [r + t + 'vo', r + t + 'vi', r + t + 'va', r + t + 'vamo', r + t + 'vate', r + t + 'vano'])
      se(
        'remoto',
        c === 'ere'
          ? [r + 'ei/' + r + 'etti', r + 'esti', r + 'é/' + r + 'ette', r + 'emmo', r + 'este', r + 'erono/' + r + 'ettero']
          : [r + 'ii', r + 'isti', r + 'ì', r + 'immo', r + 'iste', r + 'irono']
      )
      const rF = LUNGHI[infinito] ? infinito.slice(0, -2) : r + t // fare → farò, temere → temerò
      se('futuro', [rF + 'rò', rF + 'rai', rF + 'rà', rF + 'remo', rF + 'rete', rF + 'ranno'])
      se('condizionale', [rF + 'rei', rF + 'resti', rF + 'rebbe', rF + 'remmo', rF + 'reste', rF + 'rebbero'])
      se('congiuntivo', [r + 'a', r + 'a', r + 'a', r + 'iamo', r + 'iate', r + 'ano'])
      if (isc && !irr?.congiuntivo) sei('congiuntivo', [r + 'isca', r + 'isca', r + 'isca', '-', '-', r + 'iscano'])
      se('congiuntivoImperfetto', [r + t + 'ssi', r + t + 'ssi', r + t + 'sse', r + t + 'ssimo', r + t + 'ste', r + t + 'ssero'])
      se('imperativo', ['-', r + 'i', r + 'a', r + 'iamo', r + t + 'te', r + 'ano'])
      if (isc && !irr?.imperativo) sei('imperativo', ['-', r + 'isci', r + 'isca', '-', '-', r + 'iscano'])
      uno('gerundio', r + 'endo')
      if (c === 'ere') uno('participio', r + 'uto', r + 'uta', r + 'uti', r + 'ute')
      else uno('participio', r + 'ito', r + 'ita', r + 'iti', r + 'ite')
    }
  }
  cache.set(infinito, out)
  return out
}

/**
 * Per le forme irregolari che il paradigma non conosce (presi, scrisse, nacquero, scritto…): si guarda la fine.
 * Solo tempi sicuri: passato remoto e participio.
 */
function dallaFine(forma: string, infinito: string): Analisi[] {
  if (forma[0] !== infinito[0]) return []
  if (/ero$/.test(forma)) return [{ tempo: 'remoto', persona: 5 }]
  if (/(tt|ss|st|rs|s|t)[oa]$/.test(forma)) return [{ tempo: 'participio' }]
  if (/(ss|s|nn|pp|bb|ll|dd|vv|cqu|bb)i$/.test(forma)) return [{ tempo: 'remoto', persona: 0 }]
  if (/(ss|s|nn|pp|bb|ll|dd|vv|cqu)e$/.test(forma)) return [{ tempo: 'remoto', persona: 2 }]
  if (/(tt|ss|st|rs|s|t)[ie]$/.test(forma)) return [{ tempo: 'participio' }]
  return []
}

/** Tempo e persona di una forma del verbo (dalla più probabile). Vuoto se non si riconosce. */
export function analizzaVerbo(forma: string, infinito: string): Analisi[] {
  const f = forma.toLowerCase()
  return paradigma(infinito).get(f) ?? dallaFine(f, infinito)
}

/** I pronomi soggetto: decidono la persona quando la forma è ambigua («io sono» / «loro sono»). */
export const PRONOMI_SOGGETTO: Record<string, number> = {
  io: 0,
  tu: 1,
  lui: 2,
  lei: 2,
  egli: 2,
  ella: 2,
  esso: 2,
  essa: 2,
  noi: 3,
  voi: 4,
  loro: 5,
  essi: 5,
  esse: 5
}

/** Una coniugazione della lingua inventata: per un tempo, come inizia e finisce la parola a ogni persona. */
export interface Coniugazione {
  tempo: Tempo
  /** Sei righe (io…loro) per i tempi con le persone, una sola per infinito, gerundio, participio. */
  persone: { inizio?: string; fine?: string }[]
}

/**
 * Inizio e fine da mettere a una forma, secondo le coniugazioni della lingua. `prima`: la parola italiana
 * soggetto (anche qualche parola prima), se è un pronome sceglie la persona; «plurale» viene dal participio dopo. null se la forma non ha una coniugazione definita.
 */
export function coniugazioneDi(
  coniugazioni: Coniugazione[],
  forma: string,
  infinito: string,
  prima?: string,
  plurale?: boolean
): { tempo: Tempo; persona?: number; inizio: string; fine: string } | null {
  if (!coniugazioni.length) return null
  let analisi = analizzaVerbo(forma, infinito)
  const pron = prima ? PRONOMI_SOGGETTO[prima.toLowerCase()] : undefined
  if (pron !== undefined) {
    const giuste = analisi.filter((a) => a.persona === pron)
    if (giuste.length) analisi = giuste
  } else if (plurale !== undefined) {
    // senza pronome: il participio dopo dice se è singolare o plurale («sono andati» = loro)
    const giuste = analisi.filter((a) => a.persona === undefined || a.persona >= 3 === plurale)
    if (giuste.length) analisi = giuste
  }
  for (const a of analisi) {
    const c = coniugazioni.find((x) => x.tempo === a.tempo)
    if (!c) continue
    const riga = c.persone[a.persona ?? 0] ?? {}
    const inizio = riga.inizio?.trim() ?? ''
    const fine = riga.fine?.trim() ?? ''
    if (!inizio && !fine) continue
    return { ...a, inizio, fine }
  }
  return null
}
