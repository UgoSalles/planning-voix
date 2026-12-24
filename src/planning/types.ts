import type { DateISO } from './dates';

/** Une arrivée ou un départ : en minutes depuis minuit (8h30 = 510), ou une petite phrase (« après l’école »). */
export type Moment = number | string;
export type Plage = { debut: Moment; fin: Moment };

export type Enfant = { id: string; prenom: string; couleur: number };

/** Horaire habituel d'un enfant pour un jour de semaine, valable à partir d'une date. */
export type Habitude = { enfantId: string; jour: number; depuis: DateISO; plages: Plage[] };

/** Ce qui remplace l'horaire habituel à une date. Aucune plage = absent. */
export type Exception = { plages: Plage[]; motif?: 'vacances' };

export const VERSION = 3;
export type Planning = {
  version: typeof VERSION;
  enfants: Enfant[];
  habitudes: Habitude[];
  /** Par date, puis par enfant. */
  exceptions: Record<DateISO, Record<string, Exception>>;
  /** Jours de vacances de la nounou. Les horaires des enfants restent enregistrés dessous. */
  vacances: DateISO[];
};

/** Ce que la compréhension demande au planning. Les enfants à créer ont déjà leur identifiant. */
export type Action =
  | { type: 'ajouterEnfant'; id: string; prenom: string }
  | { type: 'renommerEnfant'; enfantId: string; prenom: string }
  | { type: 'supprimerEnfant'; enfantId: string }
  | { type: 'changerJours'; enfantId: string; dates: DateISO[]; plages: Plage[]; motif?: 'vacances' }
  | { type: 'changerHabitude'; enfantId: string; jours: number[]; depuis: DateISO; plages: Plage[] }
  | { type: 'changerVacances'; dates: DateISO[]; enVacances: boolean }
  | { type: 'annuler' };
