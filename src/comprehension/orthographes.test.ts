// Un prénom enregistré, entendu avec une autre orthographe, désigne toujours cet enfant, sans question.
import { expect, test } from 'vitest';
import { appliquerTout, planningVide } from '../planning/planning';
import { AUJOURDHUI } from './essais';
import { comprendre } from './comprendre';

const PAREILS = `Charlie Charly Charli|Mathis Matisse Matis Mathys Matys|Yanis Yannis Yaniss Yanisse|Nathan Natan Nattan|Chloé Cloé Kloé|Maëlys Maélis Maëlis Maélisse|Lina Lyna Leena
Inès Ines Innès Inesse|Noah Noa|Loan Lohan Loane|Timothé Timothée Timoté|Alicia Alissia Alycia|Hugo Ugo|Éline Elyne Héline|Théo Téo|Lou Loup|Margaux Margot Margo|Eliott Elliot Éliot Eliot Héliotte
Raphaël Rafaël Raphael|Sarah Sara|Sacha Sasha|Kylian Killian Kilian Kyllian|Ilyes Iliès Ilyès Ilyess|Rémi Rémy|Lilou Lylou|Éléna Elena Helena|Liam Lyam|Maxence Maxance|Camille Kamille|Quentin Kentin
Erwan Erwann|Mohamed Mohammed|Axel Axelle|Emma Ema Hemma|Tiago Thiago|Célia Sélia|Mickaël Michaël Mikaël|Baptiste Batiste|Christophe Cristophe|Soan Sohan Swan Swann|Nolan Nolhan Nolane|Ethan Étan Éthane
Titouan Titouane Titwan|Emmy Émy|Anaïs Anaïss Annaïs|Jade Jad Jades|Léo Léau Leo|Tom Tome Thom|Louise Louize|Zoé Zoë Zoée|Manon Mannon|Lucas Lukas Luca|Nina Nyna|Alix Alyx|Yann Yan Ian|Joséphine Josephine|Philippe Filipe
Enzo Henzo Enzzo|Aymeric Emeric Émeric|Gaëtan Gaétan|Côme Comme Kome|Maël Maëlle Mael|Agathe Agate|Capucine Kapucine|Clément Clémant|Élise Elyse|Lana Lanna|Jules Jule|Rayan Ryan Rayane|Milo Mylo|Noémie Noémi|Constance Constence
Dylan Dilan|Elsa Helsa|Marie Mari|Océane Osséane|Romane Romanne|Victoire Victoir|Gabin Gabain|Isaac Izak Isaak|Naïm Naim|Lily Lili Lilly|Mya Mia|Aïcha Aisha|Eden Édène|Adam Adan`
  .split(/[|\n]/).map((l) => l.trim().split(' ') as [string, ...string[]]);
const cas = PAREILS.flatMap((g) => g.flatMap((a) => g.filter((b) => b !== a).map((b) => [a, b] as [string, string])));

const COMMANDES: [string, (n: string) => string][] = [
  ['horaire', (n) => `Demain, ${n} vient de 8h à 17h`],
  ['absence', (n) => `${n} ne vient pas vendredi`],
  ['départ', (n) => `Lundi ${n} part à 16h`],
  ['habitude', (n) => `${n} vient tous les lundis et mardis de 8h à 17h`],
  ['vacances', (n) => `${n} est en vacances du 8 au 19 février`],
  ['à la place', (n) => `Vendredi, c'est Zélie à la place de ${n}`],
  ['à deux', (n) => `Demain Zélie et ${n} partent à 16h`],
  ['minuscule', (n) => `demain ${n.toLowerCase()} arrive à 9h`],
  ['supprimer', (n) => `Supprime ${n}`],
  ['renommer', (n) => `Renomme ${n} en Bob`],
  ['corriger', (n) => `Corrige le prénom de ${n}`],
  ['ajouter', (n) => `Ajoute un enfant, ${n}`],
];
const AUTRES = ['Zélie', 'Bruno'];

test.each(COMMANDES)('%s', (_nom, dire) => {
  const rates: string[] = [];
  for (const [enregistre, entendu] of cas) {
    const prenoms = [...AUTRES, enregistre];
    const planning = appliquerTout(planningVide(), prenoms.flatMap((prenom) => [
      { type: 'ajouterEnfant' as const, id: prenom, prenom },
      { type: 'changerHabitude' as const, enfantId: prenom, jours: [1, 2, 3, 4, 5], depuis: '2026-09-01', plages: [{ debut: 510, fin: 1050 }] },
    ]));
    const contexte = { planning, aujourdhui: AUJOURDHUI };
    const voulu = JSON.stringify(comprendre(dire(enregistre), contexte));
    const obtenu = JSON.stringify(comprendre(dire(entendu), contexte));
    if (obtenu !== voulu) rates.push(`${enregistre} entendu ${entendu} : ${obtenu.slice(0, 150)}`);
  }
  expect(rates).toEqual([]);
});

const DIFFERENTS = `Louis Louise|Martin Martine|Simon Simone|Jean Jeanne|Julien Julia|Clément Clémence|Théo Léo|Emma Emmy|Noé Noah|Lina Léna|Elio Elliot|Gabin Gabriel|Lou Louis|Alice Alicia|Tom Thomas|Marin Marine|Valentin Valentine|Mila Milan`
  .split('|').map((l) => l.split(' ') as [string, string]);
test.each(DIFFERENTS)('%s et %s sont deux prénoms différents', (a, b) => {
  for (const [enregistre, dit] of [[a, b], [b, a]] as [string, string][]) {
    const planning = appliquerTout(planningVide(), [{ type: 'ajouterEnfant', id: 'x', prenom: enregistre }]);
    const contexte = { planning, aujourdhui: AUJOURDHUI };
    expect(comprendre(`Demain ${dit} vient de 8h à 17h`, contexte).type).toBe('question');
    expect(comprendre(`Ajoute un enfant, ${dit}`, contexte)).toMatchObject({ type: 'actions', actions: [{ type: 'ajouterEnfant', prenom: dit }] });
    expect(comprendre(`Ajoute un enfant, ${enregistre}`, contexte)).toEqual({ type: 'incompris', message: `${enregistre} est déjà dans la liste.` });
  }
});
