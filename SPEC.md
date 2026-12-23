# Planning vocal : ce que fait l'appli

Planning de garde d'une assistante maternelle, sur son iPhone, modifié à la voix. Une seule utilisatrice.
À lire avant toute modification, à mettre à jour après.

## Écrans
- **Semaine** (accueil) : toute la semaine tient en 390 × 844 sans défiler. Lundi à vendredi ; samedi et dimanche seulement s'il y a une garde. Aujourd'hui en jaune. Enfants triés par arrivée, prénom sur sa couleur. Jour vide : « Personne ».
- **Mois** : une pastille par enfant (couleur et initiale), prénoms en légende.
- **Jour** : frise, nombre d'enfants en même temps, remarques, liste des arrivées et départs. Une phrase sans date vise ce jour.
- Bouton Semaine/Mois et micro toujours visibles. Glisser change de semaine, de mois ou de jour. Pincer va au mois, écarter revient à la semaine. L'appli revient à la semaine en cours après 10 minutes en arrière-plan.

## Taille du texte dans la semaine (`src/affichage/repartir.ts`)
- De 20 à 16 px, jamais moins : la plus grande taille où tout tient.
- Jusqu'à 4 enfants : un par ligne. Au-delà, deux par ligne quand ils tiennent côte à côte. Un enfant qui vient deux fois prend la ligne.
- Demande d'ugo (23/12/2026) : 7 enfants par jour doivent tenir. Vérifié avec 7 enfants du lundi au vendredi, dont 3 en deux passages.
- Si ça déborde encore, les premiers puis « +2 ».

## Voix
- Un appui commence, un silence de 1,4 s ou un second appui termine. États : Prêt, J'écoute, J'analyse, Erreur.
- Rien n'est enregistré sans récapitulatif et **Valider**. Ensuite **Annuler** pendant 8 s, ou « annule la dernière modification » plus tard (20 dernières modifications).
- Supprimer un enfant : bouton rouge, avec ce qui sera effacé.
- Les heures s'affichent toujours en chiffres (7h30) et les prénoms comme ils sont enregistrés. Priorité d'ugo.
- Champ texte de secours seulement si le micro ne marche pas.

## Compréhension
- Mois non précisé : le mois en cours. S'il est passé, question avec les deux mois. Exception : si le jour de la semaine ne colle qu'avec le mois suivant (« mercredi 13 »), il est pris et le récapitulatif le signale.
- Mois précisé : sa prochaine occurrence. Passé depuis moins de 31 jours : question.
- Jour et numéro qui ne vont pas ensemble : dates proposées. Le jour d'aujourd'hui (« mercredi » un mercredi) : question. « Vendredi prochain » quand ce vendredi est encore dans la semaine : question.
- « Le mardi », « du lundi au vendredi » avec des heures : une fois ou toutes les semaines ? Question.
- L'horaire habituel ne change qu'avec « tous les », « à partir de », « désormais », ou après la question. Jamais les jours passés.
- Heure ambiguë (« part à 5 heures ») : choisie d'après l'horaire habituel et signalée.
- Sur une période, un changement d'heures ne touche que les jours où l'enfant vient d'habitude.
- « Ne vient pas le matin » garde l'après-midi à partir de 13h ; « pas l'après-midi » garde le matin jusqu'à 12h.
- « Malade » est noté « absent », sans la raison (pas de donnée de santé).
- Prénom inconnu : question. Un enfant n'est jamais créé sans validation.
- Mots non utilisés : montrés dans le récapitulatif.
- Non géré, et dit clairement : une semaine sur deux, « sauf », les questions (« qui vient demain ? »).

## Données et vie privée
- Prénoms et horaires seulement, dans IndexedDB sur le téléphone. Pas de nom de famille : seul le prénom est gardé.
- **Voix, texte et planning ne quittent pas le téléphone**, ni vers Apple ni ailleurs. Le moteur vocal est téléchargé une fois (83 Mo) depuis le site de l'appli.
- Sauvegarde dans un fichier et reprise, avec un rappel discret tous les 30 jours.
- Tout marche hors connexion après la première ouverture complète, micro compris.

## Décisions
| Date | Décision | Raison |
|---|---|---|
| 22/12/2026 | Pas de dictée du clavier | Refusée par ugo |
| 23/12/2026 | Moteur vocal sur le téléphone (sherpa-onnx, modèle français Kroko) | La reconnaissance de Safari devient sourde après une phrase (WebKit 321436) |
| 23/12/2026 | Réglages > Apps > Safari > Micro > Autoriser | Seul moyen d'éviter la demande à chaque ouverture (WebKit 327237) |
| 23/12/2026 | Compréhension par règles, sans IA | Suffisante aux essais (voir CLAUDE.md) |
| 23/12/2026 | Jusqu'à 7 enfants par jour, deux par ligne | Demande d'ugo |

## Hors périmètre (à proposer, jamais à ajouter sans accord)
Salaire, contrat, partage avec les parents, notifications.
