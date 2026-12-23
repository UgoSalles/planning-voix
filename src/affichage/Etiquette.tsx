import type { Enfant } from '../planning/types';
import { couleur } from './couleurs';

/** Le prénom sur sa couleur, comme l'étiquette d'un portemanteau. */
export function Etiquette({ enfant }: { enfant: Pick<Enfant, 'prenom' | 'couleur'> }) {
  return <span className="etiquette" style={{ backgroundColor: couleur(enfant.couleur) }}>{enfant.prenom}</span>;
}
