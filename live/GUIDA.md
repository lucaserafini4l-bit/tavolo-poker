# Tavolo Live: carte e voti sui telefoni

Pagina separata dal resto dell'app, senza calcolatore e senza consigli: mostra le carte sui telefoni e raccoglie i voti. La decisione resta vostra.

Indirizzo: `https://lucaserafini4l-bit.github.io/tavolo-poker/live/` (dopo la pubblicazione su GitHub Pages).

## Prima della serata

1. Sul PC con il proiettore apri l'indirizzo sopra e premi **Crea / riprendi il tavolo**.
2. Compare un QR code con il codice del tavolo. Ognuno lo scansiona col telefono (o apre il link e scrive il codice), scrive il proprio nome e entra.
3. Il PC e i telefoni devono essere online. Va bene lo stesso wifi o i dati mobili.

## Durante la mano

1. Sul PC tocca le tue due carte e poi flop, turn e river nel selettore. I telefoni le vedono subito.
2. Se c'è una puntata da pareggiare scrivi l'**importo da chiamare** sul PC: sui telefoni il bottone diventa "Chiama X".
3. Premi **Apri voto**. Ognuno sceglie Fold, Check/Chiama o Rilancia (con l'importo) e preme **Invia voto**. Può cambiarlo finché il voto è aperto.
4. **Timer:** con **Apri voto** parte un conto alla rovescia di 15 secondi (visibile su PC e telefoni). Allo scadere il voto si chiude da solo e compare il risultato. Puoi cambiare i secondi nel campo "Timer" prima di aprire (0 = nessun limite).
5. Sul PC vedi chi ha votato, ma non cosa. Con **Chiudi e mostra** compaiono i voti, i conteggi, la media e la mediana.
6. Per la strada successiva inserisci le nuove carte e premi di nuovo **Apri voto**. A fine mano premi **Nuova mano**.

## Come si calcolano media e mediana

- **Tutti i voti:** fold = 0, check = 0, chiama = importo da chiamare, rilancio = importo scritto.
- **Solo chi non folda:** stessa cosa, senza i fold.
- La mediana con un numero pari di voti è la media dei due valori centrali.
- Sono solo statistiche dei vostri voti: nessun consiglio su cosa giocare.

## Se qualcosa non va

- **Il PC ricarica la pagina:** il tavolo, le carte e i voti si conservano per 12 ore e i telefoni si riconnettono da soli in pochi secondi.
- **Un telefono perde il segnale:** si riconnette da solo. Se compare "Tavolo non trovato", controlla il codice e che il PC abbia la pagina aperta.
- **Compare "Il PC non risponde":** il PC ha perso internet o la pagina è chiusa. Appena torna online i telefoni riprendono da soli.
- **Nuovo tavolo:** il pulsante in alto crea un nuovo codice (serve un nuovo QR).

## Note tecniche

- I dati passano da un database gratuito Firebase Realtime Database (piano Spark, senza carta, server in Belgio): il PC scrive carte e stato in `tables/<codice>/pub`, i telefoni scrivono nome e voto. Funziona anche tra reti diverse (wifi e dati mobili) perché non serve il collegamento diretto tra dispositivi.
- Aggiornamenti in tempo reale (streaming) con controllo ogni 4 secondi di riserva.
- Chiunque conosca il codice del tavolo (6 caratteri casuali) può leggere carte e voti: non usarlo per dati sensibili. "Nuovo tavolo" cancella il vecchio tavolo dal database.
- Massimo 10 giocatori. Libreria inclusa in `vendor/` (qrcode-generator, licenza MIT).
- Non è collegato a 888poker: le carte le inserisci tu a mano.
