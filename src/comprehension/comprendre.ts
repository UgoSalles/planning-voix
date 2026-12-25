// Transforme une phrase en changements du planning. Fonction pure : même phrase, même planning, même résultat.
// Quand il manque quelque chose, elle rend une question ; la réponse est ajoutée et la phrase relue en entier.

import {
  JOURS, MOIS, ajouterJours, annee, creerDate, dateEnClair, estOuvre, ferie, intervalle, jourDuMois, jourSemaine, mois, lundiDe, periodeEnClair, suite, type DateISO,
} from '../planning/dates';
import { NOUNOU, appliquer, attendu, gardesDu, habituel, heureEnClair, memesPlages, nouvelId, placeDebut, placeFin, plagesDu, plagesEnClair, ranger } from '../planning/planning';
import { groupes as enPeriodes } from '../planning/recap';
import type { Action, Enfant, Moment, Plage, Planning } from '../planning/types';
import { Demande, Echec, finDePeriode, lireReponseDate, placer, placerPeriode, prochainJour, type Repere } from './calendrier';
import { enPrenom, lireCommande } from './commandes';
import { aplatir, decouper, lireMoment, prenomsProches, type Heure, type HeureChiffree, type Jeton, type RefDate, type Sens } from './jetons';
import { prenomCourant } from './prenoms';
import { memePrenom } from './prononciation';
import { sansAccent } from './son';
import { mettreAuPropre } from './texte';
import { trier } from './tri';
import type { Choix, Contexte, Question, Reponses, Resultat } from './types';

type HeureDite = { heure: Heure; sens?: Sens | undefined };
type Proposition = {
  enfants: string[];
  tous: boolean;
  nounou: boolean;
  /** « annule », « ne… plus » : ce qui suit est retiré. */
  retrait: boolean;
  /** « 8h 17h pour Léo » : les heures sont venues avant l'enfant. */
  heuresDabord: boolean;
  /** « sauf le mercredi », « sauf Emma ». */
  sauf: { dates: RefDate[]; enfants: string[] };
  dates: RefDate[];
  periodes: { de: RefDate; a: RefDate }[];
  semaine?: 'cette' | 'prochaine';
  habitude?: number[] | null;
  depuis?: RefDate | 'maintenant';
  jusque?: RefDate;
  plages: { debut: HeureChiffree; fin: HeureChiffree }[];
  heures: HeureDite[];
  /** Toutes les heures, dans l'ordre où elles ont été dites. */
  suite: HeureDite[];
  ancienne?: HeureChiffree;
  decalage?: { minutes: number | null; signe: 1 | -1; sens?: Sens | undefined };
  absence?: { motif?: 'vacances' | undefined; definitif: boolean };
  remplace: string[] | null;
  aussi: boolean;
  moments: ('matin' | 'apres-midi')[];
  verbe: boolean;
};

const nouvelle = (): Proposition => ({
  enfants: [], tous: false, nounou: false, retrait: false, heuresDabord: false, sauf: { dates: [], enfants: [] }, dates: [], periodes: [], plages: [], heures: [], suite: [], remplace: null, aussi: false, moments: [], verbe: false,
});
const aUnQuand = (p: Proposition) =>
  p.dates.length > 0 || p.periodes.length > 0 || p.semaine !== undefined || p.habitude !== undefined || p.depuis !== undefined || p.jusque !== undefined;
const aUnFait = (p: Proposition) =>
  p.plages.length > 0 || p.heures.length > 0 || p.decalage !== undefined || p.absence !== undefined || p.remplace !== null;

const estPhrase = (h: Heure): h is { phrase: string } => 'phrase' in h;
/** « à 8h », mais « après l’école ». */
const aEnClair = (m: Moment) => (typeof m === 'string' ? m : `à ${heureEnClair(m)}`);
const enOrdre = (debut: Moment, fin: Moment) => typeof debut === 'string' || typeof fin === 'string' || debut < fin;

const aUnSujet = (p: Proposition) => p.enfants.length > 0 || p.tous || p.nounou;
/** « Non », « pardon », « plutôt » : la phrase corrige la précédente. */
const CORRIGE = /^(?:(?:ah|oh|euh|ben|bah|mais|ouais|attends)[ ,]+)*(?:(?:non|pardon|ou plutôt|plutôt|enfin|en fait|finalement|je (?:veux|voulais) dire|je me suis tromp\p{L}*)(?!\p{L})[ ,.]*)+/iu;
const LIEN = /^(?:(?:euh|ben|bah|voilà|ok|oui)[ ,]+)*(?:et|puis|ensuite|mais|sauf|aussi)(?!\p{L})|(?:aussi|également|non plus)[ .!?]*$/iu;
const PAREIL = /(?<!\p{L})(?:c['’]est |tu (?:fais|mets) |fais |mets )?(?:pareil|idem|(?:la )?même chose|les mêmes (?:horaires|heures)|le même horaire)(?: (?:que|qu['’]) ?\p{L}+)?(?!\p{L})/iu;
/** « Non, pas Léo, Emma » : ce qui est refusé est oublié. */
const PAS_CA = /(^(?:ah |ben |bah )?non,?|c['’]est|,) pas (?:le |la |à |pour )?(?:\p{L}+|\d{1,2}h\d*)(?=[ ,.]|$),?(?: (?:mais|c['’]est))?/iu;

const DATES_VACANCES = 'Dis-moi aussi les dates, par exemple : « Vacances du 8 au 19 février ».';

const LONGUES = /^(?:matin|soir)$/;
const uniques = <T,>(liste: T[]) => [...new Set(liste)];

class Lecture {
  readonly notes: string[] = [];
  readonly actions: Action[] = [];
  private texte = '';
  /** « Tout le mois de janvier » a été dit. */
  private moisEntier = false;
  /** « Week-ends compris », « 7 jours sur 7 ». */
  private reposCompris = false;
  saisie?: Extract<Resultat, { type: 'ecrirePrenom' }>;
  repere: Repere;
  planning: Planning;
  private readonly touches = new Set<string>();

  /** La phrase complète la précédente. */
  suivi = false;

  constructor(private readonly contexte: Contexte, private reponses: Reponses, private readonly tri = true) {
    this.planning = contexte.planning;
    this.repere = { aujourdhui: contexte.aujourdhui, reponses, notes: this.notes };
  }

  private demander(question: Question): string {
    const reponse = this.reponses[question.cle];
    if (reponse === undefined) throw new Demande(question);
    return reponse;
  }

  private faire(action: Action) {
    this.planning = appliquer(this.planning, action);
    const derniere = this.actions.at(-1);
    if (
      action.type === 'changerJours' && derniere?.type === 'changerJours' && derniere.enfantId === action.enfantId
      && derniere.motif === action.motif && memesPlages(derniere.plages, action.plages)
    ) derniere.dates = uniques([...derniere.dates, ...action.dates]).sort();
    // Le même jour complété dans la même phrase (« 9h 12h Léo 14h 17h ») : une seule ligne.
    else if (action.type === 'changerJours' && derniere?.type === 'changerJours' && derniere.enfantId === action.enfantId && derniere.dates.join() === action.dates.join()) {
      this.actions[this.actions.length - 1] = action;
    } else if (
      action.type === 'changerHabitude' && derniere?.type === 'changerHabitude' && derniere.enfantId === action.enfantId
      && derniere.depuis === action.depuis && derniere.jours.join() === action.jours.join()
    ) this.actions[this.actions.length - 1] = action;
    else this.actions.push(action);
  }

  private enfant = (id: string) => this.planning.enfants.find((e) => e.id === id) as Enfant;
  private prenoms = (ids: string[]) => ids.map((id) => this.enfant(id).prenom).join(' et ');

  private creer(prenom: string): string {
    const id = nouvelId(this.planning, prenom);
    this.faire({ type: 'ajouterEnfant', id, prenom });
    return id;
  }

  /** L'enfant désigné par un mot : connu, à confirmer, ou à ajouter. */
  private designer(mot: string, ajoutPossible = true): string {
    const { enfants } = this.planning;
    const connu = enfants.find((e) => sansAccent(e.prenom) === sansAccent(mot));
    if (connu) return connu.id;
    const prenom = enPrenom(mot);
    const proches = prenomsProches(mot, enfants);
    // Un seul enfant sonne comme ça : c'est lui, le récapitulatif montre son prénom. Sauf si le mot
    // entendu est un autre vrai prénom (« Théo » quand seul Léo est enregistré).
    const seul = proches.length === 1 ? proches[0] : undefined;
    if (seul && (memePrenom(seul.prenom, mot) || !prenomCourant(mot))) return seul.id;
    const ajouter: Choix[] = ajoutPossible ? [{ valeur: 'ajouter', libelle: `Ajouter ${prenom}` }] : [];
    const liste = (proches.length ? proches : enfants.slice(0, 6)).map((e) => ({ valeur: e.id, libelle: e.prenom }));
    if (!liste.length && !ajouter.length) throw new Echec(`Je ne connais pas ${prenom}.`);
    const reponse = this.demander({
      cle: `prenom:${sansAccent(mot)}`,
      texte: seul ? `J’ai entendu « ${prenom} ». C’est ${seul.prenom} ?` : proches.length ? `J’ai entendu « ${prenom} ». Qui est-ce ?` : `Je ne connais pas ${prenom}. Qui est-ce ?`,
      choix: proches.length ? [...liste, ...ajouter] : [...ajouter, ...liste],
    });
    if (reponse === 'ajouter') return this.creer(prenom);
    if (enfants.some((e) => e.id === reponse)) return reponse;
    throw new Echec(`Je ne connais pas ${prenom}.`);
  }

  /** Remet au propre les périodes, et note ce qui vaut pour toute la phrase. */
  private preparer(brut: string): string {
    const texte = semaineDatee(this.tri ? trier(brut, this.planning.enfants.map((e) => e.prenom)) : brut, this.contexte.aujourdhui);
    if (this.tri && !texte) throw new Echec('Je n’ai rien entendu pour le planning.');
    const { aujourdhui } = this.contexte;
    const entier = moisEntiers(texte, aujourdhui, this.planning.enfants);
    this.moisEntier = entier !== texte;
    this.reposCompris = REPOS_COMPRIS.test(texte);
    this.texte = entier.replace(new RegExp(REPOS_COMPRIS, 'giu'), ' ').replace(WEEK_END, '$1samedi et dimanche');
    return this.texte;
  }

  private repondreAvec(reponses: Reponses) {
    this.reponses = reponses;
    this.repere = { ...this.repere, reponses };
  }

  /** La phrase rattachée à ce qui vient d'être dit. Null si elle se suffit à elle-même. */
  private enchainer(texte: string): Proposition[] | null {
    const { fil } = this.contexte;
    if (!fil?.phrases.length) return null;
    const miennes = this.reponses;
    const noms = this.planning.enfants.map((e) => e.prenom);
    this.repondreAvec(fil.reponses);
    let avant: Proposition[] = [];
    try {
      for (const phrase of fil.phrases) avant = this.relire(mettreAuPropre(phrase, noms).trim(), avant);
    } catch (e) {
      if (!(e instanceof Demande || e instanceof Echec)) throw e;
      avant = [];
    }
    this.notes.length = 0;
    this.repondreAvec(miennes);
    const souvenir = { mois: this.moisEntier, repos: this.reposCompris };
    this.preparer(texte);
    if (!avant.length) return null;
    this.repondreAvec({ ...fil.reponses, ...miennes });
    const suite = this.lier(this.texte, avant, souvenir);
    if (!suite) { this.repondreAvec(miennes); this.notes.length = 0; return null; }
    if (fil.valide && CORRIGE.test(this.texte)) this.remettre(avant, suite, fil.valide);
    this.suivi = true;
    return suite;
  }

  private relire(brut: string, avant: Proposition[]): Proposition[] {
    const souvenir = { mois: this.moisEntier, repos: this.reposCompris };
    const texte = this.preparer(brut);
    const commande = /vacances|cong/i.test(texte) ? null : lireCommande(texte, this.planning.enfants);
    if (commande?.type === 'ajouter') {
      const id = this.planning.enfants.find((e) => sansAccent(e.prenom) === sansAccent(commande.prenom) || memePrenom(e.prenom, commande.prenom))?.id ?? this.creer(commande.prenom);
      const faits = /\d/.test(commande.reste) ? this.regrouper(this.identifier(decouper(commande.reste, this.planning.enfants), id), id) : [];
      return faits.length ? faits : [{ ...nouvelle(), enfants: [id] }];
    }
    if (commande) return [];
    return (avant.length ? this.lier(texte, avant, souvenir) : null) ?? this.regrouper(this.identifier(decouper(texte, this.planning.enfants)));
  }

  /** Complète la phrase avec ce que la précédente disait déjà : l'enfant, les jours ou les heures. */
  private lier(texte: string, avant: Proposition[], souvenir: { mois: boolean; repos: boolean }): Proposition[] | null {
    const der = avant.at(-1) as Proposition;
    const corrige = CORRIGE.test(texte);
    const pareil = PAREIL.test(texte);
    const lie = corrige || pareil || LIEN.test(texte);
    const enAttente = !this.contexte.fil?.valide;
    let dit = texte.replace(new RegExp(PAREIL, 'giu'), ' ');
    if (corrige) dit = dit.replace(PAS_CA, '$1 ').replace(CORRIGE, ' ');
    const jetons = decouper(dit, this.planning.enfants);
    if (!jetons.some((j) => j.t !== 'mot' && j.t !== 'separateur')) return null;
    const faits = this.regrouper(this.identifier(jetons, lie ? der.enfants[0] : undefined));
    const x = faits[0];
    if (!x) return null;
    const dits = { sujet: aUnSujet(x), quand: aUnQuand(x), fait: aUnFait(x) };
    if (dits.sujet && dits.quand && dits.fait) return null;
    // « Emma part à 16h », sans mot qui la relie : une nouvelle demande, à laquelle il manque le jour.
    if (dits.sujet && !lie && !enAttente) return null;

    if (dits.sujet && !dits.quand && !dits.fait && faits.length === 1 && !x.moments.length && !x.sauf.dates.length) {
      this.garderPeriode(souvenir);
      return avant.filter((a) => String(a.enfants) === String(der.enfants)).map((a) => ({ ...a, enfants: x.enfants, tous: x.tous, nounou: x.nounou }));
    }
    if (!dits.sujet) { x.enfants = der.enfants; x.tous = der.tous; x.nounou = der.nounou; }
    if (!dits.quand && !this.contexte.jourOuvert) { copierQuand(der, x); this.garderPeriode(souvenir); }
    if (!dits.fait) {
      if (!lie && !enAttente && dits.quand && !der.enfants.length) return null;
      x.plages = der.plages; x.heures = der.heures.map((h) => ({ ...h })); x.suite = der.suite; x.aussi = der.aussi; x.remplace = der.remplace;
      x.retrait ||= der.retrait;
      if (der.decalage) x.decalage = der.decalage;
      if (der.absence) x.absence = der.absence;
      if (!x.moments.length) x.moments = der.moments;
    } else if (!dits.sujet && !dits.quand && !x.aussi) this.ajusterHeure(x, der);
    for (const y of faits.slice(1)) {
      if (!aUnSujet(y)) { y.enfants = x.enfants; y.tous = x.tous; y.nounou = x.nounou; }
      if (!aUnQuand(y)) copierQuand(x, y);
    }
    return faits;
  }

  private garderPeriode({ mois: entier, repos }: { mois: boolean; repos: boolean }) {
    this.moisEntier ||= entier;
    this.reposCompris ||= repos;
  }

  /** « 8h 17h », puis « non, plutôt 9h » : seule l'heure la plus proche change, ou celle du verbe. */
  private ajusterHeure(x: Proposition, der: Proposition) {
    const [h] = x.heures;
    if (!h || x.heures.length > 1 || x.plages.length || der.absence) return;
    if (!der.plages.length && der.heures.length === 1) { h.sens ??= der.heures[0]?.sens; return; }
    const dites = der.plages.length
      ? der.plages.flatMap((p): HeureDite[] => [{ heure: p.debut, sens: 'arrivee' }, { heure: p.fin, sens: 'depart' }])
      : der.heures.map((d, k): HeureDite => ({ heure: d.heure, sens: d.sens ?? (k % 2 ? 'depart' : 'arrivee') }));
    if (der.plages.length && der.heures.length || dites.length < 2) return;
    const nouvelleHeure = h.heure;
    const ecart = (d: HeureDite) => {
      if (h.sens && d.sens !== h.sens) return Infinity;
      if (estPhrase(nouvelleHeure) || estPhrase(d.heure)) return h.sens ? 0 : 10_000;
      const [a, b] = [nouvelleHeure.minutes, d.heure.minutes];
      return Math.min(Math.abs(a - b), Math.abs(a + 720 - b));
    };
    const cible = dites.reduce((a, b) => (ecart(b) < ecart(a) ? b : a));
    if (ecart(cible) === Infinity) return;
    x.heures = dites.map((d) => (d === cible ? { heure: nouvelleHeure, sens: d.sens } : d));
  }

  /** « Non, mardi » après Valider : ce qui avait été changé par erreur redevient comme avant. */
  private remettre(avant: Proposition[], suite: Proposition[], planningAvant: Planning) {
    const essai = new Lecture({ ...this.contexte, planning: planningAvant, fil: undefined }, this.reponses, this.tri);
    try {
      essai.moisEntier = this.moisEntier;
      essai.reposCompris = this.reposCompris;
      for (const [i, p] of avant.map((a) => ({ ...a })).entries()) essai.appliquer(p, i);
    } catch (e) {
      if (e instanceof Demande || e instanceof Echec) return;
      throw e;
    }
    if (!suite.length) return;
    for (const a of essai.actions) {
      if (a.type === 'changerJours') {
        for (const date of a.dates) this.faire({ type: 'changerJours', enfantId: a.enfantId, dates: [date], plages: plagesDu(planningAvant, a.enfantId, date) });
      } else if (a.type === 'changerHabitude') {
        for (const jour of a.jours) {
          const plages = habituel(planningAvant, a.enfantId, prochainJour(jour, a.depuis));
          this.faire({ type: 'changerHabitude', enfantId: a.enfantId, jours: [jour], depuis: a.depuis, plages });
        }
      } else if (a.type === 'changerVacances') {
        this.faire({ type: 'changerVacances', dates: a.dates, enVacances: !a.enVacances });
      }
    }
  }

  lire(texte: string) {
    // « Ajoute des vacances », « supprime mes congés » : pas un prénom.
    const deVacances = /(?:^|[^a-z])(?:vacances|conges?)(?![a-z])/.test(aplatir(texte)) && !/enfant/i.test(texte);
    const brut = texte;
    texte = this.preparer(texte);
    const commande = deVacances ? null : lireCommande(texte, this.planning.enfants);
    let reste = texte;
    let sujet: string | undefined;
    if (commande) {
      switch (commande.type) {
        case 'annuler':
          this.actions.push({ type: 'annuler' });
          return;
        case 'supprimer':
          this.faire({ type: 'supprimerEnfant', enfantId: this.designer(commande.prenom, false) });
          return;
        case 'ecrire': {
          const enfantId = this.designer(commande.prenom, false);
          if (this.enfant(enfantId).prenom === commande.nouveau) throw new Echec(`${commande.nouveau} est déjà écrit comme ça.`);
          if (this.planning.enfants.some((e) => e.id !== enfantId && e.prenom === commande.nouveau)) throw new Echec(`Il y a déjà un enfant qui s’appelle ${commande.nouveau}.`);
          this.faire({ type: 'renommerEnfant', enfantId, prenom: commande.nouveau });
          return;
        }
        case 'reecrire': {
          const enfant = this.planning.enfants.find((e) => e.prenom === commande.prenom) ?? this.planning.enfants.at(-1);
          if (!enfant) throw new Echec('Il n’y a pas encore d’enfant dans la liste.');
          this.saisie = { type: 'ecrirePrenom', prenom: enfant.prenom, enfantId: enfant.id };
          return;
        }
        case 'ajouterSansPrenom': {
          const prenom = this.demander({ cle: 'nouveau', texte: 'Comment s’appelle l’enfant ?', choix: [], libre: 'prenom' });
          this.creer(enPrenom(prenom));
          return;
        }
        case 'ajouter': {
          const existant = this.planning.enfants.find((e) => sansAccent(e.prenom) === sansAccent(commande.prenom))
            ?? this.planning.enfants.find((e) => memePrenom(e.prenom, commande.prenom));
          if (commande.aEcrire) {
            this.saisie = { type: 'ecrirePrenom', prenom: commande.prenom, ...(existant && { enfantId: existant.id }) };
            return;
          }
          if (existant && !/\d/.test(commande.reste)) throw new Echec(`${existant.prenom} est déjà dans la liste.`);
          sujet = existant?.id ?? this.creer(commande.prenom);
          for (const autre of commande.autres ?? []) {
            if (!this.planning.enfants.some((e) => sansAccent(e.prenom) === sansAccent(autre))) this.creer(autre);
          }
          reste = commande.reste;
          if (!/[\p{L}\d]/u.test(reste)) return;
        }
      }
    }
    const propositions = (commande ? null : this.enchainer(brut)) ?? this.regrouper(this.identifier(decouper(reste, this.planning.enfants), sujet), sujet);
    if (!propositions.length) {
      if (this.actions.length) return;
      throw new Echec('Je n’ai pas compris.');
    }
    for (const [i, p] of propositions.entries()) this.appliquer(p, i);
  }

  /** Remplace les mots inconnus par des enfants, ou les signale comme non pris en compte. */
  private identifier(jetons: Jeton[], sujet?: string): Jeton[] {
    const utiles = jetons.filter((j) => j.t !== 'separateur');
    const impossible = jetons.find((j) => j.t === 'impossible');
    if (impossible?.t === 'impossible') throw new Echec(impossible.texte);
    const unConnu = sujet !== undefined || jetons.some((j) => j.t === 'enfant' || j.t === 'tous' || j.t === 'nounou');
    if (!utiles.some((j) => j.t !== 'mot') && !this.actions.length) throw new Echec('Je n’ai pas compris.');

    const longue = (this.texte.match(/\p{L}{2,}/gu) ?? []).length > 12;
    const ignores: string[] = [];
    const resultat = jetons.flatMap((j, i): Jeton[] => {
      if (j.t !== 'mot') return [j];
      const avant = jetons[i - 1];
      const apres = jetons[i + 1];
      const majuscule = /^\p{Lu}/u.test(j.mot);
      const nomDeFamille = avant?.t === 'enfant' && majuscule && !j.proche;
      const sujetProbable = apres !== undefined && (apres.t === 'verbe' || apres.t === 'absence' || apres.t === 'plage' || apres.t === 'heure' || apres.t === 'place');
      const complement = avant !== undefined && ((avant.t === 'verbe' && avant.sens === undefined) || avant.t === 'place' || avant.t === 'retrait');
      const premier = !unConnu && !jetons.slice(0, i).some((x) => x.t === 'mot');
      // Dans une longue parole, un mot inconnu sans majuscule n'est pas un nouvel enfant.
      const lettres = j.mot.length > 1 && !/\d/.test(j.mot) && (majuscule || !longue);
      if (lettres && !nomDeFamille && (majuscule && i > 0 || j.proche && (sujetProbable || complement || !unConnu) || !unConnu && (sujetProbable || complement || premier && majuscule))) {
        return [{ t: 'enfant', id: this.designer(j.mot) }];
      }
      if (lettres || /\d/.test(j.mot)) ignores.push(j.mot);
      return [];
    });
    if (ignores.length && !longue) this.notes.push(`Je n’ai pas tenu compte de : ${ignores.map((m) => `« ${m} »`).join(', ')}.`);
    return resultat;
  }

  /** Découpe la phrase en faits : un ou plusieurs enfants, quand, et ce qui change. */
  private regrouper(jetons: Jeton[], sujet?: string): Proposition[] {
    const liste: Proposition[] = [];
    let p = nouvelle();
    if (sujet) p.enfants.push(sujet);
    let sens: Sens | undefined;
    let correction = false;
    let retrait = false;
    let sauf = false;
    /** Les enfants viennent du fait d'avant : un prénom dit ensuite les remplace. */
    let repris = false;
    const fermer = () => { repris = false; liste.push(p); p = nouvelle(); sens = undefined; };
    /** Un nouveau « quand » après un fait déjà daté : même enfant, autre fait. */
    const nouveauQuand = () => {
      if (!aUnQuand(p) || !aUnFait(p)) return;
      const { enfants, tous, nounou } = p;
      fermer();
      p.enfants = [...enfants];
      repris = enfants.length > 0;
      p.tous = tous;
      p.nounou = nounou;
    };

    for (const [i, j] of jetons.entries()) {
      const corrige = correction;
      if (j.t !== 'separateur') correction = false;
      if (sauf && j.t === 'date') { p.sauf.dates.push(j.ref); continue; }
      if (sauf && j.t === 'habitude' && j.jours) { p.sauf.dates.push(...j.jours.map((jour) => ({ jour }))); continue; }
      if (sauf && j.t === 'enfant' && !p.sauf.dates.length) { p.sauf.enfants.push(j.id); continue; }
      if (j.t !== 'separateur') sauf = false;
      switch (j.t) {
        case 'enfant':
        case 'tous': {
          const id = j.t === 'enfant' ? j.id : undefined;
          if (id && p.remplace && !p.remplace.length) { p.remplace.push(id); break; }
          if (id && corrige && p.enfants.length) { p.enfants[p.enfants.length - 1] = id; break; }
          if (aUnFait(p) && !(p.remplace && !p.enfants.length) && aUnSujet(p)) {
            // « Léo part à 16h, demain Emma ne vient pas » : la date juste avant Emma est à elle.
            const juste = jetons[i - 1];
            const deplacee = juste?.t === 'date' ? p.dates.pop() : undefined;
            fermer();
            if (deplacee) p.dates.push(deplacee);
          }
          if (repris && !aUnFait(p) && !p.remplace && !p.aussi) p.enfants = [];
          repris = false;
          if (p.plages.length && !aUnSujet(p)) p.heuresDabord = true;
          if (!id) p.tous = true;
          else if (!p.enfants.includes(id)) p.enfants.push(id);
          break;
        }
        case 'nounou':
          if (aUnFait(p) && aUnSujet(p)) fermer();
          p.nounou = true;
          break;
        case 'date':
          if (corrige && p.dates.length) { p.dates[p.dates.length - 1] = j.ref; break; }
          if (p.habitude && j.ref.jour && !j.ref.numero && !aUnFait(p)) { p.habitude.push(j.ref.jour); break; }
          // « La semaine prochaine Emma 8h 17h lundi et mardi »
          if (!(p.semaine && !p.dates.length && !p.periodes.length && j.ref.jour && !j.ref.numero)) nouveauQuand();
          p.dates.push(j.ref);
          break;
        case 'periode':
          if (!corrige) nouveauQuand();
          else p.periodes.pop();
          p.periodes.push({ de: j.de, a: j.a });
          break;
        case 'semaine':
          if (p.dates.length || p.periodes.length) p.semaine = j.quand;
          else { nouveauQuand(); p.semaine = j.quand; }
          break;
        case 'habitude':
          // « … tous les matins et … tous les soirs » : les mêmes jours, redits.
          if (j.jours && p.habitude && aUnFait(p) && String(uniques(p.habitude).sort()) === String(uniques(j.jours).sort())) break;
          if (p.habitude === undefined || !j.jours) { if (p.habitude === undefined) p.habitude = j.jours; }
          else if (!aUnFait(p)) p.habitude = [...(p.habitude ?? []), ...j.jours];
          else { nouveauQuand(); p.habitude = j.jours; }
          break;
        case 'depuis': p.depuis = j.ref ?? 'maintenant'; break;
        case 'jusque': p.jusque = j.ref; break;
        case 'plage':
          if (corrige) p.plages.pop();
          // « 8h 17h pour Léo et 9h 16h pour Emma » : ces heures-ci sont pour l'enfant qui suit.
          else if (p.heuresDabord && jetons.slice(i).some((x) => x.t === 'enfant' || x.t === 'tous')) fermer();
          p.plages.push({ debut: j.debut, fin: j.fin });
          p.suite.push({ heure: j.debut, sens: undefined }, { heure: j.fin, sens: undefined });
          break;
        case 'heure': {
          const derniere = p.plages.at(-1);
          if (corrige && p.heures.length) p.heures[p.heures.length - 1] = { heure: j.heure, sens: j.sens ?? p.heures.at(-1)?.sens };
          else if (corrige && derniere && !estPhrase(j.heure)) derniere.fin = j.heure;
          else {
            p.heures.push({ heure: j.heure, sens: j.sens ?? sens });
            p.suite.push({ heure: j.heure, sens: j.sens ?? sens });
          }
          break;
        }
        case 'ancienne': p.ancienne = j.heure; break;
        case 'decalage': p.decalage = { minutes: j.minutes, signe: j.signe, sens: j.sens ?? sens }; break;
        case 'verbe': {
          // « Après l'école, Léo part » : la phrase vient avant son verbe.
          // « Demain 15h, Léo s'en va » aussi, sauf si une autre heure suit le verbe.
          const seule = p.heures.length === 1 && !sens ? p.heures[0] : undefined;
          const suite = jetons.slice(i + 1);
          const limite = suite.findIndex((x) => x.t === 'verbe' || x.t === 'enfant');
          const autreHeure = suite.slice(0, limite < 0 ? undefined : limite).some((x) => x.t === 'heure' || x.t === 'plage');
          if (seule && !seule.sens && j.sens && !autreHeure) seule.sens = j.sens;
          sens = j.sens ?? (p.heures.length ? undefined : sens);
          p.verbe = true;
          break;
        }
        case 'absence':
          p.absence = { motif: j.motif ?? p.absence?.motif, definitif: j.definitif ?? p.absence?.definitif ?? false };
          break;
        case 'retrait': retrait = true; break;
        case 'place': p.remplace ??= []; break;
        case 'aussi': p.aussi = true; break;
        case 'moment': p.moments.push(j.moment); break;
        case 'correction': correction = true; break;
        case 'sauf': sauf = true; break;
        case 'separateur': break;
        case 'mot':
        case 'impossible': break;
      }
    }
    liste.push(p);
    for (const x of liste) this.garderUneSeule(x);

    const faits = liste.filter((x) => aUnSujet(x) || aUnQuand(x) || aUnFait(x) || x.verbe || x.sauf.dates.length || x.sauf.enfants.length);
    if (retrait) {
      for (const x of faits) {
        x.retrait = true;
        x.absence ??= { definitif: false };
        // « Supprime tous les horaires de Léo » : tous ses jours habituels.
        if (!aUnQuand(x) && x.enfants.length && !x.heures.length && !x.plages.length && /(?:horaires|heures|jours)/i.test(this.texte)) x.habitude = null;
      }
    }

    // Ce qui n'est pas redit vient du fait précédent ; une date dite à la fin vaut aussi pour le début.
    faits.forEach((x, i) => {
      const avant = faits[i - 1];
      if (!avant) return;
      if (!aUnSujet(x)) { x.enfants = avant.enfants; x.tous = avant.tous; x.nounou = avant.nounou; }
      if (!aUnQuand(x)) copierQuand(avant, x);
      else {
        if (avant.habitude !== undefined && x.dates.length && x.dates.every((d) => d.jour && !d.numero && !d.semaine)) {
          x.habitude = x.dates.map((d) => d.jour as number);
          x.dates = [];
        }
        if (avant.depuis && !x.depuis && x.habitude !== undefined) x.depuis = avant.depuis;
        if (avant.semaine && !x.semaine && x.dates.every((d) => d.jour && !d.numero)) x.semaine = avant.semaine;
      }
      if (!aUnFait(x) && !x.moments.length && (!x.verbe || x.aussi)) {
        x.plages = avant.plages; x.heures = avant.heures; x.aussi = false; x.remplace = avant.remplace;
        if (avant.decalage) x.decalage = avant.decalage;
        if (avant.absence) x.absence = avant.absence;
      }
    });
    for (let i = faits.length - 2; i >= 0; i--) {
      const x = faits[i] as Proposition;
      const apres = faits[i + 1] as Proposition;
      if (!aUnQuand(x)) copierQuand(apres, x);
      if (!aUnSujet(x) && aUnFait(x)) { x.enfants = apres.enfants; x.tous = apres.tous; x.nounou = apres.nounou; }
    }
    this.accorderJours(faits);
    return faits;
  }

  private accorderJours(faits: Proposition[]) {
    const nus = (x: Proposition) => x.dates.length > 0 && x.dates.every((d) => d.jour && !d.numero && !d.semaine && !d.prochain);
    // « Le lundi 8h 16h et le jeudi 9h 17h, toutes les semaines » : dit une fois, ça vaut pour tout.
    if (faits.some((x) => x.habitude === null)) {
      for (const x of faits) if (nus(x) && !x.habitude) { x.habitude = x.dates.map((d) => d.jour as number); x.dates = []; }
    }
    // « Lundi et mardi…, et mercredi… » un mercredi : lundi et mardi sont la semaine prochaine, mercredi aussi.
    const ici = jourSemaine(this.contexte.aujourdhui);
    const dits = faits.filter(nus).flatMap((x) => x.dates);
    if (dits.some((d) => (d.jour as number) < ici)) for (const d of dits) if (d.jour === ici) d.semaine = 'prochaine';
  }

  /** « part à 16h30 après l'école » : l'heure est dite, la petite phrase ne la remplace pas. */
  private garderUneSeule(p: Proposition) {
    const chiffrees = p.heures.filter((h) => !estPhrase(h.heure));
    p.heures = p.heures.filter((h) => {
      if (!estPhrase(h.heure)) return true;
      const enTrop = (p.plages.length > 0 && !p.aussi) || chiffrees.some((c) => c.sens !== undefined && c.sens === h.sens);
      if (enTrop) this.noter(`Je n’ai pas tenu compte de : « ${h.heure.phrase} ».`);
      return !enTrop;
    });
  }

  // ————— Quand —————

  /** Les dates visées, ou les jours habituels à changer. */
  private quand(p: Proposition, i: number): { dates: DateISO[]; large: boolean } | { jours: number[] | null; depuis: DateISO } {
    const { aujourdhui } = this.contexte;
    if (p.semaine) {
      for (const d of [...p.dates, ...p.periodes.flatMap((x) => [x.de, x.a])]) if (d.jour && !d.numero) d.semaine ??= p.semaine;
    }
    const joursSeuls = p.dates.length > 0 && p.dates.every((d) => d.jour && !d.numero && !d.semaine && !d.prochain);
    const joursDits = () => uniques(p.dates.map((d) => d.jour).filter((j): j is number => j !== undefined));
    const semaineType = p.periodes.length === 1 && p.periodes.every(({ de, a }) =>
      de.jour && !de.numero && !de.semaine && !de.prochain && a.jour && !a.numero && !a.semaine);
    const joursPeriode = () => p.periodes.flatMap(({ de, a }) => {
      const debut = de.jour as number;
      return suite('2024-01-01', ((a.jour as number) - debut + 7) % 7 + 1).map((_, k) => ((debut - 1 + k) % 7) + 1);
    });

    // « Tous les lundis de janvier », « tous les jours du 4 au 15 » : ces jours-là, pendant cette période seulement.
    if (p.habitude !== undefined && (p.jusque || p.periodes.some(({ de, a }) => (de.numero ?? de.relatif) !== undefined && (a.numero ?? a.relatif) !== undefined))) {
      const { habitude, ...reste } = p;
      const periode = this.quand(reste, i);
      if ('dates' in periode) {
        const jours = habitude ?? [];
        const dates = periode.dates.filter((d) => (!jours.length || jours.includes(jourSemaine(d))) && (this.reposCompris || !ferie(d)));
        if (dates.length) return { dates, large: !jours.length };
      }
    }
    if (p.habitude !== undefined || (p.depuis && !p.jusque)) {
      if (p.absence?.motif && p.habitude === undefined && p.depuis) {
        const debut = p.depuis === 'maintenant' ? aujourdhui : placer(p.depuis, this.repere);
        const fin = lireReponseDate(this.demander({ cle: `retour:${i}`, texte: 'Jusqu’à quel jour ?', choix: [], libre: 'jour' }), this.repere);
        return { dates: intervalle(debut, fin), large: true };
      }
      const depuis = p.depuis && p.depuis !== 'maintenant' ? placer(p.depuis, this.repere) : aujourdhui;
      const jours = p.habitude ?? (semaineType ? joursPeriode() : joursSeuls ? joursDits() : null);
      return { jours: jours ? uniques(jours).sort() : null, depuis };
    }
    if (p.jusque) {
      const debut = p.depuis && p.depuis !== 'maintenant' ? placer(p.depuis, this.repere)
        : p.dates[0] ? placer(p.dates[0], this.repere) : aujourdhui;
      return { dates: intervalle(debut, finDePeriode(debut, p.jusque, this.repere)), large: true };
    }

    // « le lundi », « du lundi au vendredi » : une fois, ou toutes les semaines ?
    const definitif = p.absence?.definitif === true;
    if ((joursSeuls && (definitif || p.dates.every((d) => d.article) && !p.heures.length && !p.decalage && !p.remplace)) || (semaineType && !p.absence)) {
      const jours = semaineType ? joursPeriode() : joursDits();
      const dates = semaineType
        ? placerPeriode((p.periodes[0] as { de: RefDate }).de, (p.periodes[0] as { a: RefDate }).a, this.repere)
        : jours.map((j) => prochainJour(j, aujourdhui));
      const reponse = this.demander({
        cle: `regulier:${i}`,
        texte: 'Toutes les semaines, ou une seule fois ?',
        choix: [
          { valeur: 'toujours', libelle: semaineType ? 'Toutes les semaines' : `Tous les ${jours.map((j) => `${JOURS[j - 1]}s`).join(' et ')}` },
          { valeur: 'une-fois', libelle: semaineType
            ? periodeEnClair(dates[0] as DateISO, dates.at(-1) as DateISO, aujourdhui)
            : `Seulement ${dates.map((d) => dateEnClair(d, aujourdhui)).join(' et ')}` },
        ],
      });
      return reponse === 'toujours' ? { jours: jours.sort(), depuis: aujourdhui } : { dates, large: false };
    }
    const dates = [
      ...p.dates.map((d) => placer(d, this.repere)),
      ...p.periodes.flatMap(({ de, a }) => placerPeriode(de, a, this.repere)),
    ];
    if (dates.length) return { dates: uniques(dates).sort(), large: p.periodes.length > 0 };
    if (p.semaine) {
      const lundi = ajouterJours(lundiDe(aujourdhui), p.semaine === 'prochaine' ? 7 : 0);
      return { dates: suite(lundi, 7).filter((d) => d >= aujourdhui), large: true };
    }
    if (definitif && !p.tous) {
      const qui = this.prenoms(p.enfants);
      const reponse = this.demander({
        cle: `plus:${i}`,
        texte: `${qui} ne vient plus du tout ?`,
        choix: [{ valeur: 'toujours', libelle: 'Plus du tout, à partir d’aujourd’hui' }, { valeur: 'une-fois', libelle: 'Seulement un jour' }],
      });
      if (reponse === 'toujours') return { jours: null, depuis: aujourdhui };
    }
    if (this.contexte.jourOuvert) return { dates: [this.contexte.jourOuvert], large: false };
    const reponse = this.demander({
      cle: 'jour',
      texte: 'Quel jour ?',
      choix: [
        { valeur: aujourdhui, libelle: 'Aujourd’hui' },
        { valeur: ajouterJours(aujourdhui, 1), libelle: 'Demain' },
      ],
      libre: 'jour',
    });
    return { dates: [lireReponseDate(reponse, this.repere)], large: false };
  }

  // ————— Heures —————

  private verifier(minutes: number) {
    if (minutes > 24 * 60 || minutes % 60 > 59) throw new Echec('Je n’ai pas compris l’heure.');
    return minutes;
  }

  private noter12(dit: number, compris: number) {
    if (dit !== compris) this.noter(`J’ai compris ${heureEnClair(compris)} pour « ${heureEnClair(dit)} ».`);
    return compris;
  }
  private noter(note: string) { if (!this.notes.includes(note)) this.notes.push(note); }

  /** « il part à 5 heures » : 17h, d'après le sens et l'horaire habituel. */
  private situer(heure: Heure, sens: Sens, base: Plage[], apres?: Moment): Moment {
    return estPhrase(heure) ? heure.phrase : this.situerChiffres(heure, sens, base, typeof apres === 'number' ? apres : undefined);
  }

  private situerChiffres({ minutes, moment }: HeureChiffree, sens: Sens, base: Plage[], apres?: number): number {
    this.verifier(minutes);
    if (moment === 'matin' || minutes >= 12 * 60) return minutes;
    if (moment === 'soir') return minutes + 720;
    if (minutes >= 10 * 60) return minutes;
    // « 16h45, 7h45 » : « dix-sept » a été entendu « sept ».
    if (apres !== undefined && apres >= 13 * 60 && minutes >= 6 * 60 && minutes + 600 > apres) return this.noter12(minutes, minutes + 600);
    if (apres !== undefined) return this.noter12(minutes, minutes <= apres ? minutes + 720 : minutes);
    if (minutes < 6 * 60) return this.noter12(minutes, minutes + 720);
    const reperes = base.map((b) => (sens === 'arrivee' ? b.debut : b.fin)).filter((m) => typeof m === 'number');
    const ecart = (m: number) => Math.min(...reperes.map((x) => Math.abs(x - m)));
    if (reperes.length) return this.noter12(minutes, ecart(minutes + 720) < ecart(minutes) ? minutes + 720 : minutes);
    return this.noter12(minutes, sens === 'depart' && minutes < 7 * 60 ? minutes + 720 : minutes);
  }

  private situerPlage(debut: Heure, fin: Heure): Plage {
    const d = this.situer(debut, 'arrivee', []);
    const f = this.situer(fin, 'depart', [], d);
    if (!enOrdre(d, f)) throw new Echec(`Le départ (${heureEnClair(f)}) est avant l’arrivée (${heureEnClair(d)}).`);
    return { debut: d, fin: f };
  }

  private lireHeure(reponse: string, sens: Sens, apres?: Moment): Moment {
    const heure = lireMoment(mettreAuPropre(reponse));
    if (!heure) throw new Echec('Je n’ai pas compris l’heure.');
    return this.situer(heure, sens, [], apres);
  }

  private horairesConnus(enfantId: string): Plage[][] {
    const vues = new Map<string, Plage[]>();
    for (const h of this.planning.habitudes) if (h.enfantId === enfantId && h.plages.length) vues.set(plagesEnClair(h.plages), h.plages);
    return [...vues.values()].slice(0, 3);
  }

  private demanderFin(enfantId: string, debut: Moment, i: number): Moment {
    const connues = this.horairesConnus(enfantId).flatMap((h) => h.map((p) => p.fin)).filter((f) => typeof f === 'number').filter((f) => enOrdre(debut, f));
    const choix = uniques([...connues, ...[17 * 60, 17 * 60 + 30, 18 * 60].filter((f) => enOrdre(debut, f))]).slice(0, 3).sort((a, b) => a - b);
    return this.lireHeure(this.demander({
      cle: `fin:${i}:${enfantId}`,
      texte: `${this.enfant(enfantId).prenom} arrive ${aEnClair(debut)}. Jusqu’à quelle heure ?`,
      choix: choix.map((m) => ({ valeur: heureEnClair(m), libelle: heureEnClair(m) })),
      libre: 'heure',
    }), 'depart', debut);
  }

  private demanderDebut(enfantId: string, fin: Moment, i: number): Moment {
    const connues = this.horairesConnus(enfantId).flatMap((h) => h.map((p) => p.debut)).filter((d) => typeof d === 'number').filter((d) => enOrdre(d, fin));
    const choix = uniques([...connues, ...[8 * 60, 8 * 60 + 30, 9 * 60].filter((d) => enOrdre(d, fin))]).slice(0, 3).sort((a, b) => a - b);
    return this.lireHeure(this.demander({
      cle: `debut:${i}:${enfantId}`,
      texte: `${this.enfant(enfantId).prenom} part ${aEnClair(fin)}. À quelle heure arrive-t-il ce jour-là ?`.replace('arrive-t-il ce jour-là', 'est l’arrivée'),
      choix: choix.map((m) => ({ valeur: heureEnClair(m), libelle: heureEnClair(m) })),
      libre: 'heure',
    }), 'arrivee');
  }

  private demanderHoraire(enfantId: string, i: number, quand: string): Plage[] {
    const connus = this.horairesConnus(enfantId);
    const reponse = this.demander({
      cle: `horaire:${i}:${enfantId}`,
      texte: `De quelle heure à quelle heure pour ${this.enfant(enfantId).prenom}${quand} ?`,
      choix: connus.map((h) => ({ valeur: h.map((p) => `de ${heureEnClair(p.debut)} à ${heureEnClair(p.fin)}`).join(' et '), libelle: plagesEnClair(h) })),
      libre: 'plage',
    });
    const jetons = decouper(mettreAuPropre(reponse), []);
    const plages = jetons.flatMap((j) => (j.t === 'plage' ? [this.situerPlage(j.debut, j.fin)] : []));
    if (plages.length) return ranger(plages);
    const [a, b] = jetons.flatMap((j) => (j.t === 'heure' ? [j.heure] : []));
    if (a && b) return [this.situerPlage(a, b)];
    if (a) {
      const debut = this.situer(a, 'arrivee', []);
      return [{ debut, fin: this.demanderFin(enfantId, debut, i) }];
    }
    throw new Echec('Je n’ai pas compris les heures.');
  }

  private finHabituelle = (base: Plage[], debut: Moment) =>
    base.findLast((b) => placeFin(b) > placeDebut({ debut, fin: b.fin }) && enOrdre(debut, b.fin))?.fin;

  /** Les passages après le changement, à partir de ceux qui étaient prévus. */
  private calculer(p: Proposition, enfantId: string, base: Plage[], i: number, quand: string): Plage[] {
    const partie = (moment: 'matin' | 'apres-midi') => base.flatMap((b) => {
      return moment === 'matin' ? couper(b, 0, 12 * 60) : couper(b, 13 * 60, 24 * 60);
    });
    const [moment] = uniques(p.moments).length === 1 ? p.moments : [];

    if (p.absence && p.heures.every((h) => estPhrase(h.heure))) {
      // « ne vient pas après l'école » : seulement ce passage-là, s'il existe.
      const phrases = p.heures.flatMap((h) => (estPhrase(h.heure) ? [h.heure.phrase] : []));
      if (phrases.length) {
        const reste = base.filter((b) => !phrases.some((x) => x === b.debut || x === b.fin));
        if (reste.length < base.length) return reste;
        this.noter(`Je n’ai pas tenu compte de : ${phrases.map((x) => `« ${x} »`).join(', ')}.`);
      }
      if (p.plages.length) {
        const [trou] = p.plages.map((x) => this.situerPlage(x.debut, x.fin));
        if (trou) return base.flatMap((b) => [...couper(b, 0, placeDebut(trou)), ...couper(b, placeFin(trou), 24 * 60)]);
      }
      return moment && !p.absence.motif ? partie(moment === 'matin' ? 'apres-midi' : 'matin') : [];
    }
    if (p.plages.length && p.heures.length && !p.ancienne && !p.decalage && !p.heures.some((h) => estPhrase(h.heure))) {
      // « à 8h45, 9h45, 16h45, 17h45 » : arrivée, départ, arrivée, départ.
      const { suite } = p;
      if (suite.length === 2 * p.plages.length + p.heures.length && suite[0]?.sens !== 'depart' && (suite.length % 2 === 0 || !p.aussi && suite.at(-1)?.sens !== 'depart')) {
        const heures = suite.map(({ heure }, k) => ({ heure, sens: k % 2 ? 'depart' as const : 'arrivee' as const }));
        return this.poserHeures({ ...p, plages: [], heures }, enfantId, base, i);
      }
    }
    if (p.plages.length) {
      const dites: Plage[] = [];
      for (const x of p.plages) {
        // « 8h45 9h45, 6h45 7h45 » : le second passage est le soir, « seize » a été entendu « six » ou « sept ».
        const precedente = dites.at(-1)?.fin;
        const soir = !x.debut.moment && x.debut.minutes >= 6 * 60 && x.debut.minutes < 10 * 60 && typeof precedente === 'number'
          && precedente > x.debut.minutes && precedente < 12 * 60
          && (x.fin.minutes < 12 * 60 || x.debut.minutes + 600 < x.fin.minutes);
        dites.push(this.situerPlage(soir ? { minutes: this.noter12(x.debut.minutes, x.debut.minutes + 600) } : x.debut, x.fin));
      }
      // « de 8h à 12h et revient à 14h » : le second passage finit comme d'habitude.
      const retour = p.heures.find((h) => h.sens !== 'depart');
      if (retour && p.aussi) {
        const debut = this.situer(retour.heure, 'arrivee', []);
        dites.push({ debut, fin: this.finHabituelle(base, debut) ?? this.demanderFin(enfantId, debut, i) });
      }
      // « de 7h30 à 8h30 et elle revient de 16h30 à 18h » : la journée est dite en entier.
      if (!p.aussi || retour || dites.length > 1) return ranger(dites);
      const ensemble = ranger([...base, ...dites]);
      return memesPlages(ensemble, base) ? ranger(dites) : ensemble;
    }
    if (p.decalage) {
      const sens = p.decalage.sens ?? 'arrivee';
      const cible = sens === 'arrivee' ? base[0] : base.at(-1);
      if (!cible) return this.demanderHoraire(enfantId, i, quand);
      const actuel = sens === 'arrivee' ? cible.debut : cible.fin;
      let nouveau: Moment;
      if (p.heures[0]) nouveau = this.situer(p.heures[0].heure, sens, base);
      else if (typeof actuel === 'string') {
        throw new Echec(`${this.enfant(enfantId).prenom} ${sens === 'arrivee' ? 'arrive' : 'part'} ${actuel}, sans heure précise. Dis-moi la nouvelle heure.`);
      } else if (p.decalage.minutes === null) {
        nouveau = this.lireHeure(this.demander({
          cle: `heure:${i}:${enfantId}`,
          texte: `${this.enfant(enfantId).prenom} ${sens === 'arrivee' ? 'arrive' : 'part'} à quelle heure ? D’habitude, c’est ${heureEnClair(actuel)}.`,
          choix: [15, 30, 60].map((m) => heureEnClair(actuel + m * (p.decalage?.signe ?? 1))).map((h) => ({ valeur: h, libelle: h })),
          libre: 'heure',
        }), sens, sens === 'depart' ? cible.debut : undefined);
      } else nouveau = actuel + p.decalage.minutes * p.decalage.signe;
      return this.deplacer(base, cible, sens, nouveau, enfantId, i);
    }
    if (p.heures.length) return this.poserHeures(p, enfantId, base, i, moment);
    if (moment && base.length) {
      const morceau = partie(moment);
      if (morceau.length) return morceau;
    }
    return base.length && !p.aussi ? base : this.demanderHoraire(enfantId, i, quand);
  }

  private poserHeures(p: Proposition, enfantId: string, base: Plage[], i: number, moment?: 'matin' | 'apres-midi'): Plage[] {
    const preciser = (h: Heure): Heure => (!estPhrase(h) && moment === 'apres-midi' && !h.moment && h.minutes < 9 * 60 ? { ...h, moment: 'soir' } : h);
    // Sans verbe clair : la première heure est l'arrivée, la seconde le départ, sauf si « au lieu de » désigne le départ.
    const { ancienne } = p;
    const heures = p.heures.map((h, k) => {
      let sens = h.sens;
      if (!sens && ancienne && base.some((b) => b.fin === ancienne.minutes || b.fin === ancienne.minutes + 720)) sens = 'depart';
      return { heure: preciser(h.heure), sens: sens ?? (k % 2 ? 'depart' as const : 'arrivee' as const) };
    });
    if (heures.length === 2 && heures[0]?.sens === heures[1]?.sens) {
      const [a, b] = heures as [HeureDite, HeureDite];
      if (estPhrase(a.heure) || estPhrase(b.heure) || a.heure.minutes !== b.heure.minutes) { a.sens = 'arrivee'; b.sens = 'depart'; }
    }
    // « part après l'école et arrive à 8h » : dans l'ordre de la journée.
    const [d, a] = heures;
    if (heures.length === 2 && d?.sens === 'depart' && a?.sens === 'arrivee' && !p.aussi) {
      const passage = { debut: this.situer(a.heure, 'arrivee', base), fin: this.situer(d.heure, 'depart', base) };
      if ((estPhrase(a.heure) || estPhrase(d.heure)) && placeDebut(passage) < placeFin(passage)) return [passage];
    }
    if (heures.length === 1) {
      const [h] = heures as [{ heure: Heure; sens: Sens }];
      const m = this.situer(h.heure, h.sens, base);
      if (p.aussi || !base.length) {
        const passage = h.sens === 'arrivee' ? { debut: m, fin: this.demanderFin(enfantId, m, i) } : { debut: this.demanderDebut(enfantId, m, i), fin: m };
        return ranger([...base, passage]);
      }
      const passageDit = h.sens === 'arrivee' ? { debut: m, fin: 'soir' } : { debut: 0, fin: m };
      const repere = ancienne ? this.situerChiffres(ancienne, h.sens, base) : h.sens === 'arrivee' ? placeDebut(passageDit) : placeFin(passageDit);
      const ecart = (b: Plage) => Math.abs((h.sens === 'arrivee' ? placeDebut(b) : placeFin(b)) - repere);
      const cible = [...base].sort((a, b) => ecart(a) - ecart(b))[0] as Plage;
      const actuel = h.sens === 'arrivee' ? cible.debut : cible.fin;
      if (ancienne && actuel !== repere) this.noter(`C’était ${heureEnClair(actuel)}, pas ${heureEnClair(repere)}.`);
      return this.deplacer(base, cible, h.sens, m, enfantId, i);
    }
    const passages: Plage[] = [];
    let ouvert: Moment | undefined;
    for (const h of heures) {
      if (h.sens === 'arrivee') {
        ouvert = this.situer(h.heure, 'arrivee', passages.length ? [] : base);
        const precedente = passages.at(-1);
        if (typeof ouvert === 'number' && typeof precedente?.fin === 'number' && ouvert < precedente.fin && ouvert < 720) ouvert += ouvert >= 6 * 60 ? 600 : 720;
      } else {
        const debut: Moment = ouvert ?? base[0]?.debut ?? this.demanderDebut(enfantId, estPhrase(h.heure) ? h.heure.phrase : h.heure.minutes, i);
        const fin = this.situer(h.heure, 'depart', base, debut);
        if (!enOrdre(debut, fin)) throw new Echec(`Le départ (${heureEnClair(fin)}) est avant l’arrivée (${heureEnClair(debut)}).`);
        passages.push({ debut, fin });
        ouvert = undefined;
      }
    }
    if (ouvert !== undefined) {
      const debut = ouvert;
      passages.push({ debut, fin: this.finHabituelle(base, debut) ?? this.demanderFin(enfantId, debut, i) });
    }
    return ranger(passages);
  }

  private deplacer(base: Plage[], cible: Plage, sens: Sens, m: Moment, enfantId: string, i: number): Plage[] {
    let change: Plage = sens === 'arrivee' ? { ...cible, debut: m } : { ...cible, fin: m };
    if (!enOrdre(change.debut, change.fin)) {
      if (sens === 'depart') throw new Echec(`${this.enfant(enfantId).prenom} arrive ${aEnClair(cible.debut)} : le départ ne peut pas être à ${heureEnClair(m)}.`);
      change = { debut: m, fin: this.demanderFin(enfantId, m, i) };
    }
    return ranger(base.map((b) => (b === cible ? change : b)));
  }

  // ————— Changements —————

  private appliquer(p: Proposition, i: number) {
    if (p.absence?.motif) {
      if (!p.enfants.length && !p.tous) { this.vacancesNounou(p, i); return; }
      if (p.retrait) { this.finirVacances(p, i); return; }
    } else if (p.nounou && !p.enfants.length) {
      if (!p.absence) throw new Echec(`Pour la nounou, je note seulement les vacances. ${DATES_VACANCES}`);
      p.tous = true;
    }
    if (!p.enfants.length && !p.tous) {
      if (!aUnFait(p) && !p.verbe) throw new Echec('Je n’ai pas compris ce qui change.');
      const { enfants } = this.planning;
      if (!enfants.length) throw new Echec('Il n’y a pas encore d’enfant. Dis par exemple : « Ajoute un enfant, Léo ».');
      const reponse = this.demander({ cle: `qui:${i}`, texte: 'Pour quel enfant ?', choix: enfants.map((e) => ({ valeur: e.id, libelle: e.prenom })) });
      p.enfants = [reponse];
    }
    if (!aUnFait(p) && !p.verbe && !p.moments.length) {
      throw new Echec(`Je n’ai pas compris ce qui change pour ${p.tous ? 'les enfants' : this.prenoms(p.enfants)}.`);
    }
    if (p.absence && p.heures.length === 1 && !p.verbe && !p.heures.some((h) => estPhrase(h.heure))) {
      throw new Echec('Dis-moi la nouvelle heure, par exemple : « Léo arrive à 9h ».');
    }
    if (p.absence?.motif && (p.heures.length || p.plages.length)) throw new Echec('J’ai entendu des vacances et des heures. Dis-le en deux phrases.');
    const quand = this.sansExceptions(p, this.quand(p, i));
    if ('jours' in quand) this.changerHabitude(p, i, quand.jours, quand.depuis);
    else if (p.remplace) this.remplacer(p, i, quand.dates);
    else this.changerDates(p, i, quand.dates, quand.large);
  }

  /** « du lundi au vendredi sauf le mercredi », « tout le monde sauf Emma » */
  private sansExceptions<Q extends ReturnType<Lecture['quand']>>(p: Proposition, quand: Q): Q {
    const { dates, enfants } = p.sauf;
    if (enfants.length) {
      p.enfants = (p.tous ? this.planning.enfants.map((e) => e.id) : p.enfants).filter((id) => !enfants.includes(id));
      p.tous = false;
    }
    if (!dates.length) return quand;
    const nus = dates.filter((d) => d.jour && !d.numero).map((d) => d.jour as number);
    const precises = dates.filter((d) => !d.jour || d.numero).map((d) => placer(d, this.repere));
    if ('jours' in quand) {
      if (precises.length) throw new Echec('Pour un seul jour d’exception, dis-le dans une deuxième phrase.');
      return { ...quand, jours: (quand.jours ?? [1, 2, 3, 4, 5]).filter((j) => !nus.includes(j)) };
    }
    return { ...quand, dates: quand.dates.filter((d) => !nus.includes(jourSemaine(d)) && !precises.includes(d)) };
  }

  /** Toute la période, week-ends compris. Les horaires des enfants ne sont pas touchés. */
  private vacancesNounou(p: Proposition, i: number) {
    const { aujourdhui } = this.contexte;
    if (p.heures.length || p.plages.length) throw new Echec('J’ai entendu des vacances et des heures. Dis-le en deux phrases.');
    const { vacances } = this.planning;
    let dates: DateISO[];
    if (p.retrait && !aUnQuand(p)) dates = this.periodeAVenir(vacances, i);
    else if (!aUnQuand(p)) throw new Echec(DATES_VACANCES);
    else if (p.retrait && p.depuis) {
      const debut = p.depuis === 'maintenant' ? aujourdhui : placer(p.depuis, this.repere);
      dates = vacances.filter((d) => d >= debut);
    } else dates = this.sansRepos(this.duree(p) ?? this.datesDe(p, i), p.retrait);
    if (p.retrait) {
      dates = dates.filter((d) => vacances.includes(d));
      if (!dates.length) throw new Echec(`${NOUNOU} n’est pas en vacances à ces dates.`);
    }
    this.faire({ type: 'changerVacances', dates, enVacances: !p.retrait });
  }

  private datesDe(p: Proposition, i: number): DateISO[] {
    const quand = this.quand(p, i);
    if ('jours' in quand) throw new Echec(DATES_VACANCES);
    return quand.dates;
  }

  /** « une semaine de vacances à partir du 8 février » */
  private duree(p: Proposition): DateISO[] | null {
    const m = /(?:^|[^a-z])(?<!dans )(une|\d+) (semaine|jour)s?(?![a-z])/.exec(aplatir(this.texte));
    const depart = p.depuis && p.depuis !== 'maintenant' ? p.depuis : p.dates.length === 1 && !p.jusque ? p.dates[0] : undefined;
    if (!m || !depart || p.periodes.length) return null;
    return suite(placer(depart, this.repere), (m[1] === 'une' ? 1 : Number(m[1])) * (m[2] === 'semaine' ? 7 : 1));
  }

  /** « annule mes vacances » : celles à venir, ou une question s'il y en a plusieurs. */
  /** Une période ne compte pas les week-ends ni les jours fériés, sauf s'il y a une garde ou si c'est demandé. */
  private sansRepos(dates: DateISO[], garder = false): DateISO[] {
    if (garder || this.reposCompris || dates.length < 3) return dates;
    const utiles = dates.filter((d) => estOuvre(d) || this.planning.enfants.some((e) => plagesDu(this.planning, e.id, d).length));
    return utiles.length ? utiles : dates;
  }

  private periodeAVenir(vacances: DateISO[], i: number): DateISO[] {
    const { aujourdhui } = this.contexte;
    const aVenir = vacances.filter((d) => d >= aujourdhui);
    const periodes = enPeriodes(aVenir, true);
    if (!periodes.length) throw new Echec('Il n’y a pas de vacances à venir.');
    if (periodes.length === 1) return aVenir;
    const debut = this.demander({
      cle: `vacances:${i}`, texte: 'Quelles vacances ?',
      choix: periodes.map(([a, b]) => ({ valeur: a, libelle: a === b ? dateEnClair(a, aujourdhui) : periodeEnClair(a, b, aujourdhui) })),
    });
    const [a, b] = periodes.find(([x]) => x === debut) ?? [debut, debut];
    return aVenir.filter((d) => d >= a && d <= b);
  }

  /** « annule les vacances de Léo » : ses horaires habituels reviennent. */
  private finirVacances(p: Proposition, i: number) {
    const dites = aUnQuand(p) ? this.datesDe(p, i) : null;
    for (const enfant of this.planning.enfants.filter((e) => p.tous || p.enfants.includes(e.id))) {
      const siennes = Object.keys(this.planning.exceptions).sort()
        .filter((d) => this.planning.exceptions[d]?.[enfant.id]?.motif && (dites ? dites.includes(d) : d >= this.contexte.aujourdhui));
      if (!siennes.length && !p.tous) throw new Echec(`${enfant.prenom} n’est pas en vacances.`);
      const parHoraire = new Map<string, { plages: Plage[]; dates: DateISO[] }>();
      for (const d of siennes) {
        const plages = attendu(this.planning, enfant.id, d);
        const groupe = parHoraire.get(plagesEnClair(plages)) ?? { plages, dates: [] };
        groupe.dates.push(d);
        parHoraire.set(plagesEnClair(plages), groupe);
      }
      for (const g of parHoraire.values()) this.faire({ type: 'changerJours', enfantId: enfant.id, ...g });
    }
    if (!this.actions.length) throw new Echec('Il n’y a pas de vacances à venir.');
  }

  private changerHabitude(p: Proposition, i: number, joursDits: number[] | null, depuis: DateISO) {
    if (p.remplace) throw new Echec('Un remplacement se fait pour un jour précis, pas toutes les semaines.');
    const ids = p.tous ? this.planning.enfants.map((e) => e.id) : p.enfants;
    for (const enfantId of ids) {
      const habituels = [1, 2, 3, 4, 5, 6, 7].filter((j) => habituel(this.planning, enfantId, prochainJour(j, depuis)).length);
      let jours = joursDits ?? habituels;
      if (!jours.length) {
        if (p.absence) throw new Echec(`${this.enfant(enfantId).prenom} n’a pas d’horaire habituel.`);
        const reponse = this.demander({
          cle: `jours:${i}`, texte: `Quels jours vient ${this.enfant(enfantId).prenom} ?`,
          choix: [{ valeur: 'du lundi au vendredi', libelle: 'Du lundi au vendredi' }], libre: 'jours',
        });
        jours = lireJours(reponse);
        if (!jours.length) throw new Echec('Je n’ai pas compris les jours.');
      }
      const groupes: { plages: Plage[]; jours: number[] }[] = [];
      for (const jour of jours) {
        const cle = `h:${enfantId}:${jour}`;
        const base = habituel(this.planning, enfantId, prochainJour(jour, depuis));
        const plages = this.calculer(this.touches.has(cle) && p.plages.length ? { ...p, aussi: true } : p, enfantId, base, i, '');
        this.touches.add(cle);
        const groupe = groupes.find((g) => memesPlages(g.plages, plages));
        if (groupe) groupe.jours.push(jour);
        else groupes.push({ plages, jours: [jour] });
      }
      for (const g of groupes) this.faire({ type: 'changerHabitude', enfantId, jours: g.jours, depuis, plages: g.plages });
    }
  }

  private changerDates(p: Proposition, i: number, dates: DateISO[], large: boolean) {
    const { planning } = this;
    const prevu = (id: string, d: DateISO) => {
      const jour = plagesDu(planning, id, d);
      return jour.length ? jour : habituel(planning, id, d);
    };
    const ids = p.tous
      ? planning.enfants.map((e) => e.id).filter((id) => dates.some((d) => gardesDu(planning, d).some((g) => g.enfant.id === id)))
      : p.enfants;
    if (!ids.length) throw new Echec(dates.length === 1 ? `Personne n’est prévu ${dateEnClair(dates[0] as DateISO, this.contexte.aujourdhui)}.` : 'Personne n’est prévu sur ces dates.');

    for (const enfantId of ids) {
      let visees = dates;
      const absent = p.absence && !p.heures.length;
      if (absent && large) visees = this.sansRepos(dates);
      else if (p.tous) visees = dates.filter((d) => plagesDu(planning, enfantId, d).length);
      else if (large) {
        // Sur une période, seuls ses jours de garde changent ; sinon du lundi au vendredi.
        // « Tout le mois de janvier de 8h à 17h » : tous les jours, week-ends et jours fériés à part.
        const complet = (this.moisEntier || this.reposCompris) && (p.plages.length > 0 || p.heures.length > 1);
        const siens = complet ? [] : dates.filter((d) => (this.reposCompris || !ferie(d)) && prevu(enfantId, d).length);
        const ouvres = this.reposCompris ? dates : dates.filter(estOuvre);
        visees = siens.length ? siens : ouvres.length ? ouvres : dates;
      }
      const groupes: { plages: Plage[]; dates: DateISO[] }[] = [];
      for (const date of visees) {
        const cle = `${enfantId}:${date}`;
        const plages = this.calculer(
          this.touches.has(cle) && p.plages.length ? { ...p, aussi: true } : p, enfantId,
          this.touches.has(cle) ? plagesDu(this.planning, enfantId, date) : prevu(enfantId, date),
          i, visees.length === 1 ? ` ${dateEnClair(date, this.contexte.aujourdhui)}` : '',
        );
        this.touches.add(cle);
        const groupe = groupes.find((g) => memesPlages(g.plages, plages));
        if (groupe) groupe.dates.push(date);
        else groupes.push({ plages, dates: [date] });
      }
      for (const g of groupes) {
        this.faire({
          type: 'changerJours', enfantId, dates: g.dates, plages: g.plages,
          ...(p.absence?.motif && !g.plages.length && { motif: p.absence.motif }),
        });
      }
    }
  }

  private remplacer(p: Proposition, i: number, dates: DateISO[]) {
    const [nouveau] = p.enfants;
    const prevus = uniques(dates.flatMap((d) => gardesDu(this.planning, d).map((g) => g.enfant))).filter((e) => e.id !== nouveau);
    const ancien = p.remplace?.[0] ?? (prevus.length ? this.demander({
      cle: `place:${i}`, texte: 'À la place de qui ?', choix: prevus.map((e) => ({ valeur: e.id, libelle: e.prenom })),
    }) : undefined);
    if (!ancien || !nouveau || ancien === nouveau) throw new Echec('Je n’ai pas compris qui remplace qui.');
    for (const date of dates) {
      const places = plagesDu(this.planning, ancien, date);
      if (!places.length) throw new Echec(`${this.enfant(ancien).prenom} n’est pas prévu ${dateEnClair(date, this.contexte.aujourdhui)}.`.replace('n’est pas prévu', 'ne vient pas'));
      const plages = p.plages.length || p.heures.length
        ? this.calculer({ ...p, absence: undefined } as unknown as Proposition, nouveau, places, i, '')
        : ranger([...plagesDu(this.planning, nouveau, date), ...places]);
      this.faire({ type: 'changerJours', enfantId: ancien, dates: [date], plages: [] });
      this.faire({ type: 'changerJours', enfantId: nouveau, dates: [date], plages });
    }
  }
}

/** « vacances en août » : du 1er au dernier jour du mois. */
const REPOS_COMPRIS = /(?:,? ?(?:et |y compris |avec |même )?(?:les |le )?(?:week[- ]?ends?|samedis? et(?: les)? dimanches?|jours fériés)(?: et (?:les )?(?:week[- ]?ends?|jours fériés))? (?:aussi|compris|inclus)|y compris (?:les |le )?(?:week[- ]?ends?|jours fériés)|(?:7|sept) jours sur (?:7|sept))/iu;
const WEEK_END = /(?<!\p{L})((?:tous )?)(?:les |le |ce )?week[- ]?ends?(?: prochain| qui vient)?(?!\p{L})/giu;

/** « la semaine du 18 janvier » : du lundi au vendredi de cette semaine-là. */
function semaineDatee(texte: string, aujourdhui: DateISO): string {
  const motif = new RegExp(`(?:toute )?(?:la )?semaine du (?:lundi )?(\\d{1,2})(?![\\dh])(?: (${MOIS.join('|')}))?(?! ?(?:au|à|jusqu))`, 'giu');
  return texte.replace(motif, (tout, jour: string, nom?: string) => {
    const m = nom ? MOIS.findIndex((x) => x === nom.toLowerCase()) + 1 : mois(aujourdhui) + (Number(jour) < jourDuMois(aujourdhui) - 6 ? 1 : 0);
    const an = annee(aujourdhui) + (m > 12 || m < mois(aujourdhui) ? 1 : 0);
    const dit = creerDate(an, ((m - 1) % 12) + 1, Number(jour));
    if (!dit) return tout;
    const enClair = (d: DateISO) => `${jourDuMois(d)} ${MOIS[mois(d) - 1]}`;
    return `du ${enClair(lundiDe(dit))} au ${enClair(ajouterJours(lundiDe(dit), 4))}`;
  });
}

/** « tout le mois de janvier », « jusqu'à fin mars » : les vraies dates de début et de fin. */
function moisEntiers(texte: string, aujourdhui: DateISO, enfants: Enfant[]): string {
  const nom = `(${MOIS.join('|')})(?!\\p{L})`;
  const debutDe = '(?<![\\p{L}\\d])';
  const numeroMois = (m: string) => MOIS.findIndex((x) => x === m.toLowerCase()) + 1;
  const dernier = (n: number, a = annee(aujourdhui) + (n < mois(aujourdhui) ? 1 : 0)) =>
    jourDuMois(ajouterJours(creerDate(a, n + 1, 1) as DateISO, -1));
  const du = (a: string, b = a) => `du 1er ${a.toLowerCase()} au ${dernier(numeroMois(b))} ${b.toLowerCase()}`;
  const ici = MOIS[mois(aujourdhui) - 1] as string;
  const prochain = MOIS[mois(aujourdhui) % 12] as string;
  const estEnfant = (m: string) => enfants.some((e) => sansAccent(e.prenom) === sansAccent(m));
  const motif = (source: string) => new RegExp(debutDe + source, 'giu');
  return texte
    .replace(motif(`(jusqu['’]à|jusque|à) (?:la )?fin (?:du mois )?(?:de |d['’])?${nom}`), (_, _a: string, m: string) => `jusqu’au ${dernier(numeroMois(m))} ${m.toLowerCase()}`)
    .replace(motif('(?:jusqu[\'’]à|jusque|à) (?:la )?fin du mois(?: prochain)?(?!\\p{L})'), (tout) => {
      const m = /prochain/i.test(tout) ? prochain : ici;
      return `jusqu’au ${dernier(numeroMois(m))} ${m}`;
    })
    .replace(motif(`(?:tout )?(?:de|d['’]) ?${nom}(?: jusqu['’]à| à| jusqu['’]en) ${nom}`), (_, a: string, b: string) => du(a, b))
    .replace(motif(`((?:tous les|chaque) [\\p{L} ,]{4,60}?) (?:du mois de |du mois d['’]|de |d['’]|en |au mois de |au mois d['’])${nom}`), (_, avant: string, m: string) => `${avant} ${du(m)}`)
    .replace(motif(`(?:pour |pendant |sur |durant )?(?:(?:tout |tous )?(?:le |les |au |du )?mois d(?:e |['’])|en |tout |pour |pendant |sur )${nom}`), (tout, m: string) =>
      (/^(?:pour|sur) \p{L}+$/iu.test(tout) && estEnfant(m) ? tout : du(m)))
    .replace(motif('(?:pour |pendant |sur )?(?:tout )?le mois (?:prochain|qui vient|d[\'’]après)(?!\\p{L})'), () => du(prochain))
    .replace(motif('(?:pour |pendant |sur )?(?:tout (?:le|ce) mois|ce mois)(?:-ci)?(?!\\p{L})(?! prochain)'), () => `du ${jourDuMois(aujourdhui)} ${ici} au ${dernier(mois(aujourdhui))} ${ici}`);
}

/** La partie d'un passage entre deux heures. Une phrase reste telle quelle si elle tombe dedans. */
function couper(p: Plage, de: number, a: number): Plage[] {
  const [debut, fin] = [placeDebut(p), placeFin(p)];
  if (Math.max(debut, de) >= Math.min(fin, a)) return [];
  return [{ debut: debut >= de ? p.debut : de, fin: fin <= a ? p.fin : a }];
}

function copierQuand(de: Proposition, vers: Proposition) {
  vers.dates = de.dates.map((d) => ({ ...d }));
  vers.periodes = de.periodes;
  if (de.semaine) vers.semaine = de.semaine;
  if (de.habitude !== undefined) vers.habitude = de.habitude;
  if (de.depuis) vers.depuis = de.depuis;
  if (de.jusque) vers.jusque = de.jusque;
}

function lireJours(texte: string): number[] {
  return uniques(decouper(mettreAuPropre(texte), []).flatMap((j): number[] => {
    if (j.t === 'habitude') return j.jours ?? [];
    if (j.t === 'date') return j.ref.jour ? [j.ref.jour] : [];
    if (j.t === 'periode' && j.de.jour && j.a.jour) {
      const [de, a] = [j.de.jour, j.a.jour];
      return [1, 2, 3, 4, 5, 6, 7].filter((n) => (de <= a ? n >= de && n <= a : n >= de || n <= a));
    }
    return [];
  })).sort();
}

export function comprendre(entendu: string, contexte: Contexte, reponses: Reponses = {}): Resultat {
  const texte = mettreAuPropre(entendu, contexte.planning.enfants.map((e) => e.prenom)).trim();
  // D'abord sans le hors sujet. Si rien n'en sort, la parole entière : elle ne compte que si tout est clair.
  const triee = lireUneFois(texte, contexte, reponses, true);
  if (triee.type !== 'incompris') return triee;
  const entiere = lireUneFois(texte, contexte, reponses, false);
  return entiere.type === 'incompris' || entiere.type === 'question' ? triee : entiere;
}

function lireUneFois(texte: string, contexte: Contexte, reponses: Reponses, tri: boolean): Resultat {
  const lecture = new Lecture(contexte, reponses, tri);
  try {
    lecture.lire(texte);
    if (lecture.saisie) return lecture.saisie;
    return { type: 'actions', actions: lecture.actions, notes: lecture.notes, ...(lecture.suivi && { suite: true }) };
  } catch (e) {
    if (e instanceof Demande) return { type: 'question', question: e.question };
    if (e instanceof Echec) return { type: 'incompris', message: e.message };
    throw e;
  }
}

/** Associe une réponse dite à la voix à la question. Rend null si elle n'y répond pas. */
export function repondre(question: Question, dit: string): string | null {
  const texte = mettreAuPropre(dit, question.choix.map((c) => c.libelle).filter((l) => /^\p{L}+$/u.test(l))).trim();
  const mots = (s: string) => sansAccent(s).replace(/[’']/g, ' ').match(/[a-z0-9]+/g)?.filter((m) => m.length > 1 || /\d/.test(m)) ?? [];
  const dits = mots(texte).filter((m) => !/^(euh|le|la|les|pour|non|en|c|est|oui|du|de|au|et|alors|ben|bah|a|il|elle)$/.test(m) || LONGUES.test(m));
  const plat = sansAccent(texte);
  const { choix } = question;

  if (dits.length) {
    const candidats = choix.filter((c) => { const m = mots(c.libelle); return dits.every((d) => m.includes(d)); });
    if (candidats.length === 1) return (candidats[0] as Choix).valeur;
    const exact = candidats.find((c) => mots(c.libelle).join(' ') === dits.join(' '));
    if (exact) return exact.valeur;
  }
  const valeurDe = (v: string) => (choix.some((c) => c.valeur === v) ? v : undefined);
  const regulier = /toujours|chaque|toutes? les|tous les|definitiv/.test(plat) ? valeurDe('toujours')
    : /une (seule )?fois|cette semaine|seulement|juste|que cette/.test(plat) ? valeurDe('une-fois') : undefined;
  if (regulier) return regulier;
  const rang = /\b(1er|premiere?)\b/.test(plat) ? 0 : /\b(2e|2eme|deuxieme|seconde?)\b/.test(plat) ? 1 : /\b(3e|3eme|troisieme)\b/.test(plat) ? 2 : /\bdernier/.test(plat) ? choix.length - 1 : -1;
  if (rang >= 0 && choix[rang]) return choix[rang].valeur;
  if (/^(?:euh )?oui\b/.test(plat) && dits.length === 0 && choix[0]) return choix[0].valeur;
  if (/^(?:euh )?non\b/.test(plat) && dits.length === 0 && choix.length === 2) return (choix[1] as Choix).valeur;

  const jetons = decouper(texte, []);
  const contient = (...types: Jeton['t'][]) => jetons.some((j) => types.includes(j.t));
  switch (question.libre) {
    case 'heure': {
      if (contient('heure')) return texte;
      const seul = /^\D*(\d{1,2})\D*$/.exec(texte);
      return seul ? `${seul[1]}h` : lireMoment(texte) ? texte : null;
    }
    case 'plage': return contient('plage', 'heure') ? texte : null;
    case 'jour': {
      if (contient('date', 'jusque', 'depuis')) return texte;
      const seul = /^\D*(\d{1,2})\D*$/.exec(texte);
      return seul ? `le ${seul[1]}` : null;
    }
    case 'jours': return lireJours(texte).length ? texte : null;
    case 'prenom': {
      const seuls = texte.replace(/^(?:euh|alors|c'est|il s'appelle|elle s'appelle|[ ,])+/i, '').match(/[\p{L}-]+/u);
      return seuls ? seuls[0] : null;
    }
    case undefined: return null;
  }
}

