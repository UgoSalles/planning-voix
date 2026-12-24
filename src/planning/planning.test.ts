import { describe, expect, test } from 'vitest';
import { AUJOURDHUI, PLANNING } from '../comprehension/essais';
import { aujourdhuiParis, ferie, intervalle, jourSemaine, semaineDe } from './dates';
import { affluence, appliquer, appliquerTout, dateAccueil, gardesDu, plagesDu, plagesEnClair, planningVide } from './planning';
import { ligneEnClair, recapituler } from './recap';
import { depuisSauvegarde, migrer, versSauvegarde } from './stockage';

const qui = (date: string) => gardesDu(PLANNING, date).map((g) => `${g.enfant.prenom} ${plagesEnClair(g.plages)}`);

describe('planning', () => {
  test('les enfants d’un jour, triés par arrivée', () => {
    expect(qui('2027-01-12')).toEqual(['Tom 7h30–8h30 et 16h30–18h30', 'Léo 8h–17h', 'Emma 9h–16h30']);
    expect(qui('2027-01-10')).toEqual([]);
  });
  test('un changement daté ne touche que cette date', () => {
    const p = appliquer(PLANNING, { type: 'changerJours', enfantId: 'leo', dates: ['2027-01-13'], plages: [{ debut: 540, fin: 990 }] });
    expect(plagesEnClair(plagesDu(p, 'leo', '2027-01-13'))).toBe('9h–16h30');
    expect(plagesEnClair(plagesDu(p, 'leo', '2027-01-20'))).toBe('8h–17h');
  });
  test('un nouvel horaire habituel ne touche pas les jours passés', () => {
    const p = appliquer(PLANNING, { type: 'changerHabitude', enfantId: 'leo', jours: [1, 3], depuis: AUJOURDHUI, plages: [] });
    expect(plagesEnClair(plagesDu(p, 'leo', '2027-01-04'))).toBe('8h–17h');
    expect(plagesEnClair(plagesDu(p, 'leo', '2027-01-06'))).toBe('absent');
    expect(plagesEnClair(plagesDu(p, 'leo', '2027-01-11'))).toBe('absent');
  });
  test('enfants présents en même temps', () => {
    expect(affluence(gardesDu(PLANNING, '2027-01-12'))).toEqual({ nombre: 2, quand: [{ debut: 480, fin: 510 }, { debut: 540, fin: 1020 }] });
  });
  test('supprimer un enfant annonce ce qui sera effacé', () => {
    const [ligne] = recapituler(PLANNING, [{ type: 'supprimerEnfant', enfantId: 'tom' }], AUJOURDHUI);
    expect(ligne?.danger).toBe(true);
    expect(ligne?.note).toBe('Seront effacés : ses horaires habituels (mardi et jeudi) et ses jours passés.');
  });
  test('vacances : le récapitulatif compte les jours retirés', () => {
    const [ligne] = recapituler(PLANNING, [{ type: 'changerJours', enfantId: 'leo', dates: intervalle('2027-02-08', '2027-02-19'), plages: [], motif: 'vacances' }], AUJOURDHUI);
    expect(ligne && ligneEnClair(ligne)).toBe('Du lundi 8 février au vendredi 19 février : Léo, absent (vacances)');
    expect(ligne?.note).toBe('10 jours de garde retirés.');
  });
});

describe('dates', () => {
  test('le jour est celui de Paris', () => {
    expect(aujourdhuiParis(new Date('2027-01-05T23:30:00Z'))).toBe('2027-01-06');
    expect(aujourdhuiParis(new Date('2027-07-05T22:30:00Z'))).toBe('2027-07-06');
  });
  test('la semaine commence le lundi, même au changement d’heure', () => {
    expect(semaineDe('2027-03-28')).toEqual(intervalle('2027-03-22', '2027-03-28'));
  });
});

describe('sauvegarde', () => {
  test('aller et retour', () => {
    expect(depuisSauvegarde(versSauvegarde(PLANNING, AUJOURDHUI))).toEqual({ planning: PLANNING, date: AUJOURDHUI });
  });
  test('un planning de la version 1 garde toutes ses heures', () => {
    const { vacances: _pasEncore, ...ancien } = PLANNING;
    expect(migrer({ ...ancien, version: 1 })).toEqual(PLANNING);
    expect(migrer({ ...ancien, version: 2 })).toEqual(PLANNING);
  });
  test('vacances de la nounou : personne ces jours-là, et tout revient quand on les annule', () => {
    const dates = intervalle('2027-01-11', '2027-01-15');
    const p = appliquer(PLANNING, { type: 'changerVacances', dates, enVacances: true });
    expect(dates.flatMap((d) => gardesDu(p, d))).toEqual([]);
    expect(gardesDu(p, '2027-01-18')).toEqual(gardesDu(PLANNING, '2027-01-18'));
    expect(appliquer(p, { type: 'changerVacances', dates, enVacances: false })).toEqual(PLANNING);
    const [ligne] = recapituler(PLANNING, [{ type: 'changerVacances', dates, enVacances: true }], AUJOURDHUI);
    expect(ligne && ligneEnClair(ligne)).toBe('Du lundi 11 janvier au vendredi 15 janvier : Nounou, en vacances');
  });
  test('une petite phrase est gardée telle quelle, et reprise d’une sauvegarde', () => {
    const plages = [{ debut: 480, fin: 'après l’école' }];
    const p = appliquer(PLANNING, { type: 'changerHabitude', enfantId: 'leo', jours: [1], depuis: '2027-01-01', plages });
    expect(depuisSauvegarde(versSauvegarde(p, '2027-01-06')).planning).toEqual(p);
    expect(plagesDu(p, 'leo', '2027-01-11')).toEqual(plages);
    expect(() => migrer({ ...p, habitudes: [{ enfantId: 'leo', jour: 1, depuis: '2027-01-01', plages: [{ debut: 480, fin: '' }] }] })).toThrow('abîmé');
  });
  test('un fichier étranger ou abîmé est refusé', () => {
    expect(() => depuisSauvegarde('coucou')).toThrow('pas une sauvegarde');
    expect(() => depuisSauvegarde('{"a":1}')).toThrow('pas une sauvegarde');
    expect(() => migrer({ ...PLANNING, habitudes: [{ enfantId: 'x' }] })).toThrow('abîmé');
    expect(() => migrer({ ...PLANNING, version: 99 })).toThrow('plus récente');
  });
});

test('le week-end, l’appli ouvre sur la semaine qui arrive', () => {
  expect(dateAccueil(PLANNING, '2027-01-08')).toBe('2027-01-08'); // vendredi
  expect(dateAccueil(PLANNING, '2027-01-09')).toBe('2027-01-11');
  expect(dateAccueil(PLANNING, '2027-01-10')).toBe('2027-01-11');
  const samedi = appliquer(PLANNING, { type: 'changerJours', enfantId: 'leo', dates: ['2027-01-09'], plages: [{ debut: 480, fin: 720 }] });
  expect(dateAccueil(samedi, '2027-01-09')).toBe('2027-01-09');
  expect(dateAccueil(samedi, '2027-01-10')).toBe('2027-01-11');
});

describe('jours fériés', () => {
  test('dates fixes et mobiles', () => {
    expect(ferie('2027-01-01')).toBe('Jour de l’an');
    expect(ferie('2027-03-29')).toBe('Lundi de Pâques');
    expect(ferie('2027-05-06')).toBe('Ascension');
    expect(ferie('2027-05-17')).toBe('Lundi de Pentecôte');
    expect(ferie('2028-04-17')).toBe('Lundi de Pâques');
    expect(ferie('2027-01-04')).toBeUndefined();
  });
  test('personne un jour férié, sauf si la garde est demandée', () => {
    const base = appliquerTout(planningVide(), [
      { type: 'ajouterEnfant', id: 'leo', prenom: 'Léo' },
      { type: 'changerHabitude', enfantId: 'leo', jours: [1, 2, 3, 4, 5], depuis: '2026-09-01', plages: [{ debut: 480, fin: 1020 }] },
    ]);
    expect(gardesDu(base, '2027-01-01')).toHaveLength(0);
    expect(gardesDu(base, '2027-01-04')).toHaveLength(1);
    const demandee = appliquerTout(base, [{ type: 'changerJours', enfantId: 'leo', dates: ['2027-01-01'], plages: [{ debut: 480, fin: 1020 }] }]);
    expect(gardesDu(demandee, '2027-01-01')).toHaveLength(1);
  });
  test('un mois entier tient sur une ligne du récapitulatif', () => {
    const base = appliquerTout(planningVide(), [{ type: 'ajouterEnfant', id: 'leo', prenom: 'Léo' }]);
    const recap = (jours: number[]) => recapituler(base, [{
      type: 'changerJours', enfantId: 'leo', plages: [{ debut: 480, fin: 1020 }],
      dates: intervalle('2027-01-02', '2027-01-31').filter((d) => jours.includes(jourSemaine(d))),
    }], '2026-12-24').map((l) => l.quand);
    expect(recap([1, 2, 3, 4, 5])).toEqual(['Du lundi 4 janvier 2027 au vendredi 29 janvier 2027']);
    expect(recap([1, 4])).toEqual(['Lundis et jeudis, du 4 janvier 2027 au 28 janvier 2027']);
  });
});
