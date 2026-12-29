# Sorgenti di Tavolo Poker

Il sito pubblicato è il file `index.html` nella cartella principale, costruito a partire da questi file.

| File | Contenuto |
|---|---|
| `dealer.js` | Logica del dealer: bui, rotazione del mazziere, piatti laterali, eliminazioni, timer |
| `app.js` | Interfaccia: Tavolo, Piatto, Classifica, Impostazioni |
| `styles.css`, `body.html` | Grafica e struttura della pagina |
| `tabellone/` | Storico delle serate (pagina separata, non passa da `build.js`) |
| `test_dealer.js` | Test della logica del dealer (`node test_dealer.js`) |

**Per ricostruire `index.html`:**

1. Metti questi file in `src/`.
2. Metti `build.js` nella cartella sopra.
3. Esegui `node build.js`: il risultato finisce in `dist/`.
