// Tipi di scheda e campi. È l'unico posto in cui si definisce "che cosa" contiene un mondo:
// l'interfaccia, l'importazione da Fantasia Archive e i controlli leggono tutti da qui.

export type FieldKind =
  | 'text'
  | 'number'
  | 'date'
  | 'select'
  | 'multi'
  | 'list'
  | 'bool'
  | 'relation'

export interface FieldDef {
  key: string
  label: string
  kind: FieldKind
  /** Valori proposti per select/multi (si può sempre scrivere altro). */
  options?: string[]
  /** Per le relazioni: tipo di scheda collegato. */
  target?: string
  /** Relazione a un solo valore. */
  single?: boolean
  /** Etichetta mostrata sulla scheda collegata (relazione inversa, calcolata). */
  inverse?: string
  /** Campi FA dello stesso documento che finiscono qui. */
  fa?: string[]
  /** Campi FA del documento collegato ("tipo.campo") che puntano a questo: vengono fusi qui. */
  faFrom?: string[]
}

export interface TypeDef {
  id: string
  /** Cartella di primo livello. */
  folder: string
  /** Nomi vecchi della cartella, ancora riconosciuti. */
  legacyFolders?: string[]
  singular: string
  plural: string
  icon: string
  /** Tipo di Fantasia Archive corrispondente. */
  fa: string
  fields: FieldDef[]
  /** Titoli di sezione proposti quando si crea una scheda. */
  sections: string[]
}

/** Campi presenti in tutti i tipi, gestiti a parte dall'interfaccia. */
export const COMMON_FIELDS: FieldDef[] = [
  { key: 'aliases', label: 'Altri nomi ed epiteti', kind: 'list', fa: ['otherNames'] },
  { key: 'tags', label: 'Etichette', kind: 'list', fa: ['tags'] },
  { key: 'ordine', label: 'Ordine', kind: 'number', fa: ['order'] },
  { key: 'categoria', label: 'È una categoria', kind: 'bool', fa: ['categorySwitch'] },
  { key: 'finito', label: 'Finito', kind: 'bool', fa: ['finishedSwitch'] },
  { key: 'minore', label: 'Minore', kind: 'bool', fa: ['minorSwitch'] },
  { key: 'morto', label: 'Morto / scomparso / distrutto', kind: 'bool', fa: ['deadSwitch'] },
  { key: 'colore', label: 'Colore del testo', kind: 'text', fa: ['documentColor'] },
  { key: 'sfondo', label: 'Colore di sfondo', kind: 'text', fa: ['documentBackgroundColor'] }
]

/** Chiavi gestite dall'app che non sono campi da mostrare nel modulo. */
export const SYSTEM_KEYS = ['id', 'tipo', 'titolo', 'era']

const rel = (
  key: string,
  label: string,
  target: string,
  inverse: string,
  fa: string[] = [],
  faFrom: string[] = [],
  single = false
): FieldDef => ({ key, label, kind: 'relation', target, inverse, fa, faFrom, single })

const LANGUAGES = (faFrom: string, fa = 'localLanguages'): FieldDef =>
  rel('lingue', 'Lingue', 'lingue', 'Parlata da', [fa], [faFrom])

export const TYPES: TypeDef[] = [
  {
    // sinossi e appunti dei libri (il testo sta nel Manoscritto): Libri/<Libro>/<Atto>/<Capitolo>/
    id: 'capitoli',
    folder: 'Libri',
    legacyFolders: ['Capitoli'],
    singular: 'Capitolo',
    plural: 'Libri',
    icon: '📚',
    fa: 'chapters',
    fields: [],
    sections: []
  },
  {
    id: 'personaggi',
    folder: 'Personaggi',
    singular: 'Personaggio',
    plural: 'Personaggi',
    icon: '🧝',
    fa: 'characters',
    fields: [
      { key: 'titoli', label: 'Titoli', kind: 'list', fa: ['titles'] },
      {
        key: 'sesso',
        label: 'Sesso',
        kind: 'select',
        options: ['Maschio', 'Femmina', 'Altro', 'Nessuno'],
        fa: ['sex']
      },
      { key: 'eta', label: 'Età', kind: 'text', fa: ['age'] },
      { key: 'altezza', label: 'Altezza', kind: 'text', fa: ['height'] },
      { key: 'peso', label: 'Peso', kind: 'text', fa: ['weight'] },
      { key: 'nascita', label: 'Nascita', kind: 'date', fa: ['birthDate'] },
      { key: 'morte', label: 'Morte', kind: 'date', fa: ['deathDate'] },
      { key: 'etnia', label: 'Etnia', kind: 'text', fa: ['ethnicity'] },
      { key: 'potere', label: 'Livello di potere', kind: 'text', fa: ['powerLevel'] },
      { key: 'tratti', label: 'Tratti e caratteristiche', kind: 'multi', fa: ['personalityTraits'] },
      rel('razze', 'Specie / razze', 'razze', 'Personaggi', ['pairedRace'], ['races.pairedCharacter']),
      rel('professioni', 'Professioni / classi', 'professioni', 'Personaggi', ['pairedProfession'], [
        'professions.pairedCharacter'
      ]),
      rel('residenza', 'Luogo di residenza', 'luoghi', 'Abitanti', ['pairedCurrentLocationNew'], [
        'locations.pairedCurrentCharactersNew'
      ]),
      rel('origine', 'Luogo di origine', 'luoghi', 'Originari del luogo', ['pairedOriginLocationNew'], [
        'locations.pairedOriginCharactersNew'
      ]),
      rel('luogo_morte', 'Luogo di morte', 'luoghi', 'Morti in questo luogo', ['pairedDemiseLocationNew'], [
        'locations.pairedDemiseCharactersNew'
      ]),
      rel('genitori', 'Genitori', 'personaggi', 'Figli', ['parentsOfCharacter'], ['characters.childOfCharacter']),
      rel('magie', 'Magie conosciute', 'magia', 'Praticata da', ['knownMagic']),
      rel('tecnologie', 'Scienze conosciute', 'tecnologie', 'Conosciuta da', ['knownTech']),
      rel('abilita', 'Abilità', 'abilita', 'Posseduta da', ['knownSkills']),
      rel('oggetti', 'Oggetti posseduti', 'oggetti', 'Posseduto da', ['possessedItems']),
      rel('condizioni', 'Condizioni', 'condizioni', 'Personaggi colpiti', [
        'pairedConditionsPositive',
        'pairedConditionsNegative',
        'pairedConditionsOther'
      ])
    ],
    sections: ['Personalità', 'Storia']
  },
  {
    id: 'luoghi',
    folder: 'Luoghi',
    singular: 'Luogo',
    plural: 'Luoghi',
    icon: '🏰',
    fa: 'locations',
    fields: [
      {
        key: 'tipo_luogo',
        label: 'Tipo di luogo',
        kind: 'select',
        options: [
          'Universo',
          'Mondo',
          'Continente',
          'Regione',
          'Regno',
          'Città',
          'Villaggio',
          'Edificio',
          'Montagna',
          'Fiume',
          'Lago',
          'Mare',
          'Foresta',
          'Altro'
        ],
        fa: ['locationType']
      },
      { key: 'popolazione', label: 'Popolazione', kind: 'text', fa: ['population'] },
      { key: 'dimensione', label: 'Dimensione', kind: 'text', fa: ['size'] },
      { key: 'fondazione', label: 'Fondazione', kind: 'date', fa: ['creationTime'] },
      { key: 'fine', label: 'Fine', kind: 'date', fa: ['endTIme'] },
      rel('valute', 'Valute locali', 'valute', 'Usata in', ['pairedCurrencies'], ['currencies.pairedLocations']),
      rel('lingue', 'Lingue locali', 'lingue', 'Parlata in', ['pairedLanguages'], ['languages.pairedLocations']),
      rel('risorse', 'Risorse', 'risorse', 'Presente in', ['pairedResources'])
    ],
    sections: ['Geografia', 'Storia']
  },
  {
    id: 'razze',
    folder: 'Razze',
    singular: 'Specie / razza',
    plural: 'Specie e razze',
    icon: '🐉',
    fa: 'races',
    fields: [
      rel('correlate', 'Specie correlate', 'razze', 'Specie correlate', ['relatedRaces']),
      rel('evoluta_da', 'Evoluta da', 'razze', 'Evoluta in', ['evolvedFromRaces'], ['races.evolvedIntoRaces']),
      rel('habitat', 'Luoghi abitati', 'luoghi', 'Specie locali', ['pairedConnectedPlaces'], [
        'locations.pairedConnectedRaces'
      ]),
      LANGUAGES('languages.usedByRaces')
    ],
    sections: ['Aspetto', 'Società']
  },
  {
    id: 'lingue',
    folder: 'Lingue',
    singular: 'Lingua',
    plural: 'Lingue',
    icon: '🗣️',
    fa: 'languages',
    fields: [
      { key: 'parlanti', label: 'Numero di parlanti', kind: 'text', fa: ['speakerCount'] },
      rel('famiglia', 'Famiglia linguistica', 'lingue', 'Stessa famiglia', ['languageFamily']),
      rel('predecessori', 'Lingue da cui deriva', 'lingue', 'Lingue derivate', ['predecessorLanguages'], [
        'languages.followingLanguages'
      ])
    ],
    // le regole a parole (pronuncia, grammatica); il dizionario sta in .bookoflore/lingue
    sections: ['Regole', 'Tradizioni']
  },
  {
    id: 'eventi',
    folder: 'Eventi',
    singular: 'Evento',
    plural: 'Eventi',
    icon: '⏳',
    fa: 'events',
    fields: [
      { key: 'inizio', label: 'Inizio', kind: 'date', fa: ['startDate'] },
      { key: 'fine', label: 'Fine', kind: 'date', fa: ['endDate'] },
      {
        key: 'tipo_evento',
        label: "Tipo d'evento",
        kind: 'multi',
        options: ['Battaglia', 'Guerra', 'Nascita', 'Morte', 'Fondazione', 'Catastrofe', 'Scoperta', 'Altro'],
        fa: ['eventType']
      },
      { key: 'partecipanti', label: 'Numero di partecipanti', kind: 'number', fa: ['participants'] },
      rel('protagonisti', 'Protagonisti', 'personaggi', 'Eventi', ['pairedCharacter'], ['characters.pairedEvent']),
      rel('luoghi', 'Luoghi', 'luoghi', 'Eventi', ['pairedLocations'], ['locations.pairedEvent']),
      rel('oggetti', 'Oggetti', 'oggetti', 'Eventi', ['pairedItems'], ['items.pairedEvents']),
      rel('miti', 'Miti e leggende', 'miti', 'Eventi', ['pairedMyths'], ['myths.pairedEvents'])
    ],
    sections: ['Svolgimento', 'Conseguenze']
  },
  {
    id: 'organizzazioni',
    folder: 'Organizzazioni',
    singular: 'Organizzazione',
    plural: 'Organizzazioni',
    icon: '⚔️',
    fa: 'guilds',
    fields: [
      rel('sede', 'Sede', 'luoghi', 'Sede di', ['headquarters'], [], true),
      rel('luoghi', 'Luoghi', 'luoghi', 'Organizzazioni', ['connectedLocations'], ['locations.connectedOther']),
      LANGUAGES('languages.usedInOtherGroups')
    ],
    sections: []
  },
  {
    id: 'politica',
    folder: 'Politica',
    singular: 'Gruppo politico',
    plural: 'Ideologie e politica',
    icon: '⚖️',
    fa: 'politicalGroups',
    fields: [
      rel('sede', 'Sede', 'luoghi', 'Sede di', ['headquarters'], [], true),
      LANGUAGES('languages.usedInPoliticalGroups')
    ],
    sections: []
  },
  {
    id: 'religioni',
    folder: 'Religioni',
    singular: 'Religione',
    plural: 'Religioni e dottrine',
    icon: '☥',
    fa: 'religions',
    fields: [
      rel('sede', 'Sede', 'luoghi', 'Sede di', ['headquarters'], [], true),
      rel('luoghi', 'Luoghi', 'luoghi', 'Religioni', ['collectedLocations'], ['locations.connectedReligious']),
      LANGUAGES('languages.usedInReligiousGroups')
    ],
    sections: ['Dottrina', 'Riti']
  },
  {
    id: 'magia',
    folder: 'Magia',
    singular: 'Scuola di magia',
    plural: 'Magia',
    icon: '🔮',
    fa: 'magic',
    fields: [
      { key: 'membri_nome', label: 'Nome dei membri', kind: 'text', fa: ['followerName'] },
      { key: 'membri', label: 'Numero di membri', kind: 'text', fa: ['users'] },
      rel('sede', 'Sede', 'luoghi', 'Sede di', ['headquarters'], [], true),
      LANGUAGES('languages.usedInMagicalGroups')
    ],
    sections: []
  },
  {
    id: 'tecnologie',
    folder: 'Tecnologie',
    singular: 'Scienza / tecnologia',
    plural: 'Scienze e tecnologie',
    icon: '⚙️',
    fa: 'tech',
    fields: [
      rel('sede', 'Sede', 'luoghi', 'Sede di', ['headquarters'], [], true),
      LANGUAGES('languages.usedInTechGroups')
    ],
    sections: []
  },
  {
    id: 'professioni',
    folder: 'Professioni',
    singular: 'Professione',
    plural: 'Professioni e classi',
    icon: '🛠️',
    fa: 'professions',
    fields: [LANGUAGES('languages.pairedConnectedProfessions')],
    sections: []
  },
  {
    id: 'culture',
    folder: 'Culture',
    singular: 'Cultura',
    plural: 'Culture e arti',
    icon: '🏛️',
    fa: 'culture',
    fields: [],
    sections: []
  },
  {
    id: 'miti',
    folder: 'Miti',
    singular: 'Mito',
    plural: 'Miti e leggende',
    icon: '📖',
    fa: 'myths',
    fields: [
      rel('luoghi', 'Luoghi', 'luoghi', 'Miti e leggende', ['pairedConnectedLocations'], [
        'locations.pairedConnectedMyths'
      ])
    ],
    sections: []
  },
  {
    id: 'oggetti',
    folder: 'Oggetti',
    singular: 'Oggetto',
    plural: 'Oggetti',
    icon: '🗡️',
    fa: 'items',
    fields: [],
    sections: []
  },
  {
    id: 'valute',
    folder: 'Valute',
    singular: 'Valuta',
    plural: 'Valute',
    icon: '🪙',
    fa: 'currencies',
    fields: [],
    sections: []
  },
  {
    id: 'risorse',
    folder: 'Risorse',
    singular: 'Risorsa',
    plural: 'Risorse e materiali',
    icon: '💎',
    fa: 'resources',
    fields: [],
    sections: []
  },
  {
    id: 'abilita',
    folder: 'Abilità',
    singular: 'Abilità',
    plural: 'Abilità e incantesimi',
    icon: '✨',
    fa: 'skills',
    fields: [],
    sections: []
  },
  {
    id: 'condizioni',
    folder: 'Condizioni',
    singular: 'Condizione',
    plural: 'Condizioni e malattie',
    icon: '🧪',
    fa: 'conditions',
    fields: [],
    sections: []
  },
  {
    id: 'note',
    folder: 'Note',
    singular: 'Nota',
    plural: 'Note',
    icon: '🪶',
    fa: 'loreNotes',
    fields: [
      rel('personaggi', 'Personaggi', 'personaggi', 'Note', ['pairedConnectedCharacter'], [
        'characters.pairedConnectedNotes'
      ])
    ],
    sections: []
  }
]

export interface DatePair {
  start: string
  startLabel: string
  end: string
  endLabel: string
  /** Etichetta della voce quando c'è solo l'inizio (di solito uguale a startLabel). */
  single: string
}

const pair = (start: string, startLabel: string, end: string, endLabel: string, single = startLabel): DatePair => ({
  start,
  startLabel,
  end,
  endLabel,
  single
})

/** Quando comincia e quando finisce una scheda, con le parole adatte a ogni tipo. */
export const DATE_PAIRS: Record<string, DatePair> = {
  capitoli: pair('inizio', 'Inizio', 'fine', 'Fine'),
  personaggi: pair('nascita', 'Nascita', 'morte', 'Morte'),
  luoghi: pair('fondazione', 'Fondazione', 'fine', 'Fine'),
  razze: pair('origine', 'Origine', 'estinzione', 'Estinzione'),
  lingue: pair('nascita', 'Nascita', 'scomparsa', 'Scomparsa'),
  eventi: pair('inizio', 'Inizio', 'fine', 'Fine', 'Evento'),
  organizzazioni: pair('fondazione', 'Fondazione', 'scioglimento', 'Scioglimento'),
  politica: pair('fondazione', 'Fondazione', 'caduta', 'Caduta'),
  religioni: pair('fondazione', 'Fondazione', 'scomparsa', 'Scomparsa'),
  magia: pair('scoperta', 'Scoperta', 'scomparsa', 'Scomparsa'),
  tecnologie: pair('invenzione', 'Invenzione', 'abbandono', 'Abbandono'),
  professioni: pair('comparsa', 'Comparsa', 'scomparsa', 'Scomparsa'),
  culture: pair('nascita', 'Nascita', 'scomparsa', 'Scomparsa'),
  miti: pair('origine', 'Origine', 'oblio', 'Oblio'),
  oggetti: pair('creazione', 'Creazione', 'distruzione', 'Distruzione'),
  valute: pair('conio', 'Prima coniazione', 'ritiro', 'Ritiro'),
  risorse: pair('scoperta', 'Scoperta', 'esaurimento', 'Esaurimento'),
  abilita: pair('scoperta', 'Scoperta', 'perdita', 'Perdita'),
  condizioni: pair('comparsa', 'Comparsa', 'scomparsa', 'Scomparsa'),
  note: pair('data', 'Data', 'fine', 'Fine')
}

// ogni tipo ha i suoi due campi data, in cima al modulo (se non li ha già altrove)
for (const t of TYPES) {
  const d = DATE_PAIRS[t.id]
  if (!d) continue
  for (const [key, label] of [
    [d.end, d.endLabel],
    [d.start, d.startLabel]
  ])
    if (!t.fields.some((f) => f.key === key)) t.fields.unshift({ key, label, kind: 'date' })
}

export const TYPE_BY_ID = new Map(TYPES.map((t) => [t.id, t]))
export const TYPE_BY_FOLDER = new Map(
  TYPES.flatMap((t) => [t.folder, ...(t.legacyFolders ?? [])].map((f) => [f.toLowerCase(), t] as [string, TypeDef]))
)

/** Il tipo di una scheda: dal frontmatter, altrimenti dalla cartella di primo livello. */
export function typeOf(path: string, tipo: unknown): TypeDef | undefined {
  if (typeof tipo === 'string' && TYPE_BY_ID.has(tipo)) return TYPE_BY_ID.get(tipo)
  const top = path.split('/')[0]?.toLowerCase()
  return top ? TYPE_BY_FOLDER.get(top) : undefined
}

/** Tutti i campi (comuni + specifici) di un tipo. */
export function fieldsOf(type: TypeDef | undefined): FieldDef[] {
  return type ? [...type.fields, ...COMMON_FIELDS] : COMMON_FIELDS
}

/** Relazioni che puntano a un tipo, dal lato di chi le salva: servono per le inverse. */
export function incomingRelations(typeId: string): { from: TypeDef; field: FieldDef }[] {
  const out: { from: TypeDef; field: FieldDef }[] = []
  for (const t of TYPES)
    for (const f of t.fields) if (f.kind === 'relation' && f.target === typeId) out.push({ from: t, field: f })
  return out
}
