import { expect, test } from 'vitest';
import { ajouterJours, suite } from '../planning/dates';
import { planningVide } from '../planning/planning';
import type { Etat } from '../planning/stockage';
import { ETAPES, faireEtape } from './tuto';

// Les phrases du tuto doivent marcher du premier coup, quel que soit le jour où on l'ouvre.
test.each([...suite('2027-01-04', 7), '2026-12-31', '2027-02-28', ajouterJours('2027-03-28', 1)])('le tuto se déroule en entier le %s', (aujourdhui) => {
  let etat: Etat = { planning: planningVide(), historique: [] };
  for (const etape of ETAPES) {
    if (!etape.phrase) continue;
    expect(etape.reussie({ etat, jour: null })).toBe(false);
    etat = faireEtape(etat, etape, aujourdhui);
    expect(etape.reussie({ etat, jour: null })).toBe(true);
  }
});
