import { expect, test } from 'vitest';
import { hauteurJour, repartir } from './repartir';

const IPHONE_13 = { largeur: 330, hauteur: 671 };
// À 16 px : prénom 50, heures 90 par passage.
const mesurer = (e: string, taille: number) => ({
  prenom: 50 * (taille / 16),
  heures: Array.from({ length: e.startsWith('2') ? 2 : 1 }, () => 90 * (taille / 16)),
});
const jour = (simples: number, doubles = 0) => [
  ...Array.from({ length: doubles }, (_, i) => `2-${i}`), ...Array.from({ length: simples }, (_, i) => `1-${i}`),
];
const semaine = (...j: string[][]) => repartir(j.map((x, n) => x.map((e) => `${e}@${n}`)), IPHONE_13, mesurer);
const hauteur = (r: ReturnType<typeof semaine>) => r.jours.reduce((s, j) => s + hauteurJour(j.lignes.length + (j.reste ? 1 : 0), r.reglage), 0);
const visibles = (r: ReturnType<typeof semaine>) => r.jours.map((j) => j.lignes.flat().length);

test('quatre enfants chaque jour : un par ligne, en grand', () => {
  const r = semaine(jour(4), jour(4), jour(4), jour(4), jour(4));
  expect(r.reglage.taille).toBe(20);
  expect(r.jours.every((j) => j.lignes.length === 4)).toBe(true);
});
test('sept enfants chaque jour, dont trois en deux passages : tout le monde est visible', () => {
  const r = semaine(...Array.from({ length: 5 }, () => jour(4, 3)));
  expect(visibles(r)).toEqual([7, 7, 7, 7, 7]);
  expect(hauteur(r)).toBeLessThanOrEqual(671);
});
test('sept enfants deux ou trois jours par semaine : encore un par ligne', () => {
  const r = semaine(jour(5, 2), jour(5, 2), jour(1), jour(6), jour(4));
  expect(r.moities).toBe(1);
  expect(visibles(r)).toEqual([7, 7, 1, 6, 4]);
  expect(hauteur(r)).toBeLessThanOrEqual(671);
});
test('au-delà, le texte reste à 16 px, rien ne dépasse et le reste est compté', () => {
  const r = semaine(jour(2, 9), jour(1), jour(12, 4), jour(3), jour(0, 7));
  expect(r.reglage.taille).toBe(16);
  expect(hauteur(r)).toBeLessThanOrEqual(671);
  expect(r.jours.map((j, i) => (visibles(r)[i] as number) + j.reste)).toEqual([11, 1, 16, 3, 7]);
  expect(r.jours.some((j) => j.reste > 0)).toBe(true);
});

// Une petite phrase à la place d'une heure : 145 à 16 px, ou 400 pour une très longue.
const avecPhrases = (...j: string[][]) => repartir(j.map((x, n) => x.map((e) => `${e}@${n}`)), IPHONE_13, (e, taille) => {
  const m = mesurer(e, taille);
  return e.startsWith('p') || e.startsWith('longue') ? { ...m, heures: [(e.startsWith('p') ? 145 : 400) * (taille / 16)], phrase: true } : m;
});
test('sept enfants chaque jour, dont trois avec une petite phrase : tout tient sans défiler', () => {
  const r = avecPhrases(...Array.from({ length: 5 }, () => ['p0', 'p1', 'p2', ...jour(4)]));
  expect(r.defile).toBe(false);
  expect(visibles(r)).toEqual([7, 7, 7, 7, 7]);
  expect(hauteur(r)).toBeLessThanOrEqual(671);
});
test('sept petites phrases chaque jour : tout le monde reste visible, la semaine défile', () => {
  const r = avecPhrases(...Array.from({ length: 5 }, () => Array.from({ length: 7 }, (_, i) => `p${i}`)));
  expect(r.defile).toBe(true);
  expect(visibles(r)).toEqual([7, 7, 7, 7, 7]);
});
test('une phrase très longue passe sur deux lignes sans réduire le texte des autres', () => {
  const r = avecPhrases(['longue', ...jour(2)], jour(2));
  expect(r.reglage.taille).toBe(20);
  expect(r.jours[0]?.doubles).toEqual([true, false, false]);
});
