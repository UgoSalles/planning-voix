import { expect, test } from 'vitest';
import { hauteurJour, repartir } from './repartir';

const IPHONE_13 = { largeur: 322, hauteur: 606 };
// Largeurs à 16 px : un passage tient dans une colonne, deux passages prennent la ligne.
const mesurer = (e: string, taille: number) => (e.startsWith('2') ? 245 : 150) * (taille / 16);
const jour = (simples: number, doubles = 0) => [...Array.from({ length: doubles }, (_, i) => `2-${i}`), ...Array.from({ length: simples }, (_, i) => `1-${i}`)];
const semaine = (...j: string[][]) => repartir(j, IPHONE_13, mesurer);
const hauteur = (r: ReturnType<typeof semaine>) => r.jours.reduce((s, j) => s + hauteurJour(j.lignes.length, r.taille), 0);

test('quatre enfants chaque jour : un par ligne, en grand', () => {
  const r = semaine(jour(4), jour(4), jour(4), jour(4), jour(4));
  expect(r.taille).toBe(20);
  expect(r.jours.every((j) => j.colonnes === 1 && j.lignes.length === 4)).toBe(true);
});
test('sept enfants chaque jour, dont trois en deux passages : tout le monde est visible', () => {
  const r = semaine(jour(4, 3), jour(4, 3), jour(4, 3), jour(4, 3), jour(4, 3));
  expect(r.taille).toBeGreaterThanOrEqual(16);
  expect(r.jours.every((j) => j.reste === 0 && j.lignes.flat().length === 7)).toBe(true);
  expect(hauteur(r)).toBeLessThanOrEqual(606);
});
test('au-delà, le texte reste à 16 px, rien ne dépasse et le reste est compté', () => {
  const r = semaine(jour(2, 9), jour(1), jour(12, 4), jour(3), jour(0, 7));
  expect(r.taille).toBe(16);
  expect(hauteur(r)).toBeLessThanOrEqual(606);
  expect(r.jours.map((j) => j.lignes.flat().length + j.reste)).toEqual([11, 1, 16, 3, 7]);
  expect(r.jours.some((j) => j.reste > 0)).toBe(true);
});
