import { describe, expect, test } from 'vitest';
import { suite } from '../planning/dates';
import { appliquerTout } from '../planning/planning';
import { PLANNING, lire } from './essais';
import { PHRASES, PHRASES_A_L_AVEUGLE, PHRASES_A_L_AVEUGLE_2, PHRASES_AJOUT, PHRASES_DU_MOTEUR, PHRASES_FIN_VACANCES, PHRASES_LIBRES, PHRASES_VACANCES, PHRASES_VRAC } from './phrases';

describe('phrases d’essai', () => {
  test.each(PHRASES)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
describe('phrases à l’aveugle', () => {
  test.each([...PHRASES_A_L_AVEUGLE, ...PHRASES_A_L_AVEUGLE_2])('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
describe('phrases dites en vrac', () => {
  test.each(PHRASES_VRAC)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
describe('transcriptions du moteur vocal', () => {
  test.each(PHRASES_VACANCES)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
  test.each(PHRASES_FIN_VACANCES)('%s', (phrase, attendu) => {
    const planning = appliquerTout(PLANNING, [
      { type: 'changerVacances', dates: [...suite('2027-02-08', 12), ...suite('2027-04-05', 5)], enVacances: true },
      { type: 'changerJours', enfantId: 'leo', dates: suite('2027-01-11', 5), plages: [], motif: 'vacances' },
    ]);
    expect(lire(phrase, { planning })).toBe(attendu);
  });
  test.each(PHRASES_LIBRES)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
  test.each(PHRASES_AJOUT)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
  test.each(PHRASES_DU_MOTEUR)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
