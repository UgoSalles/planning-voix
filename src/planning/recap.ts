import type { DateISO } from './dates';
import { JOURS, ajouterJours, dateEnClair, dateTitre, enumerer, estOuvre, ferie, intervalle, jourSemaine, periodeEnClair } from './dates';
import { NOUNOU, appliquer, enVacances, gardesDu, habituel, memesPlages, plagesDu, plagesEnClair } from './planning';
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

/** Les dates qui se suivent, réunies en périodes. `ouvres` : par-dessus les week-ends et les jours fériés. */
export function groupes(dates: DateISO[], ouvres = false): [DateISO, DateISO][] {
  const resultat: [DateISO, DateISO][] = [];
  for (const d of [...dates].sort()) {
    const dernier = resultat.at(-1);
    let suivante = dernier && ajouterJours(dernier[1], 1);
    while (ouvres && suivante && suivante < d && !estOuvre(suivante)) suivante = ajouterJours(suivante, 1);
    if (dernier && suivante === d) dernier[1] = d;
    else resultat.push([d, d]);
  }
  return resultat;
}
/**
 * Un mois entier, ou « tous les lundis de janvier », tient sur une ligne : les jours de la semaine
 * concernés, ou rien si les dates ne suivent pas ce rythme.
 */
function rythme(dates: DateISO[]): number[] | null {
  const tries = [...dates].sort();
  const [debut, fin] = [tries[0], tries.at(-1)];
  if (!debut || !fin || tries.length < 4) return null;
  const jours = [...new Set(tries.map(jourSemaine))].sort();
  const attendues = intervalle(debut, fin).filter((d) => jours.includes(jourSemaine(d)) && !ferie(d));
  return jours.length < 7 && attendues.join() === tries.join() ? jours : null;
}
function enLignes(dates: DateISO[]): [DateISO, DateISO][] {
  const tries = [...dates].sort();
  return rythme(tries) ? [[tries[0] as DateISO, tries.at(-1) as DateISO]] : groupes(tries);
}
/** « Du lundi 4 janvier au vendredi 29 janvier », ou « Lundis et jeudis, du 4 janvier au 28 janvier ». */
function periodeDite(dates: DateISO[], debut: DateISO, fin: DateISO, aujourdhui: DateISO): string {
  const periode = periodeEnClair(debut, fin, aujourdhui);
  const jours = rythme(dates);
  if (!jours || jours.join() === '1,2,3,4,5' || !jourSaute(dates, debut, fin)) return periode;
  const noms = enumerer(jours.map((j) => `${JOURS[j - 1]}s`));
  const sansNom = (d: DateISO) => dateEnClair(d, aujourdhui).replace(/^\S+ /, '');
  return `${noms.charAt(0).toUpperCase()}${noms.slice(1)}, du ${sansNom(debut)} au ${sansNom(fin)}`;
}
const jourSaute = (dates: DateISO[], debut: DateISO, fin: DateISO) => {
  const dedans = dates.filter((d) => d >= debut && d <= fin).length;
  return dedans > 1 && dedans < (Date.parse(fin) - Date.parse(debut)) / 86_400_000 + 1;
};
const SANS_REPOS = 'Sans les week-ends ni les jours fériés.';

const joursEnClair = (jours: number[]) => `Tous les ${enumerer([...jours].sort().map((j) => `${JOURS[j - 1]}s`))}`;
const etat = (plages: Plage[], motif?: string) => (plages.length ? plagesEnClair(plages) : motif ? `absent (${motif})` : 'absent');

export const COULEUR_NOUNOU = -1;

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
      return enLignes(action.dates).flatMap(([debut, fin]): LigneRecap[] => {
        const passe = debut < aujourdhui ? 'Cette date est déjà passée.'
          : action.plages.length && action.dates.some((d) => d >= debut && d <= fin && enVacances(planning, d)) ? 'La nounou est en vacances à cette date.' : undefined;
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
        const repos = jourSaute(action.dates, debut, fin) && rythme(action.dates)?.length === 5 ? SANS_REPOS : '';
        const note = action.plages.length ? [fin < aujourdhui ? passe : '', repos].filter(Boolean).join(' ')
          : n ? `${n} jour${n > 1 ? 's' : ''} de garde retiré${n > 1 ? 's' : ''}.` : 'Aucune garde n’était prévue sur ces dates.';
        return [{ quand: periodeDite(action.dates, debut, fin, aujourdhui), ...qui, apres: etat(action.plages, action.motif), ...(note && { note }) }];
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
    case 'changerVacances':
      return enLignes(action.dates).map(([debut, fin]): LigneRecap => {
        const n = action.dates.filter((d) => d >= debut && d <= fin && gardesDu(planning, d).length).length;
        const note = !action.enVacances ? 'Les enfants reviennent comme prévu.'
          : n ? `${n} jour${n > 1 ? 's' : ''} de garde en moins. Les horaires des enfants sont gardés pour après.` : '';
        return {
          quand: debut === fin ? dateTitre(debut, aujourdhui) : periodeDite(action.dates, debut, fin, aujourdhui),
          prenom: NOUNOU, couleur: COULEUR_NOUNOU, apres: action.enVacances ? 'en vacances' : 'plus en vacances', ...(note && { note }),
        };
      });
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
