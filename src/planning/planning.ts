import type { DateISO } from './dates';
import { jourSemaine } from './dates';
import { VERSION, type Action, type Enfant, type Exception, type Plage, type Planning } from './types';

export const NOMBRE_COULEURS = 10;

export const planningVide = (): Planning => ({ version: VERSION, enfants: [], habitudes: [], exceptions: {} });

export const heureEnClair = (minutes: number) =>
  `${Math.floor(minutes / 60)}h${minutes % 60 ? String(minutes % 60).padStart(2, '0') : ''}`;
export const plageEnClair = (p: Plage) => `${heureEnClair(p.debut)}–${heureEnClair(p.fin)}`;
export const plagesEnClair = (plages: Plage[]) => (plages.length ? plages.map(plageEnClair).join(' et ') : 'absent');

/** Trie, et réunit les passages qui se touchent ou se chevauchent. */
export function ranger(plages: Plage[]): Plage[] {
  const resultat: Plage[] = [];
  for (const p of [...plages].sort((a, b) => a.debut - b.debut)) {
    const precedente = resultat.at(-1);
    if (precedente && p.debut <= precedente.fin) precedente.fin = Math.max(precedente.fin, p.fin);
    else resultat.push({ ...p });
  }
  return resultat;
}

export const memesPlages = (a: Plage[], b: Plage[]) => plagesEnClair(a) === plagesEnClair(b);

/** L'horaire habituel en vigueur à cette date, sans tenir compte des changements ponctuels. */
export function habituel(planning: Planning, enfantId: string, date: DateISO): Plage[] {
  const jour = jourSemaine(date);
  let retenue: { depuis: DateISO; plages: Plage[] } | undefined;
  for (const h of planning.habitudes) {
    if (h.enfantId !== enfantId || h.jour !== jour || h.depuis > date) continue;
    if (!retenue || h.depuis >= retenue.depuis) retenue = h;
  }
  return retenue?.plages ?? [];
}

export const exceptionDe = (planning: Planning, enfantId: string, date: DateISO): Exception | undefined =>
  planning.exceptions[date]?.[enfantId];

export const plagesDu = (planning: Planning, enfantId: string, date: DateISO): Plage[] =>
  exceptionDe(planning, enfantId, date)?.plages ?? habituel(planning, enfantId, date);

export type Garde = { enfant: Enfant; plages: Plage[] };

/** Les enfants présents, triés par heure d'arrivée. */
export function gardesDu(planning: Planning, date: DateISO): Garde[] {
  return planning.enfants
    .map((enfant) => ({ enfant, plages: plagesDu(planning, enfant.id, date) }))
    .filter((g) => g.plages.length > 0)
    .sort((a, b) => (a.plages[0]?.debut ?? 0) - (b.plages[0]?.debut ?? 0) || a.enfant.prenom.localeCompare(b.enfant.prenom, 'fr'));
}

/** Le plus grand nombre d'enfants en même temps, et les moments où cela arrive. */
export function affluence(gardes: Garde[]): { nombre: number; quand: Plage[] } {
  const bornes = [...new Set(gardes.flatMap((g) => g.plages.flatMap((p) => [p.debut, p.fin])))].sort((a, b) => a - b);
  let nombre = 0;
  let quand: Plage[] = [];
  for (let i = 0; i + 1 < bornes.length; i++) {
    const debut = bornes[i] as number;
    const fin = bornes[i + 1] as number;
    const presents = gardes.filter((g) => g.plages.some((p) => p.debut <= debut && p.fin >= fin)).length;
    if (presents > nombre) { nombre = presents; quand = []; }
    if (presents === nombre && presents > 0) quand.push({ debut, fin });
  }
  return { nombre, quand: ranger(quand) };
}

function couleurLibre(enfants: Enfant[]): number {
  for (let c = 0; c < NOMBRE_COULEURS; c++) if (!enfants.some((e) => e.couleur === c)) return c;
  return enfants.length % NOMBRE_COULEURS;
}

/** Un identifiant libre pour un nouvel enfant. Il ne change plus, même si le prénom est corrigé. */
export function nouvelId(planning: Planning, prenom: string): string {
  const base = `e-${prenom.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '')}`;
  let id = base;
  for (let n = 2; planning.enfants.some((e) => e.id === id); n++) id = `${base}-${n}`;
  return id;
}

/** Applique une action et rend un nouveau planning. « annuler » est traité avec l'historique. */
export function appliquer(planning: Planning, action: Action): Planning {
  switch (action.type) {
    case 'ajouterEnfant':
      return {
        ...planning,
        enfants: [...planning.enfants, { id: action.id, prenom: action.prenom, couleur: couleurLibre(planning.enfants) }],
      };
    case 'renommerEnfant':
      return {
        ...planning,
        enfants: planning.enfants.map((e) => (e.id === action.enfantId ? { ...e, prenom: action.prenom } : e)),
      };
    case 'supprimerEnfant': {
      const exceptions: Planning['exceptions'] = {};
      for (const [date, parEnfant] of Object.entries(planning.exceptions)) {
        const { [action.enfantId]: _retire, ...reste } = parEnfant;
        if (Object.keys(reste).length) exceptions[date] = reste;
      }
      return {
        ...planning,
        enfants: planning.enfants.filter((e) => e.id !== action.enfantId),
        habitudes: planning.habitudes.filter((h) => h.enfantId !== action.enfantId),
        exceptions,
      };
    }
    case 'changerJours': {
      const exceptions = { ...planning.exceptions };
      for (const date of action.dates) {
        const { [action.enfantId]: _ancienne, ...reste } = exceptions[date] ?? {};
        const inutile = !action.motif && memesPlages(action.plages, habituel(planning, action.enfantId, date));
        const jour = inutile
          ? reste
          : { ...reste, [action.enfantId]: { plages: ranger(action.plages), ...(action.motif && { motif: action.motif }) } };
        if (Object.keys(jour).length) exceptions[date] = jour;
        else delete exceptions[date];
      }
      return { ...planning, exceptions };
    }
    case 'changerHabitude': {
      // Les horaires plus anciens restent : le passé ne change pas.
      const gardees = planning.habitudes.filter(
        (h) => h.enfantId !== action.enfantId || !action.jours.includes(h.jour) || h.depuis < action.depuis,
      );
      const nouvelles = action.jours.map((jour) => ({
        enfantId: action.enfantId, jour, depuis: action.depuis, plages: ranger(action.plages),
      }));
      return { ...planning, habitudes: [...gardees, ...nouvelles] };
    }
    case 'annuler':
      return planning;
  }
}

export const appliquerTout = (planning: Planning, actions: Action[]) => actions.reduce(appliquer, planning);
