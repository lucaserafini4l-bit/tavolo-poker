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
4. Sul PC vedi chi ha votato, ma non cosa. Con **Chiudi e mostra** compaiono i voti, i conteggi, la media e la mediana.
5. Per la strada successiva inserisci le nuove carte e premi di nuovo **Apri voto**. A fine mano premi **Nuova mano**.

## Come si calcolano media e mediana

- **Tutti i voti:** fold = 0, check = 0, chiama = importo da chiamare, rilancio = importo scritto.
- **Solo chi non folda:** stessa cosa, senza i fold.
- La mediana con un numero pari di voti è la media dei due valori centrali.
- Sono solo statistiche dei vostri voti: nessun consiglio su cosa giocare.

## Se qualcosa non va

- **Il PC ricarica la pagina:** il tavolo, le carte e i voti si conservano per 12 ore e i telefoni si riconnettono da soli in pochi secondi.
- **Un telefono perde il segnale:** si riconnette da solo. Se il codice non viene trovato, controlla che il PC abbia la pagina aperta.
- **Un telefono non riesce proprio a collegarsi:** capita su alcune reti. Riprova dai dati mobili o dallo stesso wifi del PC.
- **Nuovo tavolo:** il pulsante in alto crea un nuovo codice (serve un nuovo QR).

## Note tecniche

- Il collegamento è diretto tra browser (PeerJS/WebRTC). Il servizio gratuito di PeerJS serve solo a far incontrare i dispositivi, i dati di gioco non passano da lì.
- Chiunque conosca il codice del tavolo vede le carte: il codice è casuale e il tavolo scade dopo 12 ore senza uso.
- Massimo 10 giocatori. Librerie incluse in `vendor/` (PeerJS e qrcode-generator, licenza MIT).
- Non è collegato a 888poker: le carte le inserisci tu a mano.
