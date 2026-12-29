# Tabellone: lo storico delle serate

Indirizzo: `https://lucaserafini4l-bit.github.io/tavolo-poker/tabellone/`

## Attivazione (una volta sola)

1. Apri `tabellone/?setup`, scrivi la password del gruppo e un codice amministratore, premi **Crea le regole**.
2. Copia le regole nella console Firebase → Realtime Database → Regole (prima salva quelle attuali) e premi **Pubblica**.

Password e codice non stanno nel codice del sito: servono a calcolare l'indirizzo dei dati, e il database accetta solo quello giusto.

## Durante la serata

1. Ognuno apre il link, scrive il proprio nome e la password del gruppo.
2. Uno apre la serata (data, quota, taglia, casa). Gli altri premono **Mi siedo**.
3. Si segnano rientri ed eliminazioni.
4. **Chiudi la partita**: ordine di arrivo, premi, ultima mano del testa a testa.

## Cosa si vede

Classifica (saldo, resa, vittorie, eliminati, rientri), chi deve pagare chi, storico, unione dei profili doppi, copia in CSV.

## Limiti

- Chi ha la password può aggiungere partite e pagamenti e modificare la serata in corso. Partite e pagamenti salvati li cancella solo l'amministratore.
- La password protegge da curiosi, non da un attacco mirato: non inserire dati sensibili.
- Senza rete non si apre né si modifica la serata. Una partita già compilata resta sul telefono e parte quando torna la rete.

## Giocatori

I giocatori abituali sono già in elenco: entra scrivendo il tuo nome com'è in lista, più la password. Chi è nuovo scrive il proprio nome e sceglie **No, sono un giocatore nuovo**. L'elenco di partenza è in `logic.js` (`ROSTER`).
