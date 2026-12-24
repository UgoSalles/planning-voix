import { expect, test } from 'vitest';
import { appliquerTout } from '../planning/planning';
import { comprendre } from './comprendre';
import { AUJOURDHUI, PLANNING, enCourt } from './essais';
import type { Fil } from './types';

/** Une conversation : chaque phrase est rattachée à la précédente, validée ou encore affichée. */
function converser(phrases: string[], valider: boolean): string {
  let planning = PLANNING;
  let fil: Fil | undefined;
  let dernier = '';
  for (const phrase of phrases) {
    const r = comprendre(phrase, { planning, aujourdhui: AUJOURDHUI, fil });
    if (r.type === 'question') return `? ${r.question.texte}`;
    if (r.type !== 'actions') return `! ${phrase}`;
    dernier = enCourt(r.actions, planning);
    fil = { phrases: r.suite && fil ? [...fil.phrases, phrase] : [phrase], reponses: {}, ...(valider && { valide: planning }) };
    if (valider) planning = appliquerTout(planning, r.actions);
  }
  return dernier;
}

const EN_ATTENTE: [string[], string][] = [
  [['Léo lundi de 8h à 17h30', 'non, plutôt 9h'], 'Léo 11/01 9h–17h30'],
  [['Léo lundi de 8h à 17h30', 'plutôt 18h'], 'Léo 11/01 8h–18h'],
  [['Léo lundi de 8h à 17h30', 'non mardi'], 'Léo 12/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'non c’est Emma'], 'Emma 11/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'non pas Léo, Emma'], 'Emma 11/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'non, il part à 16h'], 'Léo 11/01 8h–16h'],
  [['Léo lundi de 8h à 17h30', 'non mardi', 'et plutôt 9h'], 'Léo 12/01 9h–17h30'],
  [['Demain Léo ne vient pas', 'non vendredi'], 'Léo 08/01 absent'],
  [['Demain Léo arrive à 9h', 'pardon 10h'], 'Léo 07/01 10h–17h'],
  [['Tom lundi 7h30 8h30 16h30 18h30', 'non 18h'], 'Tom 11/01 7h30–8h30 et 16h30–18h'],
  [['Tout le mois de janvier Léo 9h 16h', 'sauf le mercredi'],
    'Léo 04/01→05/01,07/01→08/01,11/01→12/01,14/01→15/01,18/01→19/01,21/01→22/01,25/01→26/01,28/01→29/01 9h–16h'],
];
const VALIDEES: [string[], string][] = [
  [['Léo lundi de 8h à 17h30', 'et pareil pour Emma'], 'Emma 11/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'Emma aussi'], 'Emma 11/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'et mardi aussi'], 'Léo 12/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'pareil mardi et jeudi'], 'Léo 07/01,12/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'la même chose pour Emma mardi'], 'Emma 12/01 8h–17h30'],
  [['Léo lundi de 8h à 17h30', 'et Emma de 9h à 16h'], 'Emma 11/01 9h–16h'],
  [['Léo lundi de 8h à 17h30', 'et mardi de 9h à 16h'], 'Léo 12/01 9h–16h'],
  [['Léo lundi de 8h à 17h30', 'non, plutôt 9h'], 'Léo 11/01 9h–17h30'],
  // Corrigé après Valider : lundi redevient comme avant.
  [['Léo lundi de 9h à 17h30', 'non mardi'], 'Léo 11/01 8h–17h | Léo 12/01 9h–17h30'],
  [['Demain Léo ne vient pas', 'et vendredi non plus'], 'Léo 08/01 absent'],
  [['Ajoute un enfant, Inès', 'elle vient lundi de 8h à 17h'], 'Inès 11/01 8h–17h'],
  // Une demande complète n'a rien à voir avec la précédente.
  [['Léo lundi de 8h à 17h30', 'Emma part à 15h vendredi'], 'Emma 08/01 9h–15h'],
  [['Léo lundi de 8h à 17h30', 'Emma part à 15h'], '? Quel jour ?'],
  [['Léo lundi de 8h à 17h30', 'annule'], 'annuler'],
];
test.each(EN_ATTENTE)('en attente : %s', (phrases, attendu) => { expect(converser(phrases, false)).toBe(attendu); });
test.each(VALIDEES)('validé : %s', (phrases, attendu) => { expect(converser(phrases, true)).toBe(attendu); });
