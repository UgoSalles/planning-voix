import { describe, expect, test } from 'vitest';
import { planningVide } from '../planning/planning';
import { recapituler, ligneEnClair } from '../planning/recap';
import { comprendre, repondre } from './comprendre';
import { AUJOURDHUI, PLANNING, enCourt, lire } from './essais';

/** Pose la phrase, répond à la voix à chaque question, rend le résultat. */
function dialogue(phrase: string, ...dits: string[]): string {
  const reponses: Record<string, string> = {};
  for (const dit of [...dits, null]) {
    const r = comprendre(phrase, { planning: PLANNING, aujourdhui: AUJOURDHUI }, reponses);
    if (r.type === 'actions') return enCourt(r.actions);
    if (r.type === 'ecrirePrenom') return `écrire ${r.prenom}`;
    if (r.type === 'incompris') return `! ${r.message}`;
    if (dit === null) return `? ${r.question.texte}`;
    const valeur = repondre(r.question, dit);
    if (valeur === null) return `pas une réponse : ${dit}`;
    reponses[r.question.cle] = valeur;
  }
  return '';
}

describe('réponses à la voix', () => {
  test.each<[string, string[], string]>([
    ['demain Théo arrive à 9h', ['oui'], 'Léo 07/01 9h–17h'],
    ['demain Théo arrive à 9h', ['Léo'], 'Léo 07/01 9h–17h'],
    ['demain Théo vient de 9h à 12h', ['non, ajouter Théo'], '+Théo | Théo 07/01 9h–12h'],
    ['mercredi 14 Léo ne vient pas', ['le 13'], 'Léo 13/01 absent'],
    ['mercredi 14 Léo ne vient pas', ['jeudi'], 'Léo 14/01 absent'],
    ['le 4 Léo ne vient pas', ['en février'], 'Léo 04/02 absent'],
    ['le 4 Léo ne vient pas', ['le deuxième'], 'Léo 04/02 absent'],
    ['mercredi Léo ne vient pas', ["mercredi 13"], 'Léo 13/01 absent'],
    ['Emma vient demain', ['de neuf heures à midi'], 'Emma 07/01 9h–12h'],
    ['demain Emma arrive à 9h', ['dix-sept heures'], 'Emma 07/01 9h–17h'],
    ['demain Emma arrive à 9h', ['5 heures'], 'Emma 07/01 9h–17h'],
    ['Emma ne vient pas', ['vendredi'], 'Emma 08/01 absent'],
    ['Emma ne vient pas', ['demain'], 'Emma 07/01 absent'],
    ['Emma ne vient plus le mardi', ['tous les mardis'], 'Emma ma absent'],
    ['Emma ne vient plus le mardi', ['seulement mardi'], 'Emma 12/01 absent'],
    ['Léo vient du lundi au vendredi de 8h à 18h', ['toutes les semaines'], 'Léo lu+ma+me+je+ve 8h–18h'],
    ['Léo vient du lundi au vendredi de 8h à 18h', ['une seule fois'], 'Léo 11/01→15/01 8h–18h'],
    ['ajoute un enfant', ['il s\'appelle Hugo'], '+Hugo'],
    ['ne vient pas demain', ['Emma'], 'Emma 07/01 absent'],
    ['Emma ne vient plus', ['plus du tout'], 'Emma lu+ma+ve absent'],
    ['demain Léo part plus tôt', ['16h'], 'Léo 07/01 8h–16h'],
  ])('%s → %j', (phrase, dits, attendu) => { expect(dialogue(phrase, ...dits)).toBe(attendu); });
});

describe('contexte', () => {
  test('sans date, la phrase vise le jour ouvert', () => {
    expect(lire('Léo part à 16h', { jourOuvert: '2027-01-14' })).toBe('Léo 14/01 8h–16h');
    expect(lire('Léo part à 16h demain', { jourOuvert: '2027-01-14' })).toBe('Léo 07/01 8h–16h');
  });
  test('planning vide', () => {
    const planning = planningVide();
    expect(lire('demain Hugo vient de 8h à 17h', { planning })).toBe('? Je ne connais pas Hugo. Qui est-ce ? [Ajouter Hugo]');
    expect(lire('Ajoute Hugo', { planning })).toBe('+Hugo');
    expect(lire('', { planning })).toBe('! Je n’ai rien entendu pour le planning.');
  });
  test('une maladie est notée comme une simple absence', () => {
    const r = comprendre('Emma est malade vendredi', { planning: PLANNING, aujourdhui: AUJOURDHUI });
    expect(JSON.stringify(r)).not.toMatch(/malad/i);
  });
  test('les heures devinées et les mots ignorés sont signalés', () => {
    const notes = (phrase: string) => {
      const r = comprendre(phrase, { planning: PLANNING, aujourdhui: AUJOURDHUI });
      return r.type === 'actions' ? r.notes : r;
    };
    expect(notes('vendredi Emma part à 4 heures')).toEqual(['J’ai compris 16h pour « 4h ».']);
    expect(notes('demain Léo part à 16h avec son parapluie')).toEqual(['Je n’ai pas tenu compte de : « parapluie ».']);
  });
  test('récapitulatif du cahier des charges', () => {
    const r = comprendre('Mercredi 13 Léo vient de 9h à 16h30', { planning: PLANNING, aujourdhui: AUJOURDHUI });
    if (r.type !== 'actions') throw new Error('actions attendues');
    expect(recapituler(PLANNING, r.actions, AUJOURDHUI).map(ligneEnClair)).toEqual(['Mercredi 13 janvier : Léo, 8h–17h devient 9h–16h30']);
  });
});
