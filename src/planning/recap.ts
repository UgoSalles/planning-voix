import type { DateISO } from './dates';
import { JOURS, ajouterJours, dateEnClair, dateTitre, enumerer, periodeEnClair } from './dates';
import { appliquer, habituel, memesPlages, plagesDu, plagesEnClair } from './planning';
import type { Action, Plage, Planning } from './types';

/** Une ligne du récapitulatif : « Mercredi 13 janvier : Léo, 8h–17h devient 9h–16h30 ». */
export type LigneRecap = {
  quand: string;
  prenom?: string;
  couleur?: number;
  avant?: string;
  apres: string;
  note?: string;
  danger?: boolean;
};

function groupes(dates: DateISO[]): [DateISO, DateISO][] {
  const resultat: [DateISO, DateISO][] = [];
  for (const d of [...dates].sort()) {
    const dernier = resultat.at(-1);
    if (dernier && ajouterJours(dernier[1], 1) === d) dernier[1] = d;
    else resultat.push([d, d]);
  }
  return resultat;
}

const joursEnClair = (jours: number[]) => `Tous les ${enumerer([...jours].sort().map((j) => `${JOURS[j - 1]}s`))}`;
const etat = (plages: Plage[], motif?: string) => (plages.length ? plagesEnClair(plages) : motif ? `absent (${motif})` : 'absent');

function decrire(planning: Planning, action: Action, aujourdhui: DateISO): LigneRecap[] {
  const enfant = 'enfantId' in action ? planning.enfants.find((e) => e.id === action.enfantId) : undefined;
  const qui = { prenom: enfant?.prenom ?? '', couleur: enfant?.couleur ?? 0 };
  switch (action.type) {
    case 'ajouterEnfant': {
      const cree = appliquer(planning, action).enfants.at(-1);
      return [{ quand: 'Nouvel enfant', prenom: action.prenom, couleur: cree?.couleur ?? 0, apres: 'à ajouter' }];
    }
    case 'renommerEnfant':
      return [{ quand: 'Prénom corrigé', ...qui, avant: qui.prenom, apres: action.prenom }];
    case 'supprimerEnfant': {
      const jours = [...new Set(planning.habitudes.filter((h) => h.enfantId === action.enfantId && h.plages.length).map((h) => h.jour))];
      const ponctuels = Object.values(planning.exceptions).filter((j) => action.enfantId in j).length;
      const efface = [
        jours.length ? `ses horaires habituels (${enumerer(jours.sort().map((j) => JOURS[j - 1] as string))})` : '',
        ponctuels ? `${ponctuels} jour${ponctuels > 1 ? 's' : ''} modifié${ponctuels > 1 ? 's' : ''}` : '',
        'ses jours passés',
      ].filter(Boolean);
      return [{ quand: 'Supprimer un enfant', ...qui, apres: 'à supprimer', note: `Seront effacés : ${enumerer(efface)}.`, danger: true }];
    }
    case 'changerJours':
      return groupes(action.dates).flatMap(([debut, fin]): LigneRecap[] => {
        const passe = debut < aujourdhui ? 'Cette date est déjà passée.' : undefined;
        if (debut === fin) {
          const avant = plagesDu(planning, action.enfantId, debut);
          const pareil = memesPlages(avant, action.plages);
          const note = [passe, pareil ? (avant.length ? 'C’était déjà le cas.' : 'Aucune garde n’était prévue ce jour-là.') : '']
            .filter(Boolean).join(' ');
          return [{
            quand: dateTitre(debut, aujourdhui), ...qui, apres: etat(action.plages, action.motif),
            ...(!pareil && avant.length && { avant: plagesEnClair(avant) }), ...(note && { note }),
          }];
        }
        const touches = action.dates.filter((d) => d >= debut && d <= fin && plagesDu(planning, action.enfantId, d).length);
        const n = touches.length;
        const note = action.plages.length ? passe
          : n ? `${n} jour${n > 1 ? 's' : ''} de garde retiré${n > 1 ? 's' : ''}.` : 'Aucune garde n’était prévue sur ces dates.';
        return [{ quand: periodeEnClair(debut, fin, aujourdhui), ...qui, apres: etat(action.plages, action.motif), ...(note && { note }) }];
      });
    case 'changerHabitude': {
      const anciens = action.jours.map((j) => {
        let d = action.depuis;
        while (((new Date(`${d}T00:00:00Z`).getUTCDay() || 7)) !== j) d = ajouterJours(d, 1);
        return habituel(planning, action.enfantId, d);
      });
      const premier = anciens[0] ?? [];
      const uniforme = anciens.every((a) => memesPlages(a, premier));
      return [{
        quand: joursEnClair(action.jours), ...qui, apres: action.plages.length ? plagesEnClair(action.plages) : 'ne vient plus',
        ...(uniforme && premier.length && !memesPlages(premier, action.plages) && { avant: plagesEnClair(premier) }),
        note: action.depuis > aujourdhui ? `À partir du ${dateEnClair(action.depuis, aujourdhui)}.` : 'Dès aujourd’hui.',
      }];
    }
    case 'annuler':
      return [];
  }
}

export function recapituler(planning: Planning, actions: Action[], aujourdhui: DateISO): LigneRecap[] {
  let courant = planning;
  return actions.flatMap((a) => {
    const lignes = decrire(courant, a, aujourdhui);
    courant = appliquer(courant, a);
    return lignes;
  });
}

export const ligneEnClair = (l: LigneRecap) =>
  `${l.quand} : ${l.prenom ? `${l.prenom}, ` : ''}${l.avant ? `${l.avant} devient ` : ''}${l.apres}`;
