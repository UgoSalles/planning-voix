# Règles de travail

Lire SPEC.md avant chaque modification, et le tenir à jour. Si une demande contredit une décision, dire ce qui change puis appliquer la dernière demande.

## Quatre parties, remplaçables séparément
- `src/ecoute` : voix vers texte. Contrat dans `types.ts`, moteur dans `moteurLocal.ts` et `public/moteur/`.
- `src/comprehension` : texte vers actions. Fonction pure `comprendre(texte, contexte, reponses)`. `texte.ts` met au propre, `tri.ts` écarte le hors sujet, `jetons.ts` découpe, `prononciation.ts` reconnaît un même prénom écrit autrement, `calendrier.ts` place les dates, `commandes.ts` gère la liste des enfants, `comprendre.ts` interprète ; il rattache aussi une phrase incomplète à la précédente (`Fil`, testé dans `conversation.test.ts`).
- `src/planning` : données, dates, récapitulatif, stockage. Ne dépend d'aucune autre partie.
- `src/affichage` : React. `useDialogue.ts` relie l'écoute, la compréhension et la validation.

## Règles
- **Jamais de vrais prénoms ni horaires dans le dépôt** (il est public). Exemples fictifs : Léo, Emma, Tom, Inès, Jules.
- Aucun service extérieur, aucune clé, aucun envoi de données sans l'accord d'ugo.
- Pas de formulaire pour le planning : tout passe par la voix, sauf le champ de secours. Seuls les prénoms peuvent aussi s'écrire à la main.
- Données : augmenter `VERSION` et ajouter un passage dans `MIGRATIONS` (`stockage.ts`) à chaque changement de forme. Ne jamais modifier un passage publié. Une mise à jour ne doit jamais effacer le planning.
- Si un fichier du moteur vocal (modèle, wasm) change, changer aussi `CACHE` dans `public/moteur/ouvrier.js`. Ne jamais changer la fréquence du son pendant une écoute : le moteur s'arrête.
- Une phrase mal comprise signalée par ugo devient une ligne de `src/comprehension/phrases.ts` (avec des prénoms fictifs) avant d'être corrigée.
- Texte des écrans : français simple, prénoms et heures à 16 px au moins, boutons à 44 px au moins.

## Vérifier
`npm test`, `npm run typecheck`, `npm run build`. Contrôler l'écran en 390 × 844, zones sûres comprises (47 px en haut, 34 px en bas), en thème clair et sombre.

Score mesuré le 25/12/2026, sur de longues paroles décousues et avec du hors sujet, jamais vues au moment de la mesure : à l'écrit 24 sur 30 (20 avant), à voix haute (5 voix de synthèse, bruit) 134 sur 200 (105 avant). Ces paroles sont maintenant des tests (`paroles.ts`) ; pour mesurer à nouveau, en écrire de nouvelles.

Score mesuré le 24/12/2026, à voix haute : 20 phrases jamais vues, dites par 5 voix de synthèse avec du bruit : 85 sur 100 comprises du premier coup (65 avant). Le reste vient surtout du prénom mal entendu.

Score mesuré le 23/12/2026 : 62 phrases écrites avant tout essai, 56 comprises du premier coup (90 %). Elles servent maintenant de tests ; pour mesurer à nouveau, en écrire de nouvelles.

Mise en ligne : tout ajout sur `main` publie le site avec GitHub Actions.
