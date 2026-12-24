import type { DateISO } from '../planning/dates';
import type { Action, Planning } from '../planning/types';

/** Ce qui vient d'être dit : « non, plutôt 9h » ou « et pareil pour Emma » s'y rattachent. */
export type Fil = {
  /** La dernière demande complète, puis ses suites. */
  phrases: string[];
  reponses: Reponses;
  /** Le planning avant la demande, si elle a été validée. Absent : le récapitulatif est encore affiché. */
  valide?: Planning;
};

export type Contexte = {
  planning: Planning;
  aujourdhui: DateISO;
  /** Le jour affiché en détail : il sert de date quand la phrase n'en donne pas. */
  jourOuvert?: DateISO | undefined;
  fil?: Fil | undefined;
};

export type Choix = { valeur: string; libelle: string };

/** Une seule question courte. La réponse est rangée sous `cle`, puis la phrase est relue en entier. */
export type Question = {
  cle: string;
  texte: string;
  choix: Choix[];
  /** Ce qu'elle peut répondre à la voix en dehors des choix. */
  libre?: 'heure' | 'plage' | 'jour' | 'jours' | 'prenom';
};

export type Reponses = Record<string, string>;

export type Resultat =
  | { type: 'actions'; actions: Action[]; notes: string[]; /** La phrase s'est rattachée au fil. */ suite?: true }
  /** Ouvre le champ pour écrire un prénom : celui d'un enfant connu, ou d'un nouveau si `enfantId` manque. */
  | { type: 'ecrirePrenom'; prenom: string; enfantId?: string }
  | { type: 'question'; question: Question }
  | { type: 'incompris'; message: string };
