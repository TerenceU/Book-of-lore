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
- Aspetto da libro rilegato: cornice in cuoio scuro, schede come pagine avorio; caratteri Cormorant Garamond ed EB Garamond (OFL). Si adatta alle finestre strette.

## Scaricare

- **Versioni pubblicate:** pagina [Releases](https://github.com/TerenceU/Book-of-lore/releases): `Book-Of-Lore-Setup-….exe` (installa) o `Book-Of-Lore-…-portatile.exe` (si avvia e basta).
- **Ultima build:** scheda [Actions](https://github.com/TerenceU/Book-of-lore/actions) → l'esecuzione più recente → *Artifacts* → `book-of-lore-windows`.
- Gli exe non sono firmati: Windows può mostrare «PC protetto», si va avanti con *Ulteriori informazioni → Esegui comunque*.
- Per pubblicare una versione: `git tag v0.2.0` e `git push origin v0.2.0`.

## Tasti

| Tasti | Azione |
|---|---|
| Ctrl+Spazio / Ctrl+Maiusc+F | cerca |
| Ctrl+L | linea del tempo |
| F6 / Maiusc+F6 | passa tra elenco, schede aperte, testo e campi |
| Ctrl+T | dall'elenco al testo e ritorno |
| Frecce | si muovono nell'elenco (destra/sinistra aprono e chiudono) e tra le schede aperte |
| Ctrl+Tab / Ctrl+W | scheda successiva / chiudi scheda |
| Ctrl+clic | apre in una nuova scheda |

Il formato dei file è descritto in [docs/FORMATO.md](docs/FORMATO.md).

## Prossimi passi

1. Mappe di [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) incorporate,
   con importazione del file `.map`.
2. Stemmi con [Armoria](https://github.com/Azgaar/armoria).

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
