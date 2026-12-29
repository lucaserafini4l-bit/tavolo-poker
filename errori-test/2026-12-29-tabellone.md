# Problemi trovati nelle prove del tabellone (29/12/2026)

| Problema | Come è stato risolto |
|---|---|
| Sul tavolo le fiches dei giocatori apparivano quadrate: lo stile dell'etichetta del nome si applicava anche alla fiche. | Lo stile ora esclude la fiche (`.seat span:not(.chip)`). |
| Chi si sedeva da un secondo telefono compariva come "?" sugli altri. | Se la serata contiene un giocatore sconosciuto, l'app ricarica tutti i profili. |
| Il titolo andava a capo e il tasto con il nome era tagliato sui telefoni stretti. | Semi nascosti sotto 430 px di larghezza e titolo su una riga. |
