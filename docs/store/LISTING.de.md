# Store listing, German (de)

Translation of the summary and description in [LISTING.md](LISTING.md). Keep both in step, and never claim more
than the code does.

## Summary
<!-- Chrome: from the package (extDesc in public/_locales/de/messages.json), not editable in the dashboard. AMO: paste. -->
Ersetzt personenbezogene Daten in Ihren KI-Chatnachrichten vor dem Senden durch Platzhalter. Lokal, ohne Konto und Server.

## Description
PII Airlock ersetzt personenbezogene Daten in Ihren KI-Chatnachrichten vor dem Senden durch Platzhalter und zeigt die Antwort des Chats anschließend mit Ihren echten Werten an. Alles läuft in Ihrem Browser. Kein Konto, kein Server, keine Nutzungsstatistik.

Was erkannt wird
- E-Mail-Adressen, Telefonnummern, Kartennummern, IBANs, IP- und Krypto-Adressen.
- Ausweis-, Steuer- und Firmennummern aus der Schweiz, Frankreich, Deutschland, Italien, Spanien, dem Vereinigten Königreich und den USA, geprüft anhand ihrer Prüfziffer, sofern vorhanden.
- Geheimnisse: API-Schlüssel, Tokens, private Schlüssel sowie Passwörter in Konfigurationszeilen und Links.
- Namen, auch in eingefügten Tabellen und Formularen und in Dateinamen.
- Werte, die so geschrieben sind, dass sie einer Prüfung entgehen: „name [at] beispiel [dot] com“, versteckte oder ähnlich aussehende Zeichen, Buchstaben mit Abständen dazwischen.

So funktioniert es
- Geben Sie eine Nachricht ein oder fügen Sie sie ein. Ein kleines Etikett neben dem Eingabefeld zeigt, was ersetzt wird.
- Drücken Sie die Eingabetaste oder die Senden-Schaltfläche. Jeder Wert wird zu einem Platzhalter wie <EMAIL_ADDRESS_482913>. Ein einmal gefundener Name wird überall in der Nachricht ersetzt, und derselbe Wert behält für den Tag denselben Platzhalter, in allen Tabs.
- Die Antwort des Chats wird mit Ihren echten Werten angezeigt, nur auf Ihrem Bildschirm.
- Schlägt die Prüfung aus irgendeinem Grund fehl, wird die Nachricht nicht gesendet. Sie können sie bearbeiten oder ausdrücklich ungeprüft senden.

Funktioniert auf
Den meistgenutzten KI-Chat-Websites. Die vollständige Liste der unterstützten Websites wird auf der Projektseite aktuell gehalten (Link auf dieser Seite). Keine andere Website wird berührt.

Modi
- Auto (Standard): ersetzt personenbezogene Daten ohne Rückfrage.
- Prüfen: zeigt vor dem Senden, was ersetzt wird.
- Aus, aus für eine Website und eine Pause von 1 Stunde.
- Listen „Nie ersetzen“ und „Immer ersetzen“ sowie Einstellungen pro Datentyp.

Optional: bessere Namenserkennung
Schalten Sie sie in den Einstellungen ein, um ein Modell herunterzuladen, das auf Ihrem Gerät läuft (etwa 181 MB, einmalig, aus einer festgelegten Hugging-Face-Version, Prüfsumme verifiziert). Es ist mehrsprachig und findet Namen, die eine Liste übersehen würde. Es prüft Ihren Text, während Sie beim Tippen eine Pause machen, und das Senden wartet auf seine Antwort. Nach 10 Minuten ohne Nutzung wird es aus dem Arbeitsspeicher entfernt. Ihr Text ist nie Teil dieses Downloads.

Datenschutz
- Die Erweiterung sendet Ihren Text nirgendwohin. Die Chat-Website erhält nur die Nachricht mit Platzhaltern.
- Die Zuordnung zwischen Platzhaltern und echten Werten bleibt für den Tab im Arbeitsspeicher und wird beim Beenden des Browsers gelöscht. Sie wird nie auf die Festplatte geschrieben.
- Berechtigungen: storage, die unterstützten Chat-Websites, und in Chrome und Edge zusätzlich scripting (um bei Installation oder Update bereits offene Chat-Tabs zu schützen) und offscreen (um das optionale Modell getrennt von der Seite auszuführen).

Grenzen
Die Erkennung verringert das Risiko, kann aber nicht garantieren, dass alles gefunden wird. Dateianhänge, Bilder, Spracheingabe und Screenshots werden nicht geprüft.

Sprachen der Oberfläche: Englisch, Französisch, Deutsch, Spanisch, Italienisch.

## Firefox: "Works on" paragraph
On AMO, replace the "Funktioniert auf" paragraph above with:

Funktioniert auf
ChatGPT, Claude, Gemini, Microsoft Copilot (auch in Microsoft 365), Perplexity, Poe, Mistral Le Chat und Infomaniak Euria (auch in kSuite). Keine andere Website wird berührt.
