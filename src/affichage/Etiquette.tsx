import type { Enfant } from '../planning/types';
import { couleur } from './couleurs';

/** Un trait de couleur et le prénom, partout pareil. */
export function Etiquette({ enfant }: { enfant: Pick<Enfant, 'prenom' | 'couleur'> }) {
  return <span className="etiquette" style={{ color: couleur(enfant.couleur) }}><span>{enfant.prenom}</span></span>;
}
