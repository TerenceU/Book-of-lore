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
- Tema pergamena, interfaccia che si adatta alle finestre strette.

## Tasti

| Tasti | Azione |
|---|---|
| Ctrl+Spazio / Ctrl+Maiusc+F | cerca |
| F6 / Maiusc+F6 | passa tra elenco, schede aperte, testo e campi |
| Ctrl+T | dall'elenco al testo e ritorno |
| Frecce | si muovono nell'elenco (destra/sinistra aprono e chiudono) e tra le schede aperte |
| Ctrl+Tab / Ctrl+W | scheda successiva / chiudi scheda |
| Ctrl+clic | apre in una nuova scheda |

Il formato dei file è descritto in [docs/FORMATO.md](docs/FORMATO.md).

## Prossimi passi

1. Linea del tempo degli eventi con calendario del mondo.
2. Mappe di [Azgaar's Fantasy Map Generator](https://github.com/Azgaar/Fantasy-Map-Generator) incorporate,
   con importazione del file `.map`.
3. Stemmi con [Armoria](https://github.com/Azgaar/armoria).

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
