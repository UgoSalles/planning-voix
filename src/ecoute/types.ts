// Contrat de l'écoute. Pour changer de moteur vocal, il suffit d'écrire une autre fonction qui rend une `Ecoute`.

export type EtatMoteur = { etat: 'chargement'; part: number } | { etat: 'pret' } | { etat: 'panne'; message: string };

export type Suivi = {
  /** Texte entendu jusqu'ici. */
  surTexte: (texte: string) => void;
  /** Le micro capte vraiment. */
  surSon: () => void;
  /** Force du son, de 0 à 1. */
  surNiveau: (niveau: number) => void;
  /** Appelé une seule fois, quoi qu'il arrive. */
  surFin: (fin: Fin) => void;
};

export type Fin =
  | { issue: 'ok'; texte: string }
  | { issue: 'rien' }
  | { issue: 'abandon' }
  /** Le micro ou le moteur ne marche pas : l'appli propose alors le champ de secours. */
  | { issue: 'panne'; message: string };

export type Ecoute = {
  /** À appeler pendant l'appui. Rend de quoi arrêter : `finir` garde ce qui est dit, `abandonner` l'oublie. */
  ecouter: (suivi: Suivi) => { finir: () => void; abandonner: () => void };
  /** Les prénoms que le moteur doit reconnaître en priorité. */
  favoriser: (prenoms: string[]) => void;
};
