# Book Of Lore

Archivio per il worldbuilding e la scrittura: schede di personaggi, luoghi, capitoli, razze,
lingue, eventi… salvate come normali file **Markdown** compatibili con Obsidian.

- Un mondo è una cartella di file `.md`: niente database nascosti, si può aprire anche con Obsidian.
- Campi delle schede nel frontmatter YAML, collegamenti `[[Nome]]` nel testo e nei campi.
- Rinominare una scheda aggiorna tutti i collegamenti che la raggiungono.
- Relazioni salvate da un solo lato; l'altro lato le mostra calcolate (es. "Figli", "Abitanti").
- Importazione dei dati di Fantasia Archive (cartella esportata con i file `.txt`).
- Ricerca in titoli, altri nomi, campi e testo, senza badare ad accenti e maiuscole (Ctrl+Spazio).
- Scrivendo `[[` compare l'elenco delle schede da collegare; `[[Nome completo|Nome]]` mostra solo il nome abbreviato. Backspace subito dopo un collegamento lo riapre per modificarlo.
- Pannello "Collegamenti": relazioni inverse e "Citato in" con la frase in cui la scheda è nominata.
- Schede e cartelle si spostano trascinandole nell'elenco; i collegamenti restano validi.
- Linea del tempo (Ctrl+L o ⏳): le date di tutte le schede (ogni tipo ha le sue: nascita e morte, origine ed estinzione delle razze, fondazione e caduta, invenzione e abbandono…), ordinati per era e anno, con le durate. Le date si correggono direttamente lì: clic sulla data, Invio salva nella scheda. Ere e mesi si scrivono direttamente nella linea del tempo (clic su nome, anni, mesi; «+ mese», «+ Aggiungi un'era»); ogni era può avere i suoi mesi. Il calendario sta in `.bookoflore/calendario.json`.
- Le date si scrivono liberamente («Anno 1441, Era 4», «12 Gero 1441 Era 4», «1441 E4»); sotto il campo si vede come sono state capite, e l'età alla morte.
- **Manoscritto** (Ctrl+M o 📖): i libri del mondo si scrivono in `Manoscritto/<Libro>/<Atto>/<Capitolo>/<Scena>.md`
  (gli atti sono facoltativi). Nell'elenco a sinistra le schede «Mondo» e «Manoscritto». Panoramica con parole
  e stato (bozza, rivista, finita) per ramo, nuovi libri/atti/capitoli/scene, ordine con ↑↓; nell'elenco si trascinano
  per riordinarli o spostarli (o tasto destro › «Sposta in…»).
  Sinossi e appunti stanno in Mondo › **Libri** (`Libri/<Libro>/<Atto>/<Capitolo>/`): una parte del manoscritto e una scheda
  di Libri con lo stesso nome sono associate. «Sinossi e appunti» dal manoscritto apre (o crea) la scheda in Mondo;
  dal tasto destro su un capitolo in Mondo «Genera capitolo nel manoscritto» crea libro, atto e capitolo che mancano.
  Pagina di scrittura a colonna centrale (carattere da libro o da macchina da scrivere, A−/A+, schermo intero) con
  barra in basso: parole e caratteri, stato, timer, parole di oggi con l'obiettivo e 🔥 giorni di fila.
  «Importa manoscritto…» porta dentro un file Word (.docx), Markdown o testo come nuovo libro: capitoli dai titoli o dalle righe «Capitolo…»,
  scene da `***`. Obiettivo, timer e giorni stanno in `.bookoflore/scrittura.json`.
- **Esporta in Word o PDF** (tasto destro su libro, atto, capitolo o scena; «⤓ Esporta» nella panoramica): frontespizio con
  titolo e autore, ogni capitolo su pagina nuova, scene separate da «* * *» (o con i loro titoli), numeri di pagina.
  Sul PC si sceglie dove salvare (proposta: `Esportazioni/` nel mondo), sul telefono va in `Esportazioni/` su OneDrive.
  Il .docx si reimporta con gli stessi capitoli e scene (il frontespizio viene saltato).
  Impaginazione uguale per Word e PDF: carattere (Garamond o Times New Roman), dimensione, interlinea, rientro, spazio tra
  paragrafi, allineamento, inizio capitolo (pagina nuova, titolo a un terzo, titolo da solo su una pagina), A4 o A5, margini,
  numeri di pagina (in basso, o in alto «Cognome / Titolo / pagina»). Preimpostazioni: **Libro** e **Per editor**
  (formato standard del manoscritto: Times New Roman 12, interlinea doppia, margini 2,5 cm, rientro 1,25 cm, a sinistra,
  capitoli a un terzo di pagina, frontespizio con recapiti e «circa N parole · N cartelle»).
- **Esportazione automatica** (solo PC): nella finestra Esporta di un libro, «Tieni aggiornato da solo mentre scrivo».
  Il .docx e/o il PDF si riscrivono nella cartella scelta (predefinita `Esportazioni/` nel mondo) mezzo minuto dopo che si
  smette di scrivere, con le stesse scelte di impaginazione; anche per le modifiche arrivate dal telefono. Se il file è aperto
  in Word riprova dopo un minuto. Scelte in `.bookoflore/esportazione-auto.json`.
- **Versioni delle scene** (🕘 nella barra di scrittura): si fanno da sole (il testo com'era all'apertura, alla prima
  modifica, poi una ogni 10 minuti di scrittura) o a mano con un nome. Si vedono, si confrontano parola per parola con il
  testo attuale e si ripristinano (il testo di prima resta tra le versioni). Stanno in `.bookoflore/versioni/<id della scena>/`,
  così seguono la scena se la rinomini o la sposti; le vecchie si sfoltiscono (le ultime 30, poi una al giorno per un mese,
  poi una a settimana; quelle con un nome restano sempre).
- **Aiuti mentre scrivi** (come Word; Opzioni › Manoscritto › **Editor di testo**, ognuno si spegne):
  maiuscola dopo `.` `!` `?` e a inizio paragrafo (anche É, È; non dopo «Sig.», «ecc.», iniziali, numeri), `E'` → `È`,
  correzione degli errori comuni (perchè → perché, pò → po', qual'è → qual è, un'altro → un altro…) più un elenco
  personale «sbagliata → giusta», apostrofo tipografico ’, `...` → …, `--` → —, `<<` `>>` → « ».
  Virgolette: scrivendo `"` escono «caporali», “alte” o "dritte", come scelto. Errori di battitura evidenti corretti
  col dizionario (Coem → Come, sarrebbe → sarebbe, dier → dire; i nomi in maiuscolo a metà frase non si toccano).
  Backspace subito dopo annulla la correzione.
- **Controllo ortografico** con dizionario italiano incluso (Hunspell, lo stesso di LibreOffice), uguale su PC e telefono:
  in rosso le parole sbagliate, in blu le forme da correggere (in oltre → inoltre, c'è l'ho → ce l'ho, «il il»).
  Tasto destro (sul telefono tocco lungo): suggerimenti, «Aggiungi al dizionario» (vale per il mondo:
  `.bookoflore/dizionario.json`), «Ignora». I nomi del Mondo non sono mai errori, anche al plurale.
- **Dizionario**: seleziona una parola o una frase (o tasto destro su una parola) › «📖 Dizionario»: a destra si apre
  un pannello con sinonimi (thesaurus incluso, anche senza internet), significati, altri sinonimi, contrari e parole
  collegate dal Wikizionario, e per le frasi le parole il cui significato le contiene («colore dell'oro» → aurato).
  Clic su una parola: va nel testo al posto della selezione (si può provarne una dopo l'altra, o rimettere quella di
  prima); «›» la cerca a sua volta.
- **Tic di scrittura**: parole, espressioni, gesti (sospirò, annuì, scosse la testa), verbi filtro (si accorse, vide che),
  inizi di frase e punteggiatura che tornano troppo spesso in tutto il libro, evidenziati nel testo. Ricerca automatica
  (confronto con l'italiano comune e/o coi propri testi, categorie come filtri, sensibilità) oppure una lista personale
  (Opzioni › Manoscritto › Correzioni › Ricerca tic; «sospir*» vale per tutte le forme). Si accendono dal menu ☰ dell'editor;
  colori e stile in Correzioni. Tasto destro su libro, capitolo o scena › «🔎 Rapporto tic di scrittura»: elenco dei tic con
  quante volte e dove; un clic apre la scena col tic selezionato, 📖 cerca alternative nel Dizionario.
- **Nomi del Mondo nel manoscritto**: personaggi, luoghi, razze… scritti nel testo (titoli e altri nomi delle schede,
  anche al plurale: «passotti» per la scheda Passotto; nome o cognome da soli con la maiuscola: «Finn» per Finn Morrow;
  altri modi di chiamarli si aggiungono in «Altri nomi ed epiteti» della scheda) prendono il colore del loro tipo. In Opzioni › Editor di testo si sceglie se distinguere le maiuscole
  («Rosa» sì, «una rosa» no) o no («manipolatrici» per Manipolatrici). I colori si scelgono in Opzioni ›
  Editor di testo. Ctrl+clic apre la scheda, tasto destro › «Trasforma in collegamento».
- **Crea nel Mondo dal testo**: seleziona una parola o una frase, tasto destro › «Crea nel Mondo» › categoria
  (personaggio, luogo, oggetto…). Nasce la scheda e il testo diventa un collegamento; se la scheda esiste già, viene solo collegata.
- Aspetto da libro rilegato: cornice in cuoio scuro, schede come pagine avorio; caratteri Cormorant Garamond ed EB Garamond (OFL). Si adatta alle finestre strette.

## Scaricare

- **Versioni pubblicate:** pagina [Releases](https://github.com/TerenceU/Book-of-lore/releases): `Book-Of-Lore-Setup-….exe` (installa) o `Book-Of-Lore-…-portatile.exe` (si avvia e basta).
- **Ultima build:** scheda [Actions](https://github.com/TerenceU/Book-of-lore/actions) → l'esecuzione più recente → *Artifacts* → `book-of-lore-windows`.
- Gli exe non sono firmati: Windows può mostrare «PC protetto», si va avanti con *Ulteriori informazioni → Esegui comunque*.
- **Versioni:** ogni push su `main` pubblica da sola una Release nuova (es. `0.1.27`: l'ultimo numero è quello dell'esecuzione).
  Per un salto grosso cambiare `version` in `package.json` (es. `0.2.0`).
- **Android:** stesso posto, file `Book-Of-Lore-….apk` (artifact `book-of-lore-android`). Si installa aprendolo dal telefono
  (bisogna permettere l'installazione da quella app, es. Chrome o File).

### Aggiornamenti automatici

Partono dalle Release, cioè da ogni push su `main` che passa i test.

- **PC (exe installato):** controlla all'avvio e ogni 6 ore, scarica da solo e installa alla chiusura. Il portatile no.
- **Telefono:** se cambia solo l'interfaccia la scarica da solo e la usa al riavvio successivo.
  Se serve un APK nuovo chiede e apre il download.
- Quando cambia la parte nativa (cartella `android/` o plugin Capacitor) alzare `bookOfLore.nativeLevel` in `package.json`:
  così il telefono sa che deve installare l'APK nuovo.

## Telefono e OneDrive

Sul telefono i mondi stanno su **OneDrive**: si collega l'account Microsoft e si sceglie la cartella del mondo.
Sul PC basta tenere la stessa cartella dentro OneDrive: Windows la sincronizza da solo, l'app per PC la usa come
una cartella qualsiasi. Il telefono chiede a OneDrive le novità ogni 20 secondi e quando torna in primo piano.

- Senza rete il telefono apre l'ultima copia scaricata; i salvataggi però hanno bisogno della rete.
- Se la stessa scheda viene cambiata sul PC e sul telefono insieme, la versione del telefono finisce in
  «Nome (conflitto telefono).md»: niente va perso.
- Eliminare dal telefono manda nel cestino di OneDrive (si recupera dal sito).

Preparazione (una volta sola):

1. **App Microsoft** — [portale Azure](https://portal.azure.com) → *Registrazioni app* → *Nuova registrazione*:
   nome `Book Of Lore`; account «in qualsiasi directory organizzativa e account Microsoft personali»;
   URI di reindirizzamento, piattaforma «Client pubblico/nativo (dispositivi mobili e desktop)»:
   `io.github.terenceu.bookoflore://auth`. Poi *Autorizzazioni API* → Microsoft Graph → delegate:
   `Files.ReadWrite`, `User.Read`, `offline_access`. L'«ID applicazione (client)» va in
   `src/renderer/src/mobile/config.ts` (oppure nella variabile `ONEDRIVE_CLIENT_ID` delle Actions).
2. **Firma dell'APK** (facoltativa ma consigliata: senza, ogni aggiornamento chiede di disinstallare) —
   GitHub → *Settings → Secrets and variables → Actions*: secret `ANDROID_KEYSTORE_BASE64` e
   `ANDROID_KEYSTORE_PASSWORD`. La chiave non va mai nel repo.

Sviluppo dell'app Android: `npm run build:mobile` prepara `android/`, poi si apre con Android Studio.

## Tasti

| Tasti | Azione |
|---|---|
| Ctrl+Spazio / Ctrl+Maiusc+F | cerca |
| Ctrl+M | manoscritto |
| Ctrl+L | linea del tempo |
| F6 / Maiusc+F6 | passa tra elenco, schede aperte, testo e campi |
| Ctrl+T | dall'elenco al testo e ritorno |
| Frecce | si muovono nell'elenco (destra/sinistra aprono e chiudono) e tra le schede aperte |
| Ctrl+Tab / Ctrl+W | scheda successiva / chiudi scheda |
| Ctrl+clic | apre in una nuova scheda |
| Ctrl+. | menu del tasto destro dove sei (nel testo: al cursore, con correzioni e «Crea nel Mondo»); frecce, → ← per i sottomenu, Invio, Esc torna indietro |

Il formato dei file è descritto in [docs/FORMATO.md](docs/FORMATO.md).

## Prossimi passi

Una fase per volta, ognuna in una chat nuova. Ogni fase finisce con test, Release e prova dell'utente.

**Scrittura del libro** (Book Of Lore come posto principale dove si scrive):

4. ~~Modalità manoscritto~~ fatta (vedi sopra).
5. ~~DOCX dentro e fuori~~ fatta (vedi sopra). Il vecchio `.doc` non si legge: va salvato come `.docx` da Word.
6. ~~PDF stile Word~~ fatta (vedi sopra).
7. ~~Esportazione automatica e versioni~~ fatta (vedi sopra).

**Mondo:**

8. Mappe di [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) incorporate,
   con importazione del file `.map`.
9. Stemmi con [Armoria](https://github.com/Azgaar/armoria).
10. **Mondo e manoscritto più collegati.** Gli elementi del mondo (personaggi, luoghi, oggetti…) a portata di mano
    mentre si scrive, e dal mondo si vede dove compaiono nel manoscritto.
11. **Mondo e linea del tempo.** Trascinare gli elementi del mondo direttamente nella linea del tempo
    per creare o collegare eventi.

**Note dell'autore (2026-12-11)** — prove sempre nel mondo `vault-prova-new`:

12. ~~**Crea nel Mondo con sottocartella.**~~ fatta. Tasto destro su parole selezionate › «Crea nel Mondo»: scegliere anche
    la sottocartella del tipo.
13. ~~**Elemento del Mondo nel punto del cursore.**~~ fatta: tasto destro sull'elenco del Mondo › «Inserisci nel testo». Tasto destro su un elemento del Mondo › inserirlo dove sta il cursore,
    scegliendo anche quale proprietà inserire (es. la data di nascita).
14. ~~**Libri lato Mondo più guidati.**~~ fatta (campo `livello` nella scheda). Sotto «Libri» al primo livello si crea un *libro*; al livello sotto si sceglie
    *atto* o *capitolo*; sotto un atto, *capitolo*. Sotto il capitolo le schede non toccano il manoscritto,
    i livelli sopra sì (niente capitoli dentro capitoli).
15. ~~**Revisioni delle scene.**~~ fatta (campi `scena`, `passo`, `revisione`). Passando da bozza a revisione il testo viene salvato a parte come prima versione;
    ogni revisione nuova ha il suo file. Nomi automatici: `[nome]-bozza`, `[nome]-rev1`, `rev2`…, `[nome]-fin`.
    PDF e Word esportano solo l'ultima versione; nella finestra Esporta un albero con caselle per scegliere i file
    (una sola versione per scena).
16. ~~**Parole speciali.**~~ fatta (Lingua › Come funziona; i vecchi prefissi si convertono da soli). I prefissi diventano un elenco di parole speciali: prefissi, suffissi, parole sempre legate a
    un'altra (scelta tra quelle del dizionario), parole che legano la precedente e la successiva, parti che cambiano
    in base all'articolo (menu con gli articoli creati e il loro effetto sulle parole vicine).
17. ~~**Altre lingue:** russo, ucraino e polacco, se si trovano i dizionari.~~ fatta: lingue di partenza pronte (Wiktionary e plWordNet tramite Open Multilingual Wordnet; script `scripts/vocabolario-slavo.mjs`).
18. **Lingue più semplici: il viaggio della parola.** Il motore delle lingue va reso leggibile: si deve vedere da dove parte una parola e come diventa quella finale. Step:
    - ~~**18a. Il motore racconta.**~~ fatta (src/shared/lingue/viaggio.ts: `viaggioVoce`, `motore.viaggio`, `Pezzo.viaggio` del traduttore). Ogni parola nata e ogni parola tradotta ha il suo *viaggio* a tappe, come dati (non più solo il testo «origine»): parole vere di partenza → come si riscrivono (passo per passo) → pezzi presi da ognuna → unione dei pezzi (vocale d'appoggio, separatore, lettere doppie) → taglio → regole sulla parola finale → parola del dizionario. In traduzione: parola italiana → forma riconosciuta (coniugata, plurale, dedotta) → voce del dizionario → desinenze del verbo → parole speciali attaccate → regole sull'unione → testo. Si ricalcola dalle fonti salvate; test: il viaggio dà sempre la stessa parola del motore.
    - ~~**18b. Il disegno del viaggio.**~~ fatta (src/renderer/src/ui/lingue/ViaggioParola.tsx; si vede in app dal 18c). Un componente unico che mostra le tappe (le lingue che convergono, le lettere prese e quelle scartate, cosa cambia a ogni tappa), da usare in Come funziona, Traduci e Dizionario.
    - ~~**18c. Dizionario.**~~ fatta (LinguaDizionario.tsx: ViaggioRiga, SceltaLingue/Unione/Taglio; fusione.ts: `componi`, `Voce.scelta`). Freccetta ▸ su ogni riga: si apre il viaggio di quella parola in orizzontale (si vede solo la parola che cambia); un clic su una tappa apre un pannellino col perché e cosa cambiare **per quella parola sola**: lingue, lettere da prendere (clic o sillabe), come unire, lettere da togliere. Le scelte si salvano nella voce («fatta a mano»); «Torna automatica», alternative e «rifai» lì dentro.
    - ~~**18d. Traduci.**~~ fatta (LinguaView.tsx: ViaggioTradotto, NascitaVoce). Clic su una parola tradotta → il suo viaggio dentro la frase (italiano → voce del dizionario → coniugazione, articoli, parole speciali attaccate → parola finale); nella tappa «Dal dizionario» si vede anche come è nata la parola e la si apre nel dizionario. «Viaggio di tutta la frase» li mostra tutti, parola per parola. Verso l'italiano il clic apre ancora il dizionario.
    - ~~**18e. La finestra «Come si traduce».**~~ fatta (ComeSiTraduce.tsx: `provaFrase`; il pulsante ⇢ fra i due riquadri). Le impostazioni sono quelle di Come funziona, su una copia della lingua; le parole fatte a mano restano come sono. Il viaggio della frase è un riquadro solo (`ViaggioFrase`): una colonna per parola, dall’italiano con le parole attaccate alla parola scritta, comprese le parole che spariscono (`Traduzione.tolte`). Clic nello spazio tra i due riquadri di Traduci: si apre una finestra con il viaggio di tutta la frase e le impostazioni che la toccano (lingue, pezzi, unione, parole speciali, coniugazioni, parola finale). Cambiandole si vede subito il risultato; «Applica» salva le impostazioni e rifà nel dizionario le parole della frase, dopo un'anteprima.
    - ~~**18f. Come funziona a passi.**~~ fatta (LinguaRegole.tsx: `PASSI`, `BarraProva`, `nascitaDiProva`; PassoOrigine.tsx, PassoRiscrittura.tsx, origine.ts). Le lingue manuali hanno solo i passi 6 e 7. In cima a ogni passo, ferma: parola o frase di prova → freccia (porta al passo dopo) → come diventa, con il viaggio a richiesta. Passo 1: le lingue a card (un clic le sceglie, sopra Inizio · Metà · Fine, con più lingue nello stesso ruolo la percentuale); sotto, i gruppi di parole con lingue diverse, cercati con una parola qualsiasi o per nome. Passo 2: le card delle lingue scelte, che si aprono in una finestra con tutte le loro impostazioni. Barra in cima a passi (parziali.ts): sopra la parola o frase di partenza, sotto com era dopo il passo prima → com è dopo questo; andando avanti il risultato scorre a sinistra. Passo 3 (PassoPezzi.tsx, `Fusione.prese`): una card per lingua; per ogni suo ruolo da dove prendere il pezzo (inizio, centro, fine), lettere o sillabe, quante e da quale partire, con la parola di prova e il pezzo in evidenza; mischia per lingua. Le vecchie impostazioni generali (sillabe, lettere minime e massime, inversione, ruoli rigidi) non si vedono più: valgono ancora per le lingue senza prese loro. Nella finestra «Come si traduce» gli stessi passi, senza la prova accanto. Rifatto come percorso con le stesse tappe del viaggio: 1 da dove vengono le parole, 2 come si riscrivono, 3 quali pezzi prendere, 4 come si uniscono, 5 lunghezza e parole vietate, 6 parola finale, 7 il traduttore (parole speciali, articoli, coniugazioni). A ogni passo poche scelte in vista e le altre sotto «Avanzate»; accanto una parola o frase di prova che mostra il suo viaggio e si aggiorna mentre si cambia qualcosa. Fonti e licenze diventano un collegamento.
    - **18g. Pulizia.** Via le vecchie schermate, stili comuni, test e scorciatoie aggiornati.

## Sviluppo

Serve Node.js 22 o più recente.

```
npm install
npm run dev        # avvia l'app
npm test           # test
npm run typecheck  # controllo dei tipi
npm run dist       # installatore Windows
```

Prova dell'importazione sui dati veri (non modifica la sorgente):

```
FA_EXPORT=cartella-con-i-txt FA_OUT=cartella-di-prova npx vitest run src/shared/faImport.data.test.ts
```

## Licenza

MIT. Azgaar's Fantasy Map Generator e Armoria, quando saranno incorporati, sono anch'essi sotto licenza MIT
(© Azgaar).
Il dizionario italiano (`src/renderer/src/spell/dict`, da [dictionary-it](https://github.com/wooorm/dictionaries)) è GPL-3.0
e resta un file a parte; Hunspell in WebAssembly (`src/renderer/src/spell/vendor`) è preso da [hunspell-asm](https://github.com/kwonoj/hunspell-asm) (MIT;
Hunspell: MPL 1.1 / GPL 2 / LGPL 2.1).
Il dizionario dei sinonimi (`src/renderer/src/spell/thes`, thesaurus italiano di LibreOffice, © Daniela Volta, LibreItalia e altri)
è GPL-3.0 e resta un file a parte. Le voci del Wikizionario si leggono in rete (testi CC BY-SA).
La lista di frequenze dell'italiano (`src/renderer/src/spell/freq`, ridotta da [FrequencyWords](https://github.com/hermitdave/FrequencyWords),
© Hermit Dave, dai sottotitoli di OpenSubtitles) è CC BY-SA 4.0 e resta un file a parte.
