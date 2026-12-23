// Les ordres sur la liste des enfants et l'annulation : ajouter, écrire autrement, supprimer.

import type { Enfant } from '../planning/types';
import { aplatir, prenomProche } from './jetons';
import { sansAccent } from './texte';

export type Commande =
  | { type: 'annuler' }
  | { type: 'supprimer'; prenom: string }
  | { type: 'ecrire'; prenom: string; nouveau: string }
  | { type: 'ajouter'; prenom: string; reste: string; nomRetire?: string }
  | { type: 'ajouterSansPrenom' };

const LETTRES: Record<string, string> = {
  be: 'b', ce: 'c', de: 'd', effe: 'f', eff: 'f', ge: 'g', ache: 'h', hache: 'h', ji: 'j', gi: 'j', ka: 'k', cas: 'k', elle: 'l', ailes: 'l', aile: 'l',
  aime: 'm', emme: 'm', haine: 'n', enne: 'n', eau: 'o', oh: 'o', au: 'o', pe: 'p', cul: 'q', ku: 'q', erre: 'r', air: 'r', esse: 's', est: 's', te: 't', the: 't',
  hue: 'u', eu: 'u', ve: 'v', ixe: 'x', zede: 'z', y: 'y', heu: 'e', euh: 'e', et: 'é',
};
const ACCENTS: Record<string, string> = { aigu: '\u0301', grave: '\u0300', circonflexe: '\u0302', trema: '\u0308', cedille: '\u0327' };

export const enPrenom = (mot: string) =>
  mot.toLowerCase().split('-').map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join('-').normalize('NFC');

/** « L, É, O » ou « elle, e accent aigu, o ». Rend null si ce ne sont pas des lettres. */
export function epeler(texte: string): string | null {
  const mots = texte.toLowerCase()
    .replace(/double[- ]?v[ée]?/g, ' w ').replace(/i[- ]grec/g, ' y ').replace(/accent |avec un |avec une /g, ' ')
    .replace(/trait d['’]union|tiret/g, ' - ').match(/[\p{L}]+|-|\d/gu) ?? [];
  let resultat = '';
  let doubler = false;
  const poser = (l: string) => { resultat += doubler ? l + l : l; doubler = false; };
  for (const mot of mots) {
    const plat = sansAccent(mot);
    const accent = ACCENTS[plat];
    if (accent) resultat += accent;
    else if (mot === '2' || mot === 'deux' || mot === 'double') doubler = true;
    else if (mot.length === 1) poser(mot);
    else if (LETTRES[plat]) poser(LETTRES[plat]);
    else if (mots.length === 1 && plat.length > 1) return enPrenom(mot);
    else if (plat.length <= 6 && !/[aeiouy]/.test(plat)) poser(mot);
    else return null;
  }
  const propre = resultat.normalize('NFC').replace(/^-+|-+$/g, '');
  return propre.length > 1 ? enPrenom(propre) : null;
}

const DEBUT = "^(?:(?:euh|alors|bon|ben|bah|donc|ok|du coup|en fait|s'il te plait|tu peux|peux-tu|je veux|je voudrais|il faut)[ ,]+)*";
const FIN = "(?:[ ,]+(?:s'il te plait|merci|stp))?[ .!?]*$";
const OTER = "(?:supprimer?|effacer?|enlever?|retirer?)(?:[- ]moi)?";
const NOM = "([a-z][a-z'-]*[a-z])";

const ANNULER = new RegExp(
  `${DEBUT}(?:(?:annuler?|defai(?:s|re)|effacer?|supprimer?|enlever?|retirer?)(?:[- ]moi)?(?: (?:ca|tout ca|cela|(?:la|le|ma|mon|les) (?:toute )?(?:dernier(?:e|es|s)?|precedente?)(?: [a-z']+){0,6}|ce que (?:je viens|j'ai)(?: [a-z']+){0,6}|(?:la|cette) (?:modification|modif)|le changement))|annuler?|reviens en arriere|retour en arriere|remets? comme avant)${FIN}`,
);
const SUPPRIMER = [
  new RegExp(`${DEBUT}${OTER},? (?:completement |definitivement )?(?:l'enfant |le petit |la petite |le prenom )?${NOM}(?: (?:de la liste|du planning|de l'appli|de l'application|des enfants|completement|definitivement|pour toujours))*${FIN}`),
  new RegExp(`${DEBUT}je (?:ne )?garde plus (?:du tout )?${NOM}(?: du tout)?${FIN}`),
];
const ECRIRE = [
  new RegExp(`${DEBUT}(?:le prenom )?(?:de )?${NOM},? (?:ca )?(?:s'ecrit|s'epelle|secrit|sepelle)(?: comme ca)?[ ,:]+(.+)$`),
  new RegExp(`${DEBUT}(?:renommer?|corriger?|change(?:r)? le prenom d[e'] ?|corriger? le prenom d[e'] ?) ?${NOM} (?:en|par) (.+)$`),
  new RegExp(`${DEBUT}(?:le petit |la petite )?${NOM} s'appelle (?:en fait |en realite |plutot )?([a-z-]+)${FIN}`),
];
const AJOUTER = new RegExp(
  `${DEBUT}(?:(?:r?ajouter?|creer?|inscri[ts]|inscrire|nouveau|nouvel|nouvelle|j'ai|je vais garder|je garde|il y a|on a)(?:[- ]moi)? )?`
  + "(?:(?:un|une|le|la|l')? ?(?:nouve(?:l|au|lle)|autre|petite?)? ?(?:nouve(?:l|au|lle)|petite?)? ?(?:enfants?|bebe|garcon|fille|eleve|prenom|petite?))"
  + `(?:[ ,:]+(?:qui (?:s'appelle|se nomme|se prenomme)|appelee?|nommee?|prenommee?|c'est|il s'appelle|elle s'appelle|son prenom c'est|son prenom est|a la liste))*[ ,:]*(.*)$`,
);
const AJOUTER_NOM = new RegExp(`${DEBUT}(?:r?ajouter?|creer?|inscri[ts]|inscrire) ${NOM}(?: (?:a|dans|sur) (?:la liste|le planning|l'appli)| au planning)?${FIN}`);
const COMPOSES = /^(jean|marie|anne|pierre|louis|lou|rose|lily|lili)$/;

export function lireCommande(texte: string, enfants: Enfant[]): Commande | null {
  const plat = aplatir(texte);
  const original = (m: RegExpExecArray, groupe: string) => {
    const debut = plat.indexOf(groupe, m.index + m[0].indexOf(groupe));
    return texte.slice(debut, debut + groupe.length);
  };
  const connu = (mot: string) => enfants.some((e) => sansAccent(e.prenom) === sansAccent(mot)) || prenomProche(mot, enfants);

  if (ANNULER.test(plat)) return { type: 'annuler' };

  for (const motif of SUPPRIMER) {
    const m = motif.exec(plat);
    if (m?.[1] && !/^(tout|tous|garde|enfant|personne|demain|ca)$/.test(m[1])) return { type: 'supprimer', prenom: original(m, m[1]) };
  }
  for (const [i, motif] of ECRIRE.entries()) {
    const m = motif.exec(plat);
    if (!m?.[1] || !m[2]) continue;
    const suite = texte.slice(plat.length - m[2].length).replace(/[.!? ]+$/, '');
    if (i === 2 && !connu(original(m, m[1]))) continue;
    const nouveau = i === 0 ? epeler(suite) : enPrenom(suite.split(/[ ,]/)[0] ?? '');
    if (nouveau) return { type: 'ecrire', prenom: original(m, m[1]), nouveau };
  }
  const nu = AJOUTER_NOM.exec(plat);
  if (nu?.[1] && !/^(un|une|enfant)$/.test(nu[1]) && !enfants.some((e) => sansAccent(e.prenom) === nu[1])) {
    return { type: 'ajouter', prenom: enPrenom(original(nu, nu[1])), reste: '' };
  }
  const m = AJOUTER.exec(plat);
  if (m) {
    const suite = texte.slice(plat.length - (m[1] ?? '').length);
    const mots = /^([\p{L}]+(?:-[\p{L}]+)*)(?: ([\p{L}]+))?/u.exec(suite);
    if (!mots?.[1]) return /ajout|cree|inscri|nouve/.test(plat) ? { type: 'ajouterSansPrenom' } : null;
    if (/^(?:le|la|les|est|ne|viennent|vient|sont|pas|a|au|de|du|demain|et|en|que|part|partent|arrive|arrivent)$/.test(sansAccent(mots[1]))) return null;
    let prenom = mots[1];
    let longueur = prenom.length;
    let nomRetire: string | undefined;
    const second = mots[2];
    if (second && /^\p{Lu}/u.test(second)) {
      longueur = mots[0].length;
      if (COMPOSES.test(sansAccent(prenom))) prenom = `${prenom}-${second}`;
      else nomRetire = second;
    }
    return { type: 'ajouter', prenom: enPrenom(prenom), reste: suite.slice(longueur), ...(nomRetire && { nomRetire }) };
  }
  return null;
}
