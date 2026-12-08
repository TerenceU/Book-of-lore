# Formato dei file di Book Of Lore

Un mondo ("vault") è una normale cartella di file Markdown. Si può aprire anche con
Obsidian o con qualsiasi editor di testo: Book Of Lore non usa database nascosti.

## Cartelle

```
Polimorfeo/
  .bookoflore/            impostazioni dell'app per questo mondo (calendario, mappa…)
  Capitoli/
    Parte prima/
      Parte prima.md      "nota cartella": la scheda della categoria stessa
      Capitolo 1.md
  Personaggi/
    Lorna.md
  Luoghi/
  …
```

- Ogni tipo di scheda ha la sua cartella di primo livello (`Personaggi`, `Luoghi`, `Capitoli`…).
- La gerarchia ("Appartiene a") è fatta di sottocartelle. Una scheda che ha figli diventa una
  cartella con dentro una nota con lo stesso nome (`Parte prima/Parte prima.md`): è la
  convenzione "folder note" di Obsidian.
- Il nome del file è il nome della scheda. Caratteri non ammessi da Windows (`\ / : * ? " < > |`)
  vengono sostituiti; il nome esatto resta in `titolo` nel frontmatter quando differisce.

## Una scheda

```markdown
---
id: 5ef8ad95-e804-48de-bf5d-6a1b8c6ad12f
tipo: personaggi
aliases:
  - Robard III
tags:
  - Divinità
sesso: Maschio
nascita: "Anno: 1441 Era: 4"
razze:
  - "[[Umani]]"
residenza:
  - "[[Lonstadrek]]"
---

Testo libero della scheda, in Markdown. Collegamenti con [[Lonstadrek]] o
[[Lonstadrek|testo mostrato]].

## Personalità

Altre sezioni di testo sono semplici titoli di livello 2.
```

### Campi comuni

| Chiave     | Significato                                    |
|------------|------------------------------------------------|
| `id`       | identificatore stabile (UUID), non cambia mai  |
| `tipo`     | tipo di scheda (`personaggi`, `luoghi`…)       |
| `titolo`   | solo se il nome vero non può stare nel file    |
| `aliases`  | altri nomi ed epiteti (usati anche da Obsidian)|
| `tags`     | etichette                                      |
| `ordine`   | numero per ordinare nell'albero                |
| `categoria`| `true` se è soprattutto un contenitore          |
| `finito`, `minore`, `morto` | interruttori                      |
| `colore`, `sfondo` | colori della voce nell'albero           |

I campi specifici di ogni tipo sono definiti in `src/shared/schema.ts`.
Le chiavi sconosciute vengono conservate e mostrate così come sono.

### Relazioni

- Una relazione è una lista di collegamenti `"[[Nome]]"` (tra virgolette, perché YAML).
- È salvata **da un solo lato**: per esempio `residenza` sta nel personaggio; il luogo mostra
  gli "Abitanti" calcolandoli. Così non ci sono mai due copie da tenere allineate.
- Se due schede hanno lo stesso nome il collegamento usa il percorso: `[[Personaggi/Lara]]`.

### Testo

- Il corpo è Markdown standard (CommonMark + GFM).
- Le sezioni di testo aggiuntive (es. "Tradizioni") sono titoli `##`; i modelli dei tipi
  le propongono già quando si crea una scheda.
- Rinominare una scheda dall'app aggiorna tutti i `[[collegamenti]]`.

## Importazione da Fantasia Archive

- Ogni documento FA diventa una scheda; l'`id` FA viene mantenuto.
- `otherNames` → `aliases`; `parentDoc` → cartelle; campi di testo → frontmatter.
- I campi rich text (HTML) diventano Markdown; i link interni FA diventano `[[Nome]]`.
- Le relazioni bidirezionali di FA vengono fuse sul lato scelto da Book Of Lore.

## Manoscritto

```
Manoscritto/
  Lorna e Finn/              ← un libro
    Lorna e Finn.md          ← nota cartella: sinossi e "ordine"
    Atto I/                  ← facoltativo
      Atto I.md              ← livello: atto
      Capitolo 1 - Fertin/
        Capitolo 1 - Fertin.md
        La taverna.md        ← una scena
        La radura.md
```

- Ogni file `.md` dentro `Manoscritto/` che non sia una nota cartella è una **scena**.
- Livelli: il primo è sempre un **libro**. Sotto, `livello` nella nota cartella (`atto`, `capitolo`, `parte`);
  se manca: un gruppo che contiene altri gruppi è un atto, uno che contiene scene un capitolo.
- Frontmatter della scena: `stato` (`bozza`, `rivista`, `finita`; se manca vale bozza) e `ordine`.
  Atti e capitoli tengono `ordine` nella loro nota cartella; senza ordine vale il nome (con i numeri in ordine giusto).
- Il conteggio delle parole è sul testo senza formattazione; un `[[Nome|Alias]]` conta come l'alias.
- `.bookoflore/scrittura.json`: `carattere` (`serif` o `macchina`), `zoom`, `giorni` (`{"2026-12-08": 512}`: parole
  scritte quel giorno, cancellare le toglie) e `libri` (`{"2026-12-08": {"Lorna e Finn": 512}}`).
- Obiettivo del giorno, parole perché un giorno conti, giorni di riposo a settimana e durata del timer sono preferenze
  dell'app (Opzioni › Manoscritto), uguali per tutti i mondi su quel dispositivo.
