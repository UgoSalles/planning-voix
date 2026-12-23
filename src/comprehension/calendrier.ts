// Place dans le calendrier les dates telles qu'elles sont dites, et pose une question quand elles sont douteuses.

import {
  JOURS, MOIS, ajouterJours, annee, creerDate, dateEnClair, dateTitre, intervalle, jourSemaine, lundiDe, mois, nomMois, type DateISO,
} from '../planning/dates';
import { decouper, type RefDate } from './jetons';
import type { Question, Reponses } from './types';

/** Interrompt la lecture : il manque une réponse. */
export class Demande extends Error {
  constructor(readonly question: Question) { super(question.texte); }
}
/** Interrompt la lecture : la phrase ne peut pas être appliquée. */
export class Echec extends Error {}

export type Repere = { aujourdhui: DateISO; reponses: Reponses; notes: string[] };

const estIso = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s);
const choixDate = (d: DateISO, r: Repere) => ({ valeur: d, libelle: dateTitre(d, r.aujourdhui) });
const uniques = (dates: (DateISO | null)[]) => [...new Set(dates.filter((d): d is DateISO => d !== null))].sort();

function choisirDate(ref: RefDate, texte: string, dates: DateISO[], r: Repere): DateISO {
  const cle = `date:${JSON.stringify(ref)}`;
  const reponse = r.reponses[cle];
  if (reponse) return lireReponseDate(reponse, r);
  throw new Demande({ cle, texte, choix: dates.map((d) => choixDate(d, r)), libre: 'jour' });
}

/** Une réponse est une date choisie au doigt, ou des mots : « jeudi », « le 14 janvier ». */
export function lireReponseDate(reponse: string, r: Repere): DateISO {
  if (estIso(reponse)) return reponse;
  const jeton = decouper(reponse, []).find((j) => j.t === 'date' || j.t === 'jusque' || j.t === 'depuis');
  const ref = jeton && 'ref' in jeton ? jeton.ref : undefined;
  if (!ref) throw new Echec('Je n’ai pas compris la date.');
  return placer(ref, r);
}

/** Le prochain jour de ce nom, aujourd'hui compris. */
export const prochainJour = (jour: number, depuis: DateISO) => ajouterJours(depuis, (jour - jourSemaine(depuis) + 7) % 7);

export function placer(ref: RefDate, r: Repere): DateISO {
  const { aujourdhui } = r;
  if (ref.relatif !== undefined) return ajouterJours(aujourdhui, ref.relatif);
  if (ref.numero !== undefined) return placerNumero({ ...ref, numero: ref.numero }, r);

  const jour = ref.jour as number;
  if (ref.semaine) return ajouterJours(lundiDe(aujourdhui), jour - 1 + (ref.semaine === 'prochaine' ? 7 : 0));
  const prochain = prochainJour(jour, aujourdhui);
  const nom = JOURS[jour - 1] as string;
  if (prochain === aujourdhui && !ref.prochain) {
    return choisirDate(ref, `Nous sommes ${nom}. Quel ${nom} ?`, [aujourdhui, ajouterJours(aujourdhui, 7)], r);
  }
  if (prochain === aujourdhui) return ajouterJours(aujourdhui, 7);
  if (ref.prochain && lundiDe(prochain) === lundiDe(aujourdhui)) {
    return choisirDate(ref, `Quel ${nom} ?`, [prochain, ajouterJours(prochain, 7)], r);
  }
  return prochain;
}

function placerNumero(ref: RefDate & { numero: number }, r: Repere): DateISO {
  const { aujourdhui } = r;
  const an = annee(aujourdhui);
  const convient = (d: DateISO | null): d is DateISO => d !== null && (!ref.jour || jourSemaine(d) === ref.jour);
  const nom = ref.jour ? (JOURS[ref.jour - 1] as string) : '';
  const voisins = (d: DateISO | null) => (d && ref.jour
    ? [prochainJour(ref.jour, d), ajouterJours(prochainJour(ref.jour, d), -7)] : []);

  if (ref.mois) {
    const nomDuMois = MOIS[ref.mois - 1] as string;
    if (!creerDate(2028, ref.mois, ref.numero)) throw new Echec(`Il n’y a pas de ${ref.numero} ${nomDuMois}.`);
    const cette = creerDate(ref.annee ?? an, ref.mois, ref.numero);
    if (ref.annee) {
      if (!cette) throw new Echec(`Il n’y a pas de ${ref.numero} ${nomDuMois} ${ref.annee}.`);
      if (convient(cette)) return cette;
      return choisirDate(ref, `Le ${dateEnClair(cette, aujourdhui)} n’est pas un ${nom}. Quelle date ?`, uniques([cette, ...voisins(cette)]), r);
    }
    const suivante = creerDate(an + 1, ref.mois, ref.numero);
    // Passée de peu : elle parle peut-être du passé.
    if (cette && cette < aujourdhui && cette >= ajouterJours(aujourdhui, -31) && convient(cette) && suivante) {
      return choisirDate(ref, `Le ${dateEnClair(cette)} est déjà passé. Quelle date ?`, [cette, suivante], r);
    }
    const prochaine = cette && cette >= aujourdhui ? cette : suivante ?? creerDate(an + 2, ref.mois, ref.numero);
    if (!prochaine) throw new Echec(`Il n’y a pas de ${ref.numero} ${nomDuMois} cette année.`);
    if (convient(prochaine)) return prochaine;
    return choisirDate(ref, `Le ${dateEnClair(prochaine, aujourdhui)} n’est pas un ${nom}. Quelle date ?`,
      uniques([prochaine, ...voisins(prochaine)]).filter((d) => d >= aujourdhui), r);
  }

  const ici = creerDate(an, mois(aujourdhui), ref.numero);
  const apres = creerDate(an, mois(aujourdhui) + 1, ref.numero);
  if (ici && ici >= aujourdhui && convient(ici)) return ici;
  if (ici && ici < aujourdhui && convient(ici)) {
    return choisirDate(ref, `Le ${dateEnClair(ici)} est déjà passé. Quel mois ?`,
      uniques([ici, apres ?? creerDate(an, mois(aujourdhui) + 2, ref.numero)]), r);
  }
  // Le jour de la semaine ne va pas ce mois-ci. S'il va le mois prochain et que ce mois-ci est passé, plus de doute.
  if (convient(apres) && (!ici || ici < aujourdhui)) {
    r.notes.push(`Le ${ref.numero} ${nomMois(aujourdhui)} ${ici ? 'est passé' : 'n’existe pas'} : j’ai pris ${nomMois(apres)}.`);
    return apres;
  }
  const texte = ici ? `Le ${dateEnClair(ici)} n’est pas un ${nom}. Quelle date ?` : `Il n’y a pas de ${ref.numero} ${nomMois(aujourdhui)}. Quelle date ?`;
  const propositions = uniques([ici, convient(apres) || !ici ? apres : null, ...voisins(ici ?? apres)]).filter((d) => d >= aujourdhui);
  return choisirDate(ref, texte, propositions.slice(0, 4), r);
}

export function placerPeriode(de: RefDate, a: RefDate, r: Repere): DateISO[] {
  const { aujourdhui } = r;
  let debut: DateISO;
  if (de.numero && !de.mois && a.mois && de.numero > (a.numero ?? 0)) {
    debut = placer({ ...de, mois: a.mois === 1 ? 12 : a.mois - 1 }, r);
  } else if (de.numero && !de.mois && a.numero && !a.mois) {
    // « du 20 au 30 » dit le 23 : la période est en cours, pas passée.
    const d = creerDate(annee(aujourdhui), mois(aujourdhui), de.numero);
    const f = creerDate(annee(aujourdhui), mois(aujourdhui) + (a.numero < de.numero ? 1 : 0), a.numero);
    debut = d && f && d < aujourdhui && f >= aujourdhui ? d : placer(de, r);
  } else if (de.jour && !de.numero) {
    debut = de.semaine || a.semaine ? placer({ ...de, semaine: de.semaine ?? a.semaine ?? 'cette' }, r) : prochainJour(de.jour, aujourdhui);
    if (de.prochain && lundiDe(debut) === lundiDe(aujourdhui)) debut = ajouterJours(debut, 7);
  } else {
    const d = de.numero && de.mois ? creerDate(annee(aujourdhui), de.mois, de.numero) : null;
    const f = a.numero && a.mois ? creerDate(annee(aujourdhui) + (d && a.mois < (de.mois ?? 0) ? 1 : 0), a.mois, a.numero) : null;
    debut = d && f && d < aujourdhui && f >= aujourdhui ? d : placer(de, r);
  }
  const fin = finDePeriode(debut, a, r);
  if (fin < debut) throw new Echec('La fin de la période est avant le début.');
  return intervalle(debut, fin);
}

/** La fin se lit à partir du début : « du 28 au 5 » finit le mois suivant. */
export function finDePeriode(debut: DateISO, a: RefDate, r: Repere): DateISO {
  if (a.relatif !== undefined) return ajouterJours(r.aujourdhui, a.relatif);
  if (a.numero) {
    const m = a.mois ?? mois(debut);
    const memeAnnee = creerDate(a.annee ?? annee(debut), m, a.numero);
    if (memeAnnee && memeAnnee >= debut) return memeAnnee;
    const suivante = a.mois ? creerDate(annee(debut) + 1, a.mois, a.numero) : creerDate(annee(debut), m + 1, a.numero);
    if (!suivante) throw new Echec('Je n’ai pas compris la fin de la période.');
    return suivante;
  }
  if (a.semaine) return placer(a, r);
  return prochainJour(a.jour as number, debut);
}
