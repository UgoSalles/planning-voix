// Les ordres sur la liste des enfants et l'annulation : ajouter, écrire autrement, supprimer.

import type { Enfant } from '../planning/types';
import { aplatir, prenomProche } from './jetons';
import { prenomCourant, prenomEntendu } from './prenoms';
import { memePrenom } from './prononciation';
import { sansAccent } from './son';

export type Commande =
  | { type: 'annuler' }
  | { type: 'supprimer'; prenom: string }
  | { type: 'ecrire'; prenom: string; nouveau: string }
  /** « C'est mal écrit » : le prénom s'écrit à la main. Sans prénom reconnu, c'est le dernier enfant ajouté. */
  | { type: 'reecrire'; prenom?: string }
  | { type: 'ajouter'; prenom: string; reste: string; autres?: string[]; aEcrire?: boolean }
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

const DEBUT = "^(?:(?:euh|non|allez|alors|bon|ben|bah|donc|ok|du coup|en fait|s'il te plait|(?:est-ce que )?tu peux|peux-tu|je veux|je voudrais|il faut|faut|tu vas|tu me|on va|on|je vais|vas-y)[ ,]+)*";
const FIN = "(?:[ ,]+(?:s'il te plait|merci|stp))?[ .!?]*$";
const OTER = "(?:supprimer?|effacer?|enlever?|retirer?|virer?|degager?|barrer?|rayer?|oter?|desinscri(?:s|re))s?(?:[- ]moi)?";
const NOM = "([a-z][a-z'-]*[a-z])";

const ANNULER = new RegExp(
  `${DEBUT}(?:(?:annuler?s?|defai(?:s|re)|${OTER})(?:[- ]moi)?(?: (?:ca|tout ca|cela|(?:la|le|ma|mon|les) (?:toute )?(?:dernier(?:e|es|s)?|precedente?)(?: [a-z']+){0,6}|ce que (?:je viens|j'ai|tu viens|tu as|t'as)(?: [a-z']+){0,6}|(?:la|cette) (?:modification|modif)|le changement))|annuler?(?: tout)?|(?:l')?${OTER}(?: tout)?|revien[st] en arriere|retour en arriere|remets? comme avant)${FIN}`,
);
const SUPPRIMER = [
  new RegExp(`${DEBUT}${OTER},? (?:completement |definitivement )?(?:l'enfant |le petit |la petite |le prenom )?${NOM}(?: (?:de la liste|du planning|de l'appli|de l'application|des enfants|completement|definitivement|pour toujours))*${FIN}`),
  // « Léo, tu peux le supprimer », « Léo faut l'enlever »
  new RegExp(`${DEBUT}${NOM},? (?:(?:tu (?:peux|vas|dois)|tu|il faut|faut|je veux|on peut|peux-tu)[ ,]+)+(?:me )?(?:le |la |l')${OTER}(?: (?:de la liste|du planning|completement|definitivement))*${FIN}`),
  new RegExp(`${DEBUT}je (?:ne )?garde plus (?:du tout )?${NOM}(?: du tout)?${FIN}`),
];
const ECRIRE = [
  new RegExp(`${DEBUT}(?:le prenom )?(?:de )?${NOM},? (?:ca )?(?:s'ecrit|s'epelle|secrit|sepelle)(?: comme ca)?[ ,:]+(.+)$`),
  new RegExp(`${DEBUT}(?:renommer?|corriger?|change(?:r)? le prenom d[e'] ?|corriger? le prenom d[e'] ?) ?${NOM} (?:en|par) (.+)$`),
  new RegExp(`${DEBUT}(?:le petit |la petite )?${NOM} s'appelle (?:en fait |en realite |plutot )?([a-z-]+)${FIN}`),
];
const VERBE_AJOUTER = "(?:j')?(?:r?ajout(?:er?|es|ez|a)|a joute|enregistr(?:er?|es|ez)|creer?|inscri[ts]|inscrire)(?:[- ]moi)?";
const AJOUTER = new RegExp(
  `${DEBUT}(?:(?:${VERBE_AJOUTER}(?: (?:a|les|des|\\d+|deux|trois|quatre))?|mets|mettre|nouveau|nouvel|nouvelle|j'ai|je vais garder|je garde|il y a|on a)(?:[- ]moi)? )?`
  + "(?:(?:un|une|en|le|la|l')? ?(?:nouve(?:l|au|lle)|autre|petite?)? ?(?:nouve(?:l|au|lle)|petite?)? ?(?:enfants?|bebe|garcon|fille|eleve|prenom|petite?))"
  + `(?:[ ,.:]+(?:euh|[da]u (?:pre)?nom de|qui (?:s'appelle|se nomme|se prenomme)|appelee?|nommee?|prenommee?|c'est|il s'appelle|elle s'appelle|son prenom c'est|son prenom est|a la liste))*[ ,.:]*(.*)$`,
);
const AJOUTER_NOM = new RegExp(`${DEBUT}${VERBE_AJOUTER} (?:euh[ ,]+)?${NOM}((?:(?:,| et|, et) [a-z-]+)*)(?: (?:a|dans|sur) (?:la liste|le planning|l'appli|les enfants)(?: des enfants)?| au planning| comme enfant)?${FIN}`);
/** Ces mots ne sont jamais un prénom à ajouter. */
const PAS_UN_PRENOM = /^(?:le|la|les|un|une|des|est|ne|viennent|vient|sont|pas|a|au|de|du|demain|et|en|que|part|partent|arrive|arrivent|enfants?|tout|tous|toutes?|ca|cela|garde|heures?|horaires?|jours?|semaine|mois|planning|modification|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|matin|midi|soir|pour|dans|avec|chez|aussi|encore|quelqu'un|personne|moi|lui|elle|il|avant|apres|vacances)$/;
const TEMPS = /^(?:demain|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|tous|toutes|heures?|matin|midi|soir|garde|avec|merci)$/;
const MAL_ECRIT = [
  /(?:^|[ '])mal (?:ecrit|orthographie|epele|note)/,
  /s'(?:ecrit|epelle) (?:pas|avec|autrement)|pas (?:bien ecrit|comme ca (?:que ca|qu'on|que l'on|qu'il|qu'elle))/,
  /(?:^| )(?:reecri(?:s|re|t)|renommer?)(?: |$)/,
  /(?:^| )(?:corriger?|modifier?|changer?) (?:(?:le|son|ce) prenom|l'orthographe)/,
  /[a-z] avec (?:un|une|deux|1|2|le) (?:[a-z]|i[- ]grec|accent|trema|tiret|trait d'union)(?: |[.!?]|$)/,
];
const EPELE = /^[ ,.:]*(?:(?:ca|qui|il|elle) s'ecrit )?((?:[a-z][ ,.-]+){2,}[a-z])[ .!?]*$/;
const COMPOSES = /^(jean|marie|anne|pierre|louis|lou|rose|lily|lili)$/;

/** « , Inès et Jules » : d'autres enfants à ajouter. Null si ce n'est pas une simple liste de prénoms. */
function nommes(suite: string): string[] | null {
  const propre = suite.replace(/[ .!?]+$/, '');
  if (!/^(?:(?:,| et|, et) \p{Lu}[\p{L}-]+)*$/u.test(propre)) return null;
  const prenoms = propre.split(/, et | et |, /).filter(Boolean);
  return prenoms.some((p) => PAS_UN_PRENOM.test(sansAccent(p))) ? null : prenoms.map(enPrenom);
}

/** « à Pauline », « siméonne », « d'homme » : le prénom courant le plus proche. Null si rien ne ressemble. */
function devinerPrenom(suite: string, enfants: Enfant[]): string | null {
  const net = suite.replace(/[ .,!?]+$/, '');
  const mots = net.split(/[ ']+/).filter(Boolean);
  const premier = mots[0];
  if (!premier || mots.length > 3 || /\d/.test(net) || MAL_ECRIT.some((r) => r.test(aplatir(net)))) return null;
  if (mots.some((m) => TEMPS.test(sansAccent(m)))) return null;
  const deja = enfants.find((e) => sansAccent(e.prenom) === sansAccent(net)) ?? enfants.find((e) => memePrenom(e.prenom, net));
  if (deja) return deja.prenom;
  if (mots.length === 1) return prenomCourant(premier) ?? prenomEntendu(premier, 0.34) ?? null;
  if (prenomCourant(premier)) return null;
  return prenomEntendu(mots.join(''), 0.25) ?? null;
}

function reecrire(texte: string, enfants: Enfant[]): Commande {
  const mots = texte.match(/\p{L}+(?:-\p{L}+)*/gu) ?? [];
  const nomme = mots.map((m) => enfants.find((e) => sansAccent(e.prenom) === sansAccent(m))).find(Boolean)
    ?? mots.slice(1).filter((m) => /^\p{Lu}/u.test(m)).map((m) => prenomProche(m, enfants)).find(Boolean);
  const inconnu = /^(\p{L}{2,}) avec /u.exec(texte)?.[1];
  if (!nomme && inconnu) return { type: 'ajouter', prenom: enPrenom(inconnu), reste: '', aEcrire: true };
  return { type: 'reecrire', ...(nomme && { prenom: nomme.prenom }) };
}

const ORDRE_AJOUT = /(?:^| )(?:r?ajout|a joute|enregistr)[a-z]*(?:[ -]moi)?(?: [a-z']+){0,3} enfants?(?![a-z])/;

export function lireCommande(entendu: string, enfants: Enfant[]): Commande | null {
  /** « Ajoute un enfant » et rien sur le quand : le reste est un prénom, même mal entendu. */
  const ajoutSeul = ORDRE_AJOUT.test(aplatir(entendu)) && !/\d/.test(entendu) && !aplatir(entendu).split(/[^a-z]+/).some((m) => TEMPS.test(m) && m !== 'demain');
  const texte = ajoutSeul ? entendu.replace(/ (?:pour|et|tout|qu)[ .!?]*$/i, '') : entendu;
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
  if (nu?.[1] && !PAS_UN_PRENOM.test(nu[1])) {
    const autres = nommes(texte.slice(plat.indexOf(nu[1]) + nu[1].length, plat.indexOf(nu[1]) + nu[1].length + (nu[2] ?? '').length));
    const dit = original(nu, nu[1]);
    if (autres) return { type: 'ajouter', prenom: devinerPrenom(dit, enfants) ?? enPrenom(dit), reste: '', ...(autres.length && { autres }) };
  }
  const m = AJOUTER.exec(plat);
  if (!m && MAL_ECRIT.some((r) => r.test(plat))) return reecrire(texte, enfants);
  if (m) {
    const suite = texte.slice(plat.length - (m[1] ?? '').length);
    const mots = /^([\p{L}]+(?:-[\p{L}]+)*)(?: ([\p{L}]+))?/u.exec(suite);
    const devine = devinerPrenom(suite, enfants);
    if (devine && /ajout|enregistr|cree|inscri|nouve/.test(plat)) return { type: 'ajouter', prenom: devine, reste: '' };
    if (!mots?.[1]) return /ajout|enregistr|cree|inscri|nouve/.test(plat) ? { type: 'ajouterSansPrenom' } : null;
    if (PAS_UN_PRENOM.test(sansAccent(mots[1]))) {
      if (MAL_ECRIT.some((r) => r.test(plat))) return reecrire(texte, enfants);
      return ajoutSeul ? { type: 'ajouterSansPrenom' } : null;
    }
    let prenom = mots[1];
    let longueur = prenom.length;
    const second = mots[2];
    if (second && /^\p{Lu}/u.test(second)) {
      longueur = mots[0].length;
      if (COMPOSES.test(sansAccent(prenom))) prenom = `${prenom}-${second}`;
    }
    const reste = suite.slice(longueur);
    const epele = EPELE.exec(aplatir(reste))?.[1];
    if (epele) return { type: 'ajouter', prenom: epeler(reste.slice(aplatir(reste).indexOf(epele))) ?? enPrenom(prenom), reste: '' };
    if (MAL_ECRIT.some((r) => r.test(plat))) return { type: 'ajouter', prenom: enPrenom(prenom), reste: '', aEcrire: true };
    const autres = nommes(reste);
    // « le petit Tom, sa mère le garde vendredi » : il est déjà là, la phrase parle de sa garde.
    if (reste.trim() && !autres && !/ajout|enregistr|cree|inscri|nouve/.test(plat) && connu(prenom)) return null;
    if (ajoutSeul && !autres) return prenomCourant(prenom) ? { type: 'ajouter', prenom: prenomCourant(prenom) ?? prenom, reste: '' } : { type: 'ajouterSansPrenom' };
    return { type: 'ajouter', prenom: enPrenom(prenom), reste: autres ? '' : reste, ...(autres?.length && { autres }) };
  }
  return ajoutSeul ? { type: 'ajouterSansPrenom' } : null;
}
