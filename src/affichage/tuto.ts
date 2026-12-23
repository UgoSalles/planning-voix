// Prise en main : on essaie pour de vrai, sur un planning d'essai qui n'est jamais enregistré.

import { comprendre } from '../comprehension/comprendre';
import type { DateISO } from '../planning/dates';
import { appliquerTout } from '../planning/planning';
import { ajouterEtape, type Etat } from '../planning/stockage';

type Situation = { etat: Etat; jour: DateISO | null };
export type EtapeTuto = {
  titre: string;
  /** La phrase à dire. Sans phrase, l'étape se fait au doigt. */
  phrase?: string;
  consigne?: string;
  reussie: (s: Situation) => boolean;
};

export const ETAPES: EtapeTuto[] = [
  { titre: 'Ajoute un enfant', phrase: 'Ajoute un enfant, Léo', reussie: ({ etat }) => etat.planning.enfants.length > 0 },
  {
    titre: 'Donne ses horaires habituels', phrase: 'Léo vient tous les lundis et mardis de 8h à 17h',
    reussie: ({ etat }) => etat.planning.habitudes.some((h) => h.plages.length > 0),
  },
  {
    titre: 'Change un seul jour', phrase: 'Lundi prochain, Léo part à 16h',
    reussie: ({ etat }) => Object.keys(etat.planning.exceptions).length > 0,
  },
  {
    titre: 'Une erreur ? Annule-la', phrase: 'Annule la dernière modification',
    reussie: ({ etat }) => Object.keys(etat.planning.exceptions).length === 0,
  },
  { titre: 'Regarde une journée', consigne: 'Touche un jour pour voir le détail.', reussie: ({ jour }) => jour !== null },
];

/** « Passer » fait l'étape à la place de la personne, pour que la suivante ait un sens. */
export function faireEtape(etat: Etat, etape: EtapeTuto, aujourdhui: DateISO): Etat {
  if (!etape.phrase) return etat;
  const r = comprendre(etape.phrase, { planning: etat.planning, aujourdhui });
  if (r.type !== 'actions') return etat;
  if (r.actions.some((a) => a.type === 'annuler')) {
    const derniere = etat.historique.at(-1);
    return derniere ? { ...etat, planning: derniere.avant, historique: etat.historique.slice(0, -1) } : etat;
  }
  return { planning: appliquerTout(etat.planning, r.actions), historique: ajouterEtape(etat.historique, { avant: etat.planning, resume: etape.phrase }) };
}

const CLE = 'tuto';
export function tutoVu(): boolean { try { return localStorage.getItem(CLE) === 'vu'; } catch { return true; } }
export function noterTutoVu() { try { localStorage.setItem(CLE, 'vu'); } catch { /* il se reproposera */ } }
