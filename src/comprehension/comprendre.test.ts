import { describe, expect, test } from 'vitest';
import { lire } from './essais';
import { PHRASES, PHRASES_A_L_AVEUGLE, PHRASES_A_L_AVEUGLE_2, PHRASES_AJOUT, PHRASES_DU_MOTEUR, PHRASES_LIBRES } from './phrases';

describe('phrases d’essai', () => {
  test.each(PHRASES)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
describe('phrases à l’aveugle', () => {
  test.each([...PHRASES_A_L_AVEUGLE, ...PHRASES_A_L_AVEUGLE_2])('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
describe('transcriptions du moteur vocal', () => {
  test.each(PHRASES_LIBRES)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
  test.each(PHRASES_AJOUT)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
  test.each(PHRASES_DU_MOTEUR)('%s', (phrase, attendu) => { expect(lire(phrase)).toBe(attendu); });
});
