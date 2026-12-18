# Store listing, French (fr)

Translation of the summary and description in [LISTING.md](LISTING.md). Keep both in step, and never claim more
than the code does.

## Summary
<!-- Chrome: from the package (extDesc in public/_locales/fr/messages.json), not editable in the dashboard. AMO: paste. -->
Remplace les données personnelles de vos messages à une IA par des repères avant l’envoi. Local, sans compte ni serveur.

## Description
PII Airlock remplace les données personnelles de vos messages à une IA par des repères avant l’envoi, puis affiche la réponse du chat avec vos vraies valeurs remises en place. Tout se passe dans votre navigateur. Pas de compte, pas de serveur, pas de statistiques d’utilisation.

Ce qu’il détecte
- Adresses e-mail, numéros de téléphone, numéros de carte, IBAN, adresses IP et crypto.
- Numéros d’identité, fiscaux et d’entreprise de Suisse, de France, d’Allemagne, d’Italie, d’Espagne, du Royaume-Uni et des États-Unis, contrôlés par leur chiffre de contrôle quand ils en ont un.
- Secrets : clés d’API, jetons, clés privées, et mots de passe dans des lignes de configuration et des liens.
- Noms, aussi dans des tableaux et formulaires collés, et dans des noms de fichiers.
- Valeurs écrites pour échapper à une vérification : « nom [at] exemple [dot] com », caractères cachés ou semblables, lettres espacées.

Comment ça marche
- Tapez ou collez un message. Une petite pastille près de la zone de saisie indique ce qui sera remplacé.
- Appuyez sur Entrée ou sur le bouton d’envoi. Chaque valeur devient un repère comme <EMAIL_ADDRESS_482913>. Un nom trouvé une fois est remplacé partout dans le message, et une même valeur garde le même repère pour la journée, dans tous les onglets.
- La réponse du chat s’affiche avec vos vraies valeurs remises en place, sur votre écran uniquement.
- Si la vérification échoue pour une raison quelconque, le message n’est pas envoyé. Vous pouvez le modifier ou l’envoyer explicitement sans vérification.

Fonctionne sur
Les sites de chat IA les plus utilisés. La liste complète des sites pris en charge est tenue à jour sur la page du projet (lien sur cette fiche). Aucun autre site n’est touché.

Modes
- Auto (par défaut) : remplace les données personnelles sans rien demander.
- Vérifier : montre ce qui sera remplacé avant l’envoi.
- Désactivé, désactivé pour un site, et pause d’une heure.
- Listes « Ne jamais remplacer » et « Toujours remplacer », et réglages par type de donnée.

Option : meilleure détection des noms
Activez-la dans les Réglages pour télécharger un modèle qui tourne sur votre appareil (environ 181 Mo, une seule fois, depuis une version figée de Hugging Face, somme de contrôle vérifiée). Il est multilingue et trouve des noms qu’une liste manquerait. Il vérifie votre texte quand vous faites une pause dans la saisie, et l’envoi attend sa réponse. Il est retiré de la mémoire après 10 minutes sans utilisation. Votre texte ne fait jamais partie de ce téléchargement.

Confidentialité
- L’extension n’envoie votre texte nulle part. Le site de chat ne reçoit que le message avec les repères.
- Le lien entre repères et vraies valeurs est gardé en mémoire pour l’onglet et effacé à la fermeture du navigateur. Il n’est jamais écrit sur le disque.
- Autorisations : storage, les sites de chat pris en charge, et sur Chrome et Edge aussi scripting (pour protéger les onglets de chat déjà ouverts à l’installation ou à la mise à jour) et offscreen (pour faire tourner le modèle optionnel hors de la page).

Limites
La détection réduit le risque mais ne peut pas garantir que tout est trouvé. Les pièces jointes, images, saisies vocales et captures d’écran ne sont pas vérifiées.

Langues de l’interface : anglais, français, allemand, espagnol, italien.

## Firefox: "Works on" paragraph
On AMO, replace the "Fonctionne sur" paragraph above with:

Fonctionne sur
ChatGPT, Claude, Gemini, Microsoft Copilot (aussi dans Microsoft 365), Perplexity, Poe, Le Chat de Mistral et Euria d’Infomaniak (aussi dans kSuite). Aucun autre site n’est touché.
