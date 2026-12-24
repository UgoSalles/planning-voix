// Planning fictif et écriture courte des résultats, partagés par les tests.

import { ajouterJours } from '../planning/dates';
import { appliquerTout, plagesEnClair, planningVide } from '../planning/planning';
import type { Action, Planning } from '../planning/types';
import { comprendre } from './comprendre';
import type { Reponses } from './types';

const h = (heures: number, minutes = 0) => heures * 60 + minutes;

/** Un mercredi. */
export const AUJOURDHUI = '2027-01-06';

export const PLANNING: Planning = appliquerTout(planningVide(), [
  { type: 'ajouterEnfant', id: 'leo', prenom: 'Léo' },
  { type: 'ajouterEnfant', id: 'emma', prenom: 'Emma' },
  { type: 'ajouterEnfant', id: 'tom', prenom: 'Tom' },
  { type: 'changerHabitude', enfantId: 'leo', jours: [1, 2, 3, 4, 5], depuis: '2026-09-01', plages: [{ debut: h(8), fin: h(17) }] },
  { type: 'changerHabitude', enfantId: 'emma', jours: [1, 2, 5], depuis: '2026-09-01', plages: [{ debut: h(9), fin: h(16, 30) }] },
  {
    type: 'changerHabitude', enfantId: 'tom', jours: [2, 4], depuis: '2026-09-01',
    plages: [{ debut: h(7, 30), fin: h(8, 30) }, { debut: h(16, 30), fin: h(18, 30) }],
  },
]);

const court = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}${d.startsWith('2027') ? '' : `/${d.slice(0, 4)}`}`;

function dates(liste: string[]): string {
  const groupes: string[][] = [];
  for (const d of liste) {
    const g = groupes.at(-1);
    if (g && ajouterJours(g.at(-1) as string, 1) === d) g.push(d);
    else groupes.push([d]);
  }
  return groupes.map((g) => (g.length > 1 ? `${court(g[0] as string)}→${court(g.at(-1) as string)}` : court(g[0] as string))).join(',');
}

export function enCourt(actions: Action[], planning = PLANNING): string {
  const noms = new Map(planning.enfants.map((e) => [e.id, e.prenom]));
  return actions.map((a) => {
    switch (a.type) {
      case 'ajouterEnfant': noms.set(a.id, a.prenom); return `+${a.prenom}`;
      case 'renommerEnfant': return `${noms.get(a.enfantId)}=${a.prenom}`;
      case 'supprimerEnfant': return `-${noms.get(a.enfantId)}`;
      case 'changerJours': return `${noms.get(a.enfantId)} ${dates(a.dates)} ${a.motif ?? plagesEnClair(a.plages)}`;
      case 'changerHabitude':
        return `${noms.get(a.enfantId)} ${a.jours.map((j) => ['lu', 'ma', 'me', 'je', 've', 'sa', 'di'][j - 1]).join('+')} ${plagesEnClair(a.plages)}`
          + (a.depuis === AUJOURDHUI ? '' : ` dès ${court(a.depuis)}`);
      case 'changerVacances': return `Nounou ${dates(a.dates)} ${a.enVacances ? 'vacances' : 'travaille'}`;
      case 'annuler': return 'annuler';
    }
  }).join(' | ');
}

export function lire(phrase: string, options: { reponses?: Reponses; jourOuvert?: string; planning?: Planning } = {}): string {
  const r = comprendre(phrase, { planning: options.planning ?? PLANNING, aujourdhui: AUJOURDHUI, jourOuvert: options.jourOuvert }, options.reponses);
  if (r.type === 'actions') return enCourt(r.actions);
  if (r.type === 'ecrirePrenom') return `écrire ${r.prenom}${r.enfantId ? '' : ' (nouveau)'}`;
  if (r.type === 'question') return `? ${r.question.texte} [${r.question.choix.map((c) => c.libelle).join(' / ')}]`;
  return `! ${r.message}`;
}
