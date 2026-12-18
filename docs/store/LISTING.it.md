# Store listing, Italian (it)

Translation of the summary and description in [LISTING.md](LISTING.md). Keep both in step, and never claim more
than the code does. Draft awaiting native review, like the Italian interface.

## Summary
<!-- Chrome: from the package (extDesc in public/_locales/it/messages.json), not editable in the dashboard. AMO: paste. -->
Sostituisce i dati personali nei tuoi messaggi di chat con l’IA con segnaposto prima dell’invio. Locale, senza account né server.

## Description
PII Airlock sostituisce i dati personali nei tuoi messaggi di chat con l’IA con segnaposto prima dell’invio, poi mostra la risposta della chat con i tuoi valori reali. Tutto avviene nel tuo browser. Nessun account, nessun server, nessuna statistica d’uso.

Cosa rileva
- Indirizzi email, numeri di telefono, numeri di carta, IBAN, indirizzi IP e di criptovalute.
- Numeri d’identità, fiscali e d’impresa di Svizzera, Francia, Germania, Italia, Spagna, Regno Unito e Stati Uniti, verificati con la cifra di controllo, ove presente.
- Segreti: chiavi API, token, chiavi private e password in righe di configurazione e link.
- Nomi, anche in tabelle e moduli incollati, e nei nomi dei file.
- Valori inseriti per eludere un controllo: «nome [at] esempio [dot] com», caratteri nascosti o simili, lettere spaziate.

Come funziona
- Scrivi o incolla un messaggio. Una piccola etichetta vicino alla casella di testo mostra cosa verrà sostituito.
- Premi Invio o il pulsante di invio. Ogni valore diventa un segnaposto come <EMAIL_ADDRESS_482913>. Un nome trovato una volta viene sostituito in tutto il messaggio, e lo stesso valore mantiene lo stesso segnaposto per tutta la giornata, in tutte le schede.
- La risposta della chat viene mostrata con i tuoi valori reali, solo sul tuo schermo.
- Se il controllo non va a buon fine per qualsiasi motivo, il messaggio non viene inviato. Puoi modificarlo o inviarlo esplicitamente senza controllo.

Funziona su
I siti di chat con IA più diffusi. L’elenco completo dei siti supportati è aggiornato sulla pagina del progetto (link in questa scheda). Nessun altro sito viene modificato.

Modalità
- Auto (predefinita): sostituisce i dati personali senza chiedere.
- Controllo: mostra cosa verrà sostituito prima dell’invio.
- Disattivato, disattivato per un sito e una pausa di 1 ora.
- Liste «Non sostituire mai» e «Sostituisci sempre», e impostazioni per tipo di dato.

Opzionale: rilevamento più accurato dei nomi
Attivalo nelle Impostazioni per scaricare un modello che funziona sul tuo dispositivo (circa 181 MB, una sola volta, da una versione fissata di Hugging Face, con checksum verificato). È multilingue e rileva nomi che un semplice elenco non riuscirebbe a individuare. Controlla il tuo testo quando fai una pausa mentre scrivi, e l’invio attende la sua risposta. Viene rimosso dalla memoria dopo 10 minuti di inattività. Il tuo testo non fa mai parte di questo download.

Privacy
- L’estensione non invia il tuo testo da nessuna parte. Il sito di chat riceve solo il messaggio con i segnaposto.
- Il collegamento tra segnaposto e valori reali resta in memoria per la scheda e viene cancellato alla chiusura del browser. Non viene mai scritto su disco.
- Autorizzazioni: storage, i siti di chat supportati e, su Chrome ed Edge, anche scripting (per proteggere le schede di chat già aperte al momento dell’installazione o dell’aggiornamento) e offscreen (per eseguire il modello opzionale fuori dalla pagina).

Limiti
Il rilevamento riduce il rischio ma non può garantire che venga trovato tutto. Allegati, immagini, input vocale e screenshot non vengono controllati.

Lingue dell’interfaccia: inglese, francese, tedesco, spagnolo, italiano.

## Firefox: "Works on" paragraph
On AMO, replace the "Funziona su" paragraph above with:

Funziona su
ChatGPT, Claude, Gemini, Microsoft Copilot (anche in Microsoft 365), Perplexity, Poe, Le Chat di Mistral ed Euria di Infomaniak (anche in kSuite). Nessun altro sito viene modificato.
