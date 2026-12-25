import { describe, expect, test } from 'vitest';
import { lire } from './essais';
import { PAROLES } from './paroles';

/** Le moteur vocal met peu de ponctuation : chaque parole doit aussi passer sans. */
const sansPonctuation = (s: string) => s.replace(/[.,!?;:]/g, '').replace(/ {2,}/g, ' ').trim();
const enOrdre = (s: string) => s.split(' | ').sort().join(' | ');

describe('paroles libres', () => {
  test.each(PAROLES)('%s', (parole, attendu) => {
    for (const dit of [parole, sansPonctuation(parole)]) {
      const obtenu = lire(dit);
      if (attendu === '!') expect(obtenu).toMatch(/^!/);
      else expect(enOrdre(obtenu)).toBe(enOrdre(attendu));
    }
  });
});
