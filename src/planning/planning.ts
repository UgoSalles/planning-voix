import type { DateISO } from './dates';
import { ajouterJours, ferie, intervalle, jourSemaine, lundiDe } from './dates';
import { VERSION, type Action, type Enfant, type Exception, type Moment, type Plage, type Planning } from './types';

export const NOMBRE_COULEURS = 10;

export const planningVide = (): Planning => ({ version: VERSION, enfants: [], habitudes: [], exceptions: {}, vacances: [] });

export const heureEnClair = (m: Moment) =>
  (typeof m === 'string' ? m : `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`);
export const aUnePhrase = (p: Plage) => typeof p.debut === 'string' || typeof p.fin === 'string';
export const plageEnClair = (p: Plage) => `${heureEnClair(p.debut)}${aUnePhrase(p) ? ' – ' : '–'}${heureEnClair(p.fin)}`;
export const plagesEnClair = (plages: Plage[]) => (plages.length ? plages.map(plageEnClair).join(' et ') : 'absent');

// Où ranger une petite phrase dans la journée. Sert seulement à trier et à dessiner la frise :
// cette heure n'est jamais affichée ni enregistrée.
const REPERES: [RegExp, number][] = [
  [/reveil|matin|petit[- ]dej|avant (?:l'ecole|la classe)|creche/, 7 * 60 + 30],
  [/apres[- ]midi/, 15 * 60],
  [/midi|repas|dejeuner|cantine|manger/, 12 * 60],
  [/sieste|dodo/, 14 * 60],
  [/ecole|classe|gouter|recre/, 16 * 60 + 30],
  [/soir|travail|boulot|diner|bain|journee/, 18 * 60],
];
const placeDe = (phrase: string) => {
  const plat = phrase.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
  const heure = /(\d{1,2})h(\d\d)?/.exec(plat); // « après 17h »
  if (heure) return Number(heure[1]) * 60 + Number(heure[2] ?? 0);
  return REPERES.find(([motif]) => motif.test(plat))?.[1];
};
export function placeDebut({ debut, fin }: Plage): number {
  if (typeof debut === 'number') return debut;
  const place = placeDe(debut);
  return typeof fin === 'number' ? Math.min(place ?? fin - 60, fin - 15) : place ?? 9 * 60;
}
export function placeFin(p: Plage): number {
  return typeof p.fin === 'number' ? p.fin : Math.max(placeDe(p.fin) ?? 18 * 60, placeDebut(p) + 30);
}

/** Trie, et réunit les passages qui se touchent ou se chevauchent. Une phrase n'est jamais fondue dans une heure. */
export function ranger(plages: Plage[]): Plage[] {
  const resultat: Plage[] = [];
  for (const p of [...plages].sort((a, b) => placeDebut(a) - placeDebut(b))) {
    const precedente = resultat.at(-1);
    if (precedente && memesPlages([precedente], [p])) continue;
    if (precedente && typeof precedente.fin === 'number' && typeof p.debut === 'number' && p.debut <= precedente.fin) {
      precedente.fin = typeof p.fin === 'number' ? Math.max(precedente.fin, p.fin) : p.fin;
    }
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

/** Ce qui est prévu sans changement ponctuel : l'horaire habituel, et personne un jour férié. */
export const attendu = (planning: Planning, enfantId: string, date: DateISO): Plage[] =>
  (ferie(date) ? [] : habituel(planning, enfantId, date));

export const exceptionDe = (planning: Planning, enfantId: string, date: DateISO): Exception | undefined =>
  planning.exceptions[date]?.[enfantId];

export const plagesDu = (planning: Planning, enfantId: string, date: DateISO): Plage[] =>
  exceptionDe(planning, enfantId, date)?.plages ?? attendu(planning, enfantId, date);

export type Garde = { enfant: Enfant; plages: Plage[] };

export const NOUNOU = 'Nounou';
export const enVacances = (planning: Planning, date: DateISO) => planning.vacances.includes(date);

/** Les enfants présents, triés par heure d'arrivée. Personne pendant les vacances de la nounou. */
export function gardesDu(planning: Planning, date: DateISO): Garde[] {
  if (enVacances(planning, date)) return [];
  return planning.enfants
    .map((enfant) => ({ enfant, plages: plagesDu(planning, enfant.id, date) }))
    .filter((g) => g.plages.length > 0)
    .sort((a, b) => placeDebut(a.plages[0] as Plage) - placeDebut(b.plages[0] as Plage) || a.enfant.prenom.localeCompare(b.enfant.prenom, 'fr'));
}

/** La date à montrer en ouvrant l'appli : aujourd'hui, ou lundi prochain le week-end s'il ne reste personne à garder d'ici là. */
export function dateAccueil(planning: Planning, aujourdhui: DateISO): DateISO {
  const lundiSuivant = ajouterJours(lundiDe(aujourdhui), 7);
  const resteQuelquun = intervalle(aujourdhui, ajouterJours(lundiSuivant, -1)).some((d) => gardesDu(planning, d).length > 0);
  return jourSemaine(aujourdhui) > 5 && !resteQuelquun ? lundiSuivant : aujourdhui;
}

/** Le plus grand nombre d'enfants en même temps, et les moments où cela arrive. */
export function affluence(gardes: Garde[]): { nombre: number; quand: Plage[] } {
  const bornes = [...new Set(gardes.flatMap((g) => g.plages.flatMap((p) => [placeDebut(p), placeFin(p)])))].sort((a, b) => a - b);
  let nombre = 0;
  let quand: Plage[] = [];
  for (let i = 0; i + 1 < bornes.length; i++) {
    const debut = bornes[i] as number;
    const fin = bornes[i + 1] as number;
    const presents = gardes.filter((g) => g.plages.some((p) => placeDebut(p) <= debut && placeFin(p) >= fin)).length;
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
        const inutile = !action.motif && memesPlages(action.plages, attendu(planning, action.enfantId, date));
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
    case 'changerVacances': {
      const autres = planning.vacances.filter((d) => !action.dates.includes(d));
      return { ...planning, vacances: action.enVacances ? [...autres, ...new Set(action.dates)].sort() : autres };
    }
    case 'annuler':
      return planning;
  }
}

export const appliquerTout = (planning: Planning, actions: Action[]) => actions.reduce(appliquer, planning);
