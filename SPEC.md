# Planning vocal : ce que fait l'appli

Planning de garde d'une assistante maternelle, sur son iPhone, modifié à la voix. Une seule utilisatrice.
À lire avant toute modification, à mettre à jour après.

## Écrans
- **Semaine** (accueil) : toute la semaine tient en 390 × 844 sans défiler. Lundi à vendredi ; samedi et dimanche seulement s'il y a une garde. Aujourd'hui en jaune. Enfants triés par arrivée, prénom sur sa couleur. Jour vide : « Personne ».
- **Vacances de la nounou** : fond vert pâle et « Nounou en vacances » à la place des enfants, dans la semaine, le mois et le jour.
- **Mois** : une pastille par enfant (couleur et initiale), prénoms en légende.
- **Jour** : frise, nombre d'enfants en même temps, remarques, liste des arrivées et départs. Une phrase sans date vise ce jour.
- Bouton Semaine/Mois et micro toujours visibles. Glisser change de semaine, de mois ou de jour. Pincer va au mois, écarter revient à la semaine. L'appli revient à la semaine d'accueil après 10 minutes en arrière-plan.
- **Semaine d'accueil** : la semaine en cours. Le samedi et le dimanche, la semaine qui arrive, sauf s'il reste un enfant à garder ce week-end (demande d'ugo du 24/12/2026).

## Présentation de la semaine (`src/affichage/repartir.ts`)
- Un tableau calme : trait de couleur, prénom, heures, aux mêmes colonnes tous les jours. Pas d'aplats de couleur (retour d'ugo : « hyper brouillon »).
- Petit bouton micro (52 px) et barres fines, pour laisser la hauteur aux jours.
- Texte de 20 à 16 px, jamais moins : la plus grande taille où tout tient.
- Un enfant par ligne tant que la semaine tient. Sinon les jours les plus chargés passent sur deux moitiés : prénom à gauche, heures à droite. Un enfant qui vient deux fois prend la ligne.
- Petite phrase à la place d'une heure : « 8h – après l'école ». Elle prend la largeur qu'il lui faut, et deux lignes si elle est très longue. Deux passages avec une phrase : une ligne chacun. Si les phrases sont trop nombreuses pour l'écran, la semaine défile de haut en bas plutôt que de cacher un enfant.
- 7 enfants par jour tiennent, même du lundi au vendredi avec 3 enfants en deux passages. Au-delà, les premiers puis « +2 ».

## Thème
Auto (suit l'iPhone), Clair ou Sombre, dans le menu « ⋯ ». Sombre = gris foncé, pas noir pur. Gardé sur le téléphone, appliqué avant le premier affichage pour ne pas éblouir.

## Voix
- Un appui commence, un silence de 2,2 s ou un second appui termine. Si la parole s'arrête en suspens (« et », « euh », « donc »), l'appli attend 4,5 s. Jusqu'à 2 minutes d'affilée ; pendant une longue parole, l'écran montre la fin de ce qui est dit. États : prêt (bleu), écoute (rouge), analyse (gris), erreur (cerclé de rouge), avec le texte dans le panneau. Un anneau jaune montre la préparation du moteur.
- **Faire seulement ce qui est demandé.** « Ajoute un enfant, Léo » : l'appli montre le prénom à valider, et rien d'autre (ni question, ni horaire).
- « C'est mal écrit », « Léo avec un Y », « corrige le prénom de Léo » : le champ s'ouvre pour écrire le prénom. Aucune orthographe n'est devinée.
- Le planning n'est jamais changé sans récapitulatif et **Valider**. Une fois validé, **aucun message** : le planning a changé, ça se voit. Pour revenir en arrière : « annule la dernière modification », ou « ⋯ » > Annuler cette modification (20 dernières).
- **Répéter** est proposé à chaque fois : à côté de Valider, sous une question (on redit toute la phrase) et après une erreur.
- Supprimer un enfant : bouton rouge, avec ce qui sera effacé.
- Les heures s'affichent toujours en chiffres (7h30) et les prénoms comme ils sont enregistrés. Priorité d'ugo.
- Le planning se modifie à la voix. Champ texte de secours seulement si le micro ne marche pas.
- **Prénoms : à la voix ou à la main.** « Corriger le prénom » dans le récapitulatif, et « Ajouter un enfant » ou « Corriger » dans « ⋯ ».

## Tuto
- Proposé à la première ouverture tant qu'il n'y a pas d'enfant, puis par « ⋯ » > Refaire l'essai guidé.
- Une fois fini ou quitté, plus aucune consigne ne reste à l'écran (demande d'ugo).
- Cinq étapes, en vrai : ajouter un enfant, ses horaires, changer un jour, annuler, ouvrir un jour. « Passer » fait l'étape à sa place.
- Il se joue sur un planning d'essai, jamais enregistré. Le vrai planning n'est ni lu ni modifié.

## Compréhension
- Mois non précisé : le mois en cours. S'il est passé, question avec les deux mois. Exception : si le jour de la semaine ne colle qu'avec le mois suivant (« mercredi 13 »), il est pris et le récapitulatif le signale.
- Mois précisé : sa prochaine occurrence. Passé depuis moins de 31 jours : question.
- Jour et numéro qui ne vont pas ensemble : dates proposées. Le jour d'aujourd'hui (« mercredi » un mercredi) : question. « Vendredi prochain » quand ce vendredi est encore dans la semaine : question.
- « Le mardi », « du lundi au vendredi » avec des heures : une fois ou toutes les semaines ? Question.
- L'horaire habituel ne change qu'avec « tous les », « à partir de », « désormais », ou après la question. Jamais les jours passés.
- Heure ambiguë (« part à 5 heures ») : choisie d'après l'horaire habituel et signalée.
- **Petite phrase à la place d'une heure**, à l'arrivée ou au départ : « arrive à 8h et part après l'école », « part quand mamie arrive ». Texte libre, jamais choisi dans une liste, 8 mots au plus, gardé tel quel pour cet enfant, un jour ou toutes les semaines. Aucune heure n'est inventée ni demandée à sa place. Dans la vue du jour, la barre s'efface de ce côté et le nombre d'enfants est donné « environ ».
- « Arrive avant 9h », « part après 17h » : gardés tels quels aussi. Si une heure et une phrase sont dites pour le même moment (« part à 16h30 après l'école »), l'heure est gardée et la phrase signalée.
- **Vacances de la nounou.** L'utilisatrice s'appelle « Nounou » dans l'appli. « Vacances » ou « congés » avec des dates et aucun enfant nommé (« vacances du 8 au 19 février », « je suis en vacances… », « Nounou est en vacances… ») : toute la période est en vacances. Sans dates : l'appli les demande. Les horaires des enfants restent enregistrés et reviennent après, ou avec « annule mes vacances » (tout, ou seulement les dates dites).
- « Léo est en vacances… » et « les enfants sont en vacances… » ne concernent que les enfants. « Annule les vacances de Léo » remet ses horaires habituels.
- **Une période ne compte jamais les week-ends ni les jours fériés** (gardes, absences et vacances), sauf si une garde y est prévue ou si on le demande : « week-ends compris », « jours fériés compris », « 7 jours sur 7 », ou la date elle-même (« Léo vient samedi »).
- Un jour férié (France métropolitaine), les horaires habituels ne s'appliquent pas : l'écran montre « Jour férié ». « Léo vient le 1er janvier » le remplit quand même.
- **Mois entier** : « tout le mois de janvier », « en janvier », « de janvier à mars », « jusqu'à fin mars », « le mois prochain ». Du premier au dernier jour, rien avant ni après. Avec un horaire complet (« de 8h à 17h »), tous les jours du lundi au vendredi ; avec une seule heure (« arrive à 9h »), les jours où l'enfant vient d'habitude.
- « Tous les lundis de janvier », « tous les jours jusqu'au 15 mars » : seulement pendant cette période, l'horaire habituel ne change pas.
- Sur les autres périodes, un changement d'heures ne touche que les jours où l'enfant vient d'habitude.
- **Parler sans ordre imposé** : le prénom, le jour et les heures viennent dans n'importe quel ordre. Quatre heures à la suite (« 8h45, 9h45, 16h45, 17h45 ») font deux passages. Une troisième heure seule ouvre un second passage, et l'appli demande sa fin.
- **Parole libre** (demande d'ugo du 25/12/2026) : aucune phrase type. La parole est découpée en idées, même sans ponctuation. Ce qui ne parle pas de la garde est laissé de côté sans le dire : météo, courses, rendez-vous, travail des parents, proches de la nounou, choses déjà passées. L'heure d'un rendez-vous n'est jamais prise pour une arrivée. L'enfant et le jour nommés dans une idée écartée sont repris s'ils manquent à la suite (« lundi la maman de Léo a rendez-vous, donc il arrive à 9h30 »). Rien sur la garde : « Je n'ai rien entendu pour le planning. », sans question (`tri.ts`).
- « Sa mère le garde », « il reste chez lui » : absent. « La semaine du 18 janvier » : du lundi au vendredi de cette semaine-là. « Je ferme du… au… » : vacances de la nounou.
- « Sauf le mercredi », « sauf Emma ». « Rajoute » et « aussi » ajoutent un passage sans effacer l'autre.
- **Conversation** : une phrase incomplète complète la dernière demande, encore affichée ou validée depuis moins de 5 minutes. « Non, plutôt 9h » change l'heure la plus proche ; « non, mardi » ou « non, c'est Emma » change le jour ou l'enfant (après Valider, l'ancien jour redevient comme avant) ; « et pareil pour Emma », « et mardi aussi », « et Emma de 9h à 16h » reprennent ce qui manque. Une demande qui nomme un enfant sans jour, sans « et » ni « non », pose la question du jour. Tout passe par le récapitulatif. « Annule » pendant un récapitulatif l'oublie. « Répéter » revient à la demande d'avant.
- **Retirer** : enlève, supprime, retire, annule, efface, vire, dégage, barre… à toutes les formes (« tu peux l'enlever »). Avec un jour : ce jour est retiré. Un prénom seul : l'enfant est supprimé, après confirmation. « Supprime tous les horaires de Léo » : ses jours habituels. « Supprime tout demain » : tous les enfants ce jour-là. « Annule », « enlève ça » : la dernière modification.
- « Ne vient pas le matin » garde l'après-midi à partir de 13h ; « pas l'après-midi » garde le matin jusqu'à 12h.
- « Malade » est noté « absent », sans la raison (pas de donnée de santé).
- Prénom qui sonne comme celui d'**un seul** enfant enregistré, même écrit autrement (« Mathis » et « Matisse ») : c'est lui, sans question, avec son orthographe, dans toutes les commandes (`prononciation.ts`). Question seulement si plusieurs enfants ressemblent autant au mot entendu, si le mot entendu est un autre prénom courant (« Théo » pour Léo, « Louise » pour Louis) ou s'il ne ressemble à personne.
- À l'ajout, un mot mal entendu est rapproché d'une liste de 700 prénoms courants (`prenoms.ts`) : « siméonne » donne Siméon.
- Prénom inconnu : question. Un enfant n'est créé que sur un ordre clair (« ajoute… ») ou une réponse à cette question.
- Mots non utilisés : montrés dans le récapitulatif, sauf dans une longue parole (plus de 12 mots), où un mot inconnu sans majuscule n'est jamais pris pour un nouvel enfant.
- Non géré, et dit clairement : une semaine sur deux, les questions (« qui vient demain ? »).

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
| 23/12/2026 | Jusqu'à 7 enfants par jour, tableau aligné, petit micro, thème sombre | Demandes d'ugo |
| 23/12/2026 | On valide avant, puis plus aucun message (« C'est noté » enlevé) | Demande d'ugo |
| 23/12/2026 | Moteur vocal gardé (Kroko), prénoms mieux favorisés | Mesuré contre Whisper small, Parakeet 0.6b, Canary 180m et FastConformer : aucun n'entend mieux les prénoms |
| 23/12/2026 | Un prénom peut être écrit à la main | Demande d'ugo ; remplace « pas de formulaire » du cahier des charges, pour les prénoms seulement |
| 24/12/2026 | Une petite phrase libre peut remplacer une heure (données en version 2) | Demande d'ugo ; « les heures toujours en chiffres » reste vrai quand une heure est dite |
| 24/12/2026 | Vacances de la nounou (données en version 3) ; « je suis en vacances » ne marque plus chaque enfant absent | Demande d'ugo |
| 24/12/2026 | Pas de modèle d'IA sur le téléphone | Essayés sur 46 phrases : Qwen3 0.6B en comprend 29, Gemma 3 1B 9, Gemma 3 270M 3 ; 3 à 6 secondes par phrase et 400 à 800 Mo. Les règles les comprennent toutes, sans attendre |
| 24/12/2026 | Vocabulaire du planning favorisé dans le moteur vocal (ordres, jours, « demain », « heures ») | « Enlève Léo demain » était entendu « enlève les hauts de mains » |
| 24/12/2026 | Périodes sans week-ends ni jours fériés, vacances comprises | Demande d'ugo ; remplace « week-ends compris » |
| 25/12/2026 | Parole libre : tri des idées avant la compréhension, écoute jusqu'à 2 minutes, silence de 2,2 s | Demande d'ugo : « peu importe ce qu'on dit, il assimile ». Environ 7 longues paroles sur 10 comprises du premier coup |

## Hors périmètre (à proposer, jamais à ajouter sans accord)
Salaire, contrat, partage avec les parents, notifications.
