#!/usr/bin/env python3
"""Generate public/_locales/{en,fr,de,es,it}/messages.json (en/fr/de here, es/it in locales_extra.py).
Placeholders: write $1 in a string; it becomes a named placeholder block.
Plurals: write {'one': ..., 'other': ...}; it becomes `key_one` and `key_other`, picked by
tn() in lib/i18n.ts with the plural rules of `catalogLang` (French 0 and 1 are 'one').
Run: python3 scripts/gen-locales.py"""
import json, re, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from locales_extra import EXTRA

T = {
 # key: (en, fr, de)
 'extName': ('PII Airlock', 'PII Airlock', 'PII Airlock'),
 # The Chrome Web Store summary (max 132 characters, tests/i18n.test.ts). It can only be
 # changed by publishing a new version; keep docs/store/LISTING*.md in step.
 'extDesc': ('Replaces personal data in your AI chat messages with placeholders before they are sent. Runs on your device. No account, no server.',
             'Remplace les données personnelles de vos messages à une IA par des repères avant l’envoi. Local, sans compte ni serveur.',
             'Ersetzt personenbezogene Daten in Ihren KI-Chatnachrichten vor dem Senden durch Platzhalter. Lokal, ohne Konto und Server.'),
 'appName': ('PII Airlock', 'PII Airlock', 'PII Airlock'),
 # Language of this catalogue, for Intl.PluralRules (not shown to the user).
 'catalogLang': ('en', 'fr', 'de'),
 'chipReplace': ({'one': '$1 will be replaced', 'other': '$1 will be replaced'},
                 {'one': '$1 sera remplacé', 'other': '$1 seront remplacés'},
                 {'one': '$1 wird ersetzt', 'other': '$1 werden ersetzt'}),
 'chipReview': ('$1 to review', '$1 à vérifier', '$1 zu prüfen'),
 'chipNoticed': ('Noticed', 'Repéré', 'Erkannt'),
 'chipPaused': ('Paused', 'En pause', 'Pausiert'),
 'markerOn': ('PII Airlock protects this field: personal data is replaced before sending.', 'PII Airlock protège ce champ : les données personnelles sont remplacées avant l’envoi.', 'PII Airlock schützt dieses Feld: personenbezogene Daten werden vor dem Senden ersetzt.'),
 'markerPaused': ('PII Airlock is paused: this field is NOT protected.', 'PII Airlock est en pause : ce champ n’est PAS protégé.', 'PII Airlock ist pausiert: dieses Feld ist NICHT geschützt.'),
 'tabProtected': ('Protected', 'Protégé', 'Geschützt'),
 'tabReload': ('Reload to protect', 'Recharger pour protéger', 'Neu laden, um zu schützen'),
 'markerReload': ('PII Airlock was updated. Click to reload this chat and stay protected.', 'PII Airlock a été mis à jour. Cliquez pour recharger ce chat et rester protégé.', 'PII Airlock wurde aktualisiert. Klicken, um diesen Chat neu zu laden und geschützt zu bleiben.'),
 'tabNotProtected': ('Not protected', 'Non protégé', 'Nicht geschützt'),
 'tabChecking': ('Checking…', 'Vérification…', 'Wird geprüft…'),
 'panelLive': ('Replaced when you send', 'Remplacé à l’envoi', 'Wird beim Senden ersetzt'),
 'panelReview': ('Review before sending', 'À vérifier avant l’envoi', 'Vor dem Senden prüfen'),
 'panelAfter': ('Replaced in your last message', 'Remplacé dans votre dernier message', 'In Ihrer letzten Nachricht ersetzt'),
 'subLive': ('Untick anything that should go through as typed.', 'Décochez ce qui doit partir tel quel.', 'Abwählen, was unverändert gesendet werden soll.'),
 'subReview': ('Checked items are replaced with placeholders.', 'Les éléments cochés sont remplacés par des repères.', 'Markierte Einträge werden durch Platzhalter ersetzt.'),
 'subAfter': ('The assistant only saw the placeholders.', 'L’assistant n’a vu que les repères.', 'Der Assistent hat nur die Platzhalter gesehen.'),
 'groupNoticed': ('Noticed, not changed', 'Repéré, non modifié', 'Erkannt, nicht geändert'),
 'btnCancel': ('Cancel', 'Annuler', 'Abbrechen'),
 'btnReplaceSend': ('Replace and send', 'Remplacer et envoyer', 'Ersetzen und senden'),
 'btnReplaceNow': ('Replace now', 'Remplacer maintenant', 'Jetzt ersetzen'),
 'rowAllow': ('Never replace', 'Ne jamais remplacer', 'Nie ersetzen'),
 'rowAlways': ('Always replace', 'Toujours remplacer', 'Immer ersetzen'),
 'rowDontReplace': ('Don’t replace again', 'Ne plus remplacer', 'Nicht mehr ersetzen'),
 'toastReplaced': ({'one': '$1 item replaced', 'other': '$1 items replaced'},
                   {'one': '$1 élément remplacé', 'other': '$1 éléments remplacés'},
                   {'one': '$1 Eintrag ersetzt', 'other': '$1 Einträge ersetzt'}),
 'toastDetails': ('Details', 'Détails', 'Details'),
 'namesSkipped': ('Name model still loading; only the built-in name list was used.',
                  'Modèle de noms en cours de chargement ; seule la liste intégrée a servi.',
                  'Namensmodell lädt noch; nur die eingebaute Namensliste wurde genutzt.'),
 'errTitle': ('Couldn’t check this message', 'Impossible de vérifier ce message', 'Nachricht konnte nicht geprüft werden'),
 'errBody': ('The check failed, so nothing is known about this text. It was not sent.',
             'La vérification a échoué ; on ne dispose donc d’aucune information sur ce texte. Il n’a pas été envoyé.',
             'Die Prüfung ist fehlgeschlagen, daher ist über diesen Text nichts bekannt. Er wurde nicht gesendet.'),
 'failTitle': ('Couldn’t replace the sensitive data', 'Impossible de remplacer les données sensibles', 'Sensible Daten konnten nicht ersetzt werden'),
 'failBody': ('The editor didn’t accept the change, so the message was not sent. Edit it by hand to remove:',
              'L’éditeur n’a pas accepté la modification, le message n’a donc pas été envoyé. Modifiez-le manuellement pour supprimer :',
              'Der Editor hat die Änderung nicht übernommen, daher wurde die Nachricht nicht gesendet. Bitte manuell entfernen:'),
 'btnEdit': ('Edit message', 'Modifier le message', 'Nachricht bearbeiten'),
 'btnSendUnscanned': ('Send unchecked', 'Envoyer sans vérifier', 'Ungeprüft senden'),
 # popup
 'popActive': ('Protecting this page', 'Cette page est protégée', 'Diese Seite ist geschützt'),
 'popNotChat': ('No AI chat on this page.', 'Pas de chat IA sur cette page.', 'Kein KI-Chat auf dieser Seite.'),
 'popNoComposer': ('No chat box found. Not protected here.', 'Aucune zone de saisie trouvée. Page non protégée.', 'Kein Eingabefeld gefunden. Hier nicht geschützt.'),
 'popUnsupported': ('Not active on this site', 'Inactif sur ce site', 'Auf dieser Seite nicht aktiv'),
 'popReload': ('Reload this page to activate protection', 'Rechargez cette page pour activer la protection', 'Seite neu laden, um den Schutz zu aktivieren'),
 'popReloadBtn': ('Reload', 'Recharger', 'Neu laden'),
 'popOff': ('Protection is off', 'La protection est désactivée', 'Schutz ist ausgeschaltet'),
 'popSiteOff': ('Off for this site', 'Désactivé pour ce site', 'Für diese Seite aus'),
 'popPaused': ('Paused until $1', 'En pause jusqu’à $1', 'Pausiert bis $1'),
 'popSiteToggle': ('Protect $1', 'Protéger $1', '$1 schützen'),
 'popMode': ('Mode', 'Mode', 'Modus'),
 'modeAuto': ('Auto', 'Auto', 'Auto'),
 'modeAutoHint': ('Replaces sensitive data as you send', 'Remplace les données sensibles à l’envoi', 'Ersetzt sensible Daten beim Senden'),
 'modeReview': ('Review', 'Vérifier', 'Prüfen'),
 'modeReviewHint': ('Shows what changes before each send', 'Montre les changements avant chaque envoi', 'Zeigt Änderungen vor jedem Senden'),
 'modeOff': ('Off', 'Désactivé', 'Aus'),
 'modeOffHint': ('Checks nothing', 'Ne vérifie rien', 'Prüft nichts'),
 'popPause': ('Pause for 1 hour', 'Pause d’une heure', '1 Stunde pausieren'),
 'popResume': ('Resume now', 'Reprendre maintenant', 'Jetzt fortsetzen'),
 'popScrubbed': ({'one': '$1 item replaced so far', 'other': '$1 items replaced so far'},
                 {'one': '$1 élément remplacé à ce jour', 'other': '$1 éléments remplacés à ce jour'},
                 {'one': 'Bisher $1 Eintrag ersetzt', 'other': 'Bisher $1 Einträge ersetzt'}),
 'popClear': ('Clear session data', 'Effacer les données de session', 'Sitzungsdaten löschen'),
 'popClearHint': ('Forgets placeholders, your lists and the counter.', 'Oublie les repères, vos listes et le compteur.', 'Vergisst Platzhalter, Ihre Listen und den Zähler.'),
 'popCleared': ('Cleared', 'Effacé', 'Gelöscht'),
 'popNamesOn': ('Better name detection enabled', 'Détection des noms renforcée', 'Bessere Namenserkennung aktiv'),
 'popNamesOnSub': ('Runs on your device, nothing is sent out', 'Fonctionne sur votre appareil, rien n’est envoyé', 'Läuft auf Ihrem Gerät, nichts wird gesendet'),
 'popNamesOff': ('Name detection: basic', 'Détection des noms : de base', 'Namenserkennung: einfach'),
 'popNamesOffSub': ('Unusual names can be missed', 'Les noms inhabituels peuvent passer inaperçus', 'Ungewöhnliche Namen können übersehen werden'),
 'popNamesCta': ('Improve', 'Améliorer', 'Verbessern'),
 'popSettings': ('Settings', 'Réglages', 'Einstellungen'),
 # options
 'optTitle': ('Settings', 'Réglages', 'Einstellungen'),
 'optMode': ('Protection', 'Protection', 'Schutz'),
 'optEntities': ('What gets replaced', 'Ce qui est remplacé', 'Was ersetzt wird'),
 'optEntitiesDesc': ('Override the default for a kind of data.', 'Modifier le comportement pour un type de donnée.', 'Standardverhalten pro Datentyp ändern.'),
 'colType': ('Type', 'Type', 'Typ'),
 'colAction': ('Action', 'Action', 'Aktion'),
 'actDefault': ('Default', 'Par défaut', 'Standard'),
 'actReplace': ('Replace', 'Remplacer', 'Ersetzen'),
 'actAsk': ('Ask first', 'Demander', 'Nachfragen'),
 'actNotice': ('Notice only', 'Signaler seulement', 'Nur melden'),
 'actAllow': ('Leave as is', 'Laisser tel quel', 'Unverändert lassen'),
 'optLists': ('Your lists', 'Vos listes', 'Ihre Listen'),
 'optListsDesc': ('Values you decide about yourself. Stored on this device only, never synced.', 'Valeurs dont vous décidez vous-même. Stockées sur cet appareil uniquement, jamais synchronisées.', 'Werte, über die Sie selbst entscheiden. Nur auf diesem Gerät gespeichert, nie synchronisiert.'),
 'optAllowed': ('Never replace', 'Ne jamais remplacer', 'Nie ersetzen'),
 'optAlways': ('Always replace', 'Toujours remplacer', 'Immer ersetzen'),
 'optAllowedDesc': ('Left as typed, even when detected. Example: your company name.', 'Laissées telles quelles, même détectées. Exemple : le nom de votre entreprise.', 'Bleiben unverändert, auch wenn erkannt. Beispiel: Ihr Firmenname.'),
 'optAlwaysDesc': ('Replaced every time, even when not detected. Example: a project codename.', 'Toujours remplacées, même non détectées. Exemple : le nom de code d’un projet.', 'Immer ersetzt, auch wenn nicht erkannt. Beispiel: ein Projektname.'),
 'optAllowedPh': ('e.g. Acme Corp', 'ex. Acme SA', 'z. B. Acme GmbH'),
 'optAlwaysPh': ('e.g. Project Falcon', 'ex. Projet Faucon', 'z. B. Projekt Falke'),
 'optAdd': ('Add', 'Ajouter', 'Hinzufügen'),
 'optAsKind': ('Replace it as', 'Remplacer comme', 'Ersetzen als'),
 'optInvalid': ('Needs at least 2 characters, including a letter or a digit.', 'Doit comporter au moins 2 caractères, dont une lettre ou un chiffre.', 'Muss mindestens 2 Zeichen lang sein, darunter ein Buchstabe oder eine Ziffer.'),
 'optConfirm': ('Confirm after sending', 'Confirmer après l’envoi', 'Nach dem Senden bestätigen'),
 'optConfirmHint': ('Show a short note when a message was sent with replacements.', 'Afficher une courte note quand un message a été envoyé avec des remplacements.', 'Kurzen Hinweis zeigen, wenn eine Nachricht mit Ersetzungen gesendet wurde.'),
 'optResetTitle': ('Reset settings?', 'Réinitialiser les réglages ?', 'Einstellungen zurücksetzen?'),
 'optResetBody': ('Protection mode, per-kind choices and “Confirm after sending” go back to their defaults. Your lists and the names model are kept.', 'Le mode, les choix par type et « Confirmer après l’envoi » reviennent aux valeurs par défaut. Vos listes et le modèle de noms sont conservés.', 'Schutzmodus, Auswahl pro Datentyp und „Nach dem Senden bestätigen“ werden auf die Standardwerte gesetzt. Ihre Listen und das Namensmodell bleiben erhalten.'),
 'badgeNoComposer': ('PII Airlock: no chat box found on this page. NOT protected here.', 'PII Airlock : aucune zone de saisie trouvée sur cette page. PAS protégé ici.', 'PII Airlock: kein Eingabefeld auf dieser Seite gefunden. HIER NICHT geschützt.'),
 'optEmpty': ('Nothing here yet.', 'Rien pour l’instant.', 'Noch nichts vorhanden.'),
 'optRemove': ('Remove', 'Retirer', 'Entfernen'),
 'optReset': ('Reset settings', 'Réinitialiser les réglages', 'Einstellungen zurücksetzen'),
 'optSaved': ('Saved', 'Enregistré', 'Gespeichert'),
 'optFooter': ('Your text never leaves your browser.', 'Votre texte ne quitte jamais votre navigateur.', 'Ihr Text verlässt nie Ihren Browser.'),
 'nerTitle': ('Better name detection', 'Meilleure détection des noms', 'Bessere Namenserkennung'),
 'nerDesc': ('Finds names the built-in list can miss, best in English, French, German, Spanish, Italian, Portuguese, Dutch and Chinese. It runs on this device. Your messages are never sent anywhere; only the model file is downloaded, once, from huggingface.co (pinned version, checksum verified).',
             'Repère les noms que la liste intégrée peut rater, surtout en anglais, français, allemand, espagnol, italien, portugais, néerlandais et chinois. Tout s’exécute sur cet appareil. Vos messages ne sont jamais envoyés ; seul le fichier du modèle est téléchargé, une fois, depuis huggingface.co (version figée, somme de contrôle vérifiée).',
             'Findet Namen, die die eingebaute Liste übersieht, am besten auf Englisch, Französisch, Deutsch, Spanisch, Italienisch, Portugiesisch, Niederländisch und Chinesisch. Läuft auf diesem Gerät. Ihre Nachrichten werden nie gesendet; nur die Modelldatei wird einmal von huggingface.co geladen (feste Version, Prüfsumme geprüft).'),
 'langTitle': ('Languages', 'Langues', 'Sprachen'),
 'langDesc': ('What is covered, by kind of data.', 'Ce qui est couvert, selon le type de donnée.', 'Was abgedeckt ist, je nach Datentyp.'),
 'langStructured': ('Emails, phones, cards, IBANs, IDs, secrets', 'E-mails, téléphones, cartes, IBAN, identifiants, secrets', 'E-Mails, Telefon, Karten, IBAN, Kennungen, Geheimnisse'),
 'langStructuredVal': ('Any language', 'Toutes les langues', 'Jede Sprache'),
 'langNames': ('Names, built-in', 'Noms, détection intégrée', 'Namen, eingebaut'),
 'langNamesVal': ('Common first names in EN, FR, DE, IT, ES, PT, NL. Not RU, JA, ZH.', 'Prénoms courants en EN, FR, DE, IT, ES, PT, NL. Pas RU, JA, ZH.', 'Häufige Vornamen in EN, FR, DE, IT, ES, PT, NL. Nicht RU, JA, ZH.'),
 'langModel': ('Names, with the model above', 'Noms, avec le modèle ci-dessus', 'Namen, mit dem Modell oben'),
 'langModelVal': ('EN, FR, DE, ES, IT, PT, NL, ZH (also AR, LV). Catches unusual surnames.', 'EN, FR, DE, ES, IT, PT, NL, ZH (aussi AR, LV). Repère les noms rares.', 'EN, FR, DE, ES, IT, PT, NL, ZH (auch AR, LV). Findet seltene Nachnamen.'),
 'nerDownload': ('Download model ($1)', 'Télécharger le modèle ($1)', 'Modell laden ($1)'),
 'nerCancel': ('Cancel', 'Annuler', 'Abbrechen'),
 'nerInstalled': ('Installed ($1 on disk)', 'Installé ($1 sur le disque)', 'Installiert ($1 auf dem Datenträger)'),
 'nerRemove': ('Remove', 'Supprimer', 'Entfernen'),
 'nerFailed': ('Download failed: $1', 'Échec du téléchargement : $1', 'Download fehlgeschlagen: $1'),
 'nerRetry': ('Retry', 'Réessayer', 'Erneut versuchen'),
 # entities
 'ent_EMAIL_ADDRESS': ('Email address', 'Adresse e-mail', 'E-Mail-Adresse'),
 'ent_PHONE_NUMBER': ('Phone number', 'Numéro de téléphone', 'Telefonnummer'),
 'ent_CREDIT_CARD': ('Card number', 'Numéro de carte', 'Kartennummer'),
 'ent_IBAN_CODE': ('IBAN', 'IBAN', 'IBAN'),
 'ent_SSN': ('Social security number', 'Numéro de sécurité sociale', 'Sozialversicherungsnummer'),
 'ent_IP_ADDRESS': ('IP address', 'Adresse IP', 'IP-Adresse'),
 'ent_IP_ADDRESS_PRIVATE': ('Private IP address', 'Adresse IP privée', 'Private IP-Adresse'),
 'ent_CRYPTO': ('Crypto address', 'Adresse crypto', 'Krypto-Adresse'),
 'ent_SECRET_KEY': ('Secret or key', 'Secret ou clé', 'Geheimnis oder Schlüssel'),
 'ent_PERSON': ('Name', 'Nom', 'Name'),
 'ent_LOCATION': ('Place', 'Lieu', 'Ort'),
 'ent_ORG': ('Organisation', 'Organisation', 'Organisation'),
 'ent_DATE_OF_BIRTH': ('Date of birth', 'Date de naissance', 'Geburtsdatum'),
 'ent_FR_NIR': ('French social security no.', 'N° de sécurité sociale (FR)', 'Franz. Sozialversicherungsnr.'),
 'ent_CH_AHV': ('Swiss AVS number', 'N° AVS (CH)', 'AHV-Nummer (CH)'),
 'ent_FR_SIRET': ('SIRET number', 'N° SIRET', 'SIRET-Nummer'),
 'ent_FR_SIREN': ('SIREN number', 'N° SIREN', 'SIREN-Nummer'),
 'ent_DE_TAX_ID': ('German tax ID', 'N° fiscal allemand', 'Steuer-ID'),
 'ent_DE_TAX_NUMBER': ('German tax number', 'N° d’imposition allemand', 'Steuernummer'),
 'ent_IT_VAT_CODE': ('Italian VAT number', 'N° de TVA italien', 'Italienische USt-IdNr.'),
 'ent_IT_FISCAL_CODE': ('Italian tax code', 'Code fiscal italien', 'Ital. Steuernummer (Codice fiscale)'),
 'ent_FR_VAT_CODE': ('French VAT number', 'N° de TVA intracommunautaire (FR)', 'Franz. USt-IdNr.'),
 'ent_FR_PASSPORT': ('French passport number', 'N° de passeport (FR)', 'Franz. Reisepassnummer'),
 'ent_UK_NHS': ('UK NHS number', 'N° NHS (Royaume-Uni)', 'NHS-Nummer (UK)'),
 'ent_ES_NIF': ('Spanish DNI/NIF', 'DNI/NIF espagnol', 'Span. DNI/NIF'),
 'ent_ES_NIE': ('Spanish NIE', 'NIE espagnol', 'Span. NIE'),
}

PLURAL_FORMS = ('one', 'other')


def entry(msg):
    """One catalogue entry. chrome.i18n forbids bare $1: use named placeholders."""
    if not re.search(r'\$\d', msg):
        return {'message': msg}
    ph = {}
    def sub(m):
        name = f'p{m.group(1)}'
        ph[name] = {'content': f'${m.group(1)}'}
        return f'${name}$'
    return {'message': re.sub(r'\$(\d)', sub, msg), 'placeholders': ph}


root = pathlib.Path(__file__).resolve().parent.parent / 'public' / '_locales'
for lang in ['en', 'fr', 'de', 'es', 'it']:
    i = ['en', 'fr', 'de'].index(lang) if lang in ('en', 'fr', 'de') else -1
    if i < 0:
        missing = set(T) - set(EXTRA[lang]); extra = set(EXTRA[lang]) - set(T)
        assert not missing and not extra, (lang, sorted(missing), sorted(extra))
    out = {}
    for k, vals in T.items():
        msg = vals[i] if i >= 0 else EXTRA[lang][k]
        if isinstance(msg, dict):
            assert tuple(msg) == PLURAL_FORMS, (lang, k, tuple(msg))
            for form in PLURAL_FORMS:
                out[f'{k}_{form}'] = entry(msg[form])
        else:
            out[k] = entry(msg)
    d = root / lang
    d.mkdir(parents=True, exist_ok=True)
    (d / 'messages.json').write_text(json.dumps(out, ensure_ascii=False, indent=2) + '\n')
print('ok', len(T))
