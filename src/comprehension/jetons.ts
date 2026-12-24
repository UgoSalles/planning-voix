// Découpe une phrase mise au propre en éléments utiles : enfants, dates, heures, absences…
// Aucune décision ici : l'interprétation se fait dans comprendre.ts.

import type { Enfant } from '../planning/types';
import { JOURS, MOIS } from '../planning/dates';
import { memePrenom } from './prononciation';
import { ecartSonore } from './son';
import { sansAccent, son } from './son';

/** Une date telle qu'elle est dite, pas encore placée dans le calendrier. */
export type RefDate = {
  relatif?: number;
  jour?: number;
  numero?: number;
  mois?: number;
  annee?: number;
  semaine?: 'cette' | 'prochaine';
  prochain?: boolean;
  /** « le lundi » : un seul lundi, ou tous ? */
  article?: boolean;
};
export type Heure = { minutes: number; moment?: 'matin' | 'soir' };
export type Sens = 'arrivee' | 'depart';

export type Jeton =
  | { t: 'enfant'; id: string }
  | { t: 'mot'; mot: string; proche?: Enfant }
  | { t: 'date'; ref: RefDate }
  | { t: 'periode'; de: RefDate; a: RefDate }
  | { t: 'semaine'; quand: 'cette' | 'prochaine' }
  | { t: 'habitude'; jours: number[] | null }
  | { t: 'depuis'; ref?: RefDate }
  | { t: 'jusque'; ref: RefDate }
  | { t: 'plage'; debut: Heure; fin: Heure }
  | { t: 'heure'; heure: Heure; sens?: Sens }
  | { t: 'ancienne'; heure: Heure }
  | { t: 'decalage'; minutes: number | null; signe: 1 | -1; sens?: Sens }
  | { t: 'verbe'; sens?: Sens }
  | { t: 'absence'; motif?: 'vacances'; definitif?: boolean }
  | { t: 'retrait' }
  | { t: 'tous' }
  | { t: 'place' }
  | { t: 'aussi' }
  | { t: 'moment'; moment: 'matin' | 'apres-midi' }
  | { t: 'correction' }
  | { t: 'separateur' }
  | { t: 'impossible'; texte: string };

/** Minuscules sans accents, caractère par caractère : les positions restent celles du texte d'origine. */
export const aplatir = (texte: string) =>
  Array.from(texte, (c) => (c === '’' ? "'" : (sansAccent(c)[0] ?? c))).join('');

const H = "(\\d{1,2})h(\\d{2})?(?!\\d)(?: (?:du |de l'|le )?(matin|soir|apres-midi))?";
const JOUR = '(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)';
const NOMS_MOIS = MOIS.map(sansAccent);
const NUM = '(1er|premier|\\d{1,2})(?![\\dh])';
const FIN = '(?![a-z0-9])';

const heureDe = (h?: string, m?: string, quand?: string): Heure => ({
  minutes: Number(h) * 60 + Number(m ?? 0),
  ...(quand && { moment: quand === 'matin' ? 'matin' : 'soir' }),
});
const numeroJour = (nom: string) => (JOURS as readonly string[]).indexOf(nom) + 1;
const numeroMois = (nom: string) => NOMS_MOIS.indexOf(nom) + 1;
const nombre = (s: string) => (/^\d+$/.test(s) ? Number(s) : 1);

const colle = (source: string) => new RegExp(source, 'y');
const DATE_COMPLETE = colle(
  `(?:le |ce |la )?(?:${JOUR}(?: prochain)? (?:le )?)?${NUM}(?: (${NOMS_MOIS.join('|')})${FIN})?(?: (20\\d\\d))?`,
);
const DATE_JOUR = colle(
  `(?:le |ce )?${JOUR}${FIN}(?:( prochain| qui vient| d'apres)|( de la semaine prochaine| de la semaine d'apres)|( de cette semaine))?`,
);
const RELATIVES: [RegExp, number][] = [
  [colle("avant[- ]hier"), -2], [colle('hier'), -1], [colle("apres[- ]demain"), 2], [colle('demain'), 1],
  [colle(`aujourd'? ?hui|ce jour${FIN}`), 0],
];

/** `nu` : accepte un nombre seul (« du 8 au 19 »). Sinon il faut « le », un jour ou un mois. */
function lireDate(plat: string, i: number, nu = false): { ref: RefDate; fin: number } | null {
  for (const [motif, relatif] of RELATIVES) {
    motif.lastIndex = i;
    const m = motif.exec(plat);
    if (m) return { ref: { relatif }, fin: i + m[0].length };
  }
  const dans = colle(`dans (\\d+) (jours?|semaines?)${FIN}`);
  dans.lastIndex = i;
  const d = dans.exec(plat);
  if (d) return { ref: { relatif: Number(d[1]) * (d[2]?.startsWith('s') ? 7 : 1) }, fin: i + d[0].length };

  DATE_COMPLETE.lastIndex = i;
  const c = DATE_COMPLETE.exec(plat);
  if (c && (nu || c[1] || c[3] || c[0].startsWith('le '))) {
    const numero = nombre(c[2] as string);
    if (numero >= 1 && numero <= 31) {
      return {
        ref: {
          numero,
          ...(c[1] && { jour: numeroJour(c[1]) }),
          ...(c[3] && { mois: numeroMois(c[3]) }),
          ...(c[4] && { annee: Number(c[4]) }),
        },
        fin: i + c[0].length,
      };
    }
  }
  DATE_JOUR.lastIndex = i;
  const j = DATE_JOUR.exec(plat);
  if (j) {
    return {
      ref: {
        jour: numeroJour(j[1] as string),
        ...(j[2] && { prochain: true }),
        ...(j[0].startsWith('le ') && !j[2] && { article: true }),
        ...((j[3] || j[4]) && { semaine: j[3] ? 'prochaine' as const : 'cette' as const }),
      },
      fin: i + j[0].length,
    };
  }
  // « à partir de février »
  const mois = colle(`(${NOMS_MOIS.join('|')})${FIN}`);
  mois.lastIndex = i;
  const m = nu ? mois.exec(plat) : null;
  return m ? { ref: { numero: 1, mois: numeroMois(m[1] as string) }, fin: i + m[0].length } : null;
}

type Regle = [RegExp, (m: RegExpExecArray) => Jeton | Jeton[] | null];
const regle = (source: string, action: Regle[1]): Regle => [colle(`(?:${source})${FIN}`), action];

const VENIR = "vient|viennent|viendra|viendront|venait|venir|arrive|arrivent|arrivera|arriveront|arriver|depose|deposent|deposera|amene|amenent|amenera|commence|commencera|debarque|est la|sera la|seront la|sont la|est present|est presente|sera present|sera presente";
const PARTIR = "part|partent|partira|partiront|partir|repart|repartent|repartira|repartiront|finit|finira|termine|terminera|s'en va|s'en ira|quitte|quittera|sort|(?:vient|viennent|viendra|viendront|vienne|passe|passent|passera) (?:le |la |les )?(?:chercher|recuperer|reprendre|prendre)|recuperee?|recuperees?|recupere|chercher|reste jusqu'a|restera jusqu'a";
const PAS = "(?:ne |n')?(?:sera|seront|est|sont|viendra|viendront|vient|viennent|garde|garderai|prends|prendrai|ai|aurai|a|aura|y a|y aura|reste) (pas|plus|ni)(?! tot| tard| de| longtemps)(?: la| present| presente| presents)?|(?:ne |n')?(?:va|vont|pourra|pourront|peut|peuvent|doit) (pas|plus|ni) (?:venir|etre la)";
const DUREE = "(?:(\\d+) ?(?:minutes?|min)|(\\d+)h(\\d{2})?|(?:une? |1 )?(demi[- ]heure)|(?:une? |1 )?(quart d'heure))";
const minutesDe = (m: RegExpExecArray, i: number) =>
  m[i] ? Number(m[i]) : m[i + 1] ? Number(m[i + 1]) * 60 + Number(m[i + 2] ?? 0) : m[i + 3] ? 30 : m[i + 4] ? 15 : null;

const impossible = (texte: string): Regle[1] => () => ({ t: 'impossible', texte });

const PAS_DE_REPONSE = 'Je note les changements, mais je ne réponds pas aux questions.';
const REGLES: Regle[] = [
  // Ce que l'appli ne sait pas faire : mieux vaut le dire que l'ignorer.
  regle(`une? (?:${JOUR}|semaine|jour) sur (?:2|deux)|1 (?:${JOUR}|semaine|jour) sur 2|toutes les (?:2|3|4) semaines|(?:les )?semaines? (?:paires?|impaires?)`,
    impossible('Je ne sais pas encore gérer une semaine sur deux.')),
  regle("sauf|excepte|a part", impossible('Je ne sais pas gérer « sauf ». Dis-le en deux phrases.')),
  regle('qui (?:vient|est la|sera la|je garde|part|arrive)', (m) => (m.index === 0 ? { t: 'impossible', texte: PAS_DE_REPONSE } : null)),
  regle("combien|est-ce que|quand est-ce|quels? (?:jours?|heures?|enfants?)", impossible(PAS_DE_REPONSE)),

  // Remplacement
  regle("(?:a|en) la place d[eu]?|en place d[eu]?|a la place|remplace|remplacera|au lieu d[eu]?(?= ?[a-z])(?! (?:l'|la |le )?\\d)", () => ({ t: 'place' })),

  // Horaire habituel
  regle("(?:tous|toutes) les jours(?: de la semaine)?|chaque jour|tous les jours ouvres", () => ({ t: 'habitude', jours: [1, 2, 3, 4, 5] })),
  regle(`(?:tous les|chaque|les(?= ${JOUR}s)) ((?:(?:, | et |, et | )?(?:tous )?(?:les |chaque |le )?${JOUR}s?(?![a-z]))+)`, (m) => ({
    t: 'habitude',
    jours: [...(` ${m[2] ?? m[0]}`).matchAll(new RegExp(JOUR, 'g'))].map((j) => numeroJour(j[1] as string)),
  })),
  regle('toutes les semaines|chaque semaine|toute l\'annee|habituellement|d\'habitude', () => ({ t: 'habitude', jours: null })),
  regle("desormais|dorenavant|a l'avenir|a partir de maintenant|a partir d'aujourd'hui|des maintenant", () => ({ t: 'depuis' })),

  // Heures
  regle(`(?:pas|plus) (?:a|de) ${H},? mais (?:a |plutot a )?${H}`, (m) => [
    { t: 'heure', heure: heureDe(m[4], m[5], m[6]) }, { t: 'ancienne', heure: heureDe(m[1], m[2], m[3]) },
  ]),
  regle(`(?:au lieu|a la place) d[e'] ?(?:a )?${H}(?: (?:a|-) ${H})?`, (m) => ({ t: 'ancienne', heure: heureDe(m[1], m[2], m[3]) })),
  regle(`(?:de |d'|entre )?${H} ?(?:a|et|-|–|jusqu'a|au)? ?${H}`, (m) => ({
    t: 'plage', debut: heureDe(m[1], m[2], m[3]), fin: heureDe(m[4], m[5], m[6]),
  })),
  regle(`(?:de|entre) (\\d{1,2}) (?:a|et|heures a) ${H}`, (m) => ({ t: 'plage', debut: heureDe(m[1]), fin: heureDe(m[2], m[3], m[4]) })),
  regle(`(?:jusqu'a|jusque|avant) ${H}`, (m) => ({ t: 'heure', heure: heureDe(m[1], m[2], m[3]), sens: 'depart' })),
  regle(`(?:a partir de|des|pas avant|apres) ${H}`, (m) => ({ t: 'heure', heure: heureDe(m[1], m[2], m[3]), sens: 'arrivee' })),
  regle(`${DUREE} (plus tard|plus tot|de retard|en retard|en avance|d'avance|de plus|de moins)`, (m) => {
    const quoi = m[6] as string;
    const sens: Sens | undefined = /retard|avance/.test(quoi) ? 'arrivee' : /plus$|moins$/.test(quoi) ? 'depart' : undefined;
    return { t: 'decalage', minutes: minutesDe(m, 1), signe: /tard|retard|de plus/.test(quoi) ? 1 : -1, ...(sens && { sens }) };
  }),
  regle(`(?:en retard|en avance) d[e'] ?${DUREE}`, (m) => ({
    t: 'decalage', minutes: minutesDe(m, 1), signe: m[0].startsWith('en retard') ? 1 : -1, sens: 'arrivee',
  })),
  regle('plus tard|en retard', () => ({ t: 'decalage', minutes: null, signe: 1 })),
  regle('plus tot|en avance', () => ({ t: 'decalage', minutes: null, signe: -1 })),
  regle(`(?:a |vers |pour )?${H}`, (m) => ({ t: 'heure', heure: heureDe(m[1], m[2], m[3]) })),

  // Semaines entières
  regle('(?:toute )?(?:la )?semaine prochaine|la semaine qui vient', () => ({ t: 'semaine', quand: 'prochaine' })),
  regle('(?:toute )?(?:cette|la) semaine', () => ({ t: 'semaine', quand: 'cette' })),

  // Tout le monde
  regle("je (?:ne )?(?:travaille|travaillerai|bosse|bosserai) pas|je (?:serai|suis) (?:en repos|absente?|malade|fermee?)|je ne (?:garde|prends) personne|je garde personne|personne ne (?:vient|viendra)|(?:c'est |jour )?feriee?|personne|aucun enfant|pas d'enfants?",
    () => [{ t: 'tous' }, { t: 'absence' }]),
  regle("je (?:serai|suis|pars) en (?:conges?|vacances)|j'ai (?:un |des )?conges?|mes (?:vacances|conges)", () => [{ t: 'tous' }, { t: 'absence', motif: 'vacances' }]),
  regle('tous les enfants|tout le monde|les enfants', () => ({ t: 'tous' })),

  // Absence
  regle(PAS, (m) => ({ t: 'absence', ...((m[1] ?? m[2]) === 'plus' && { definitif: true }) })),
  regle('(?:pendant|durant) (?:les|ses|leurs) (?:petites |grandes )?vacances', impossible('Donne-moi les dates des vacances, par exemple : « du 8 au 19 février ».')),
  regle("(?:les |ses )?(?:vacances|conges)|(?:est |sera |sont |seront |part |partent )?en (?:vacances|conges?)", () => ({ t: 'absence', motif: 'vacances' })),
  regle("(?:est |sera |sont |seront )?(?:absent|absente|absents|absentes|malade|malades|pas la)|pas de garde|non plus|pas", () => ({ t: 'absence' })),
  regle('supprime|supprimer|efface|effacer|enleve|enlever|retire|retirer|annule|annuler', () => ({ t: 'retrait' })),

  // Arrivée, départ, présence
  regle('revient|reviennent|reviendra|reviendront', () => [{ t: 'aussi' }, { t: 'verbe', sens: 'arrivee' }]),
  regle(PARTIR, () => ({ t: 'verbe', sens: 'depart' })),
  regle(VENIR, () => ({ t: 'verbe', sens: 'arrivee' })),
  regle("comme d'habitude|normalement|je garde|je garderai|je prends|je prendrai|j'ai|j'aurai|garde|reste|restera|restent|ajoute|ajouter|rajoute|a une garde|c'est", () => ({ t: 'verbe' })),
  regle("aussi|en plus|egalement|de nouveau|encore", () => ({ t: 'aussi' })),
  regle("(?:le |du |dans la |en |ce )?(?:matin|matinee)", () => ({ t: 'moment', moment: 'matin' })),
  regle("(?:l'|de l'|en |cet |en fin d'|dans l')?apres-midi|(?:le |ce )?soir", () => ({ t: 'moment', moment: 'apres-midi' })),

  regle("non|pardon|je veux dire|plutot|enfin|je me trompe|ou plutot", () => ({ t: 'correction' })),
  regle('et|ni|puis|mais|ensuite|et puis|alors que|pendant que|tandis que', () => ({ t: 'separateur' })),
];

// Mots sans effet sur le sens. Tout autre mot non reconnu est signalé dans le récapitulatif.
const SANS_EFFET = new Set((
  "euh heu hum hein ah oh eh ben bah bon alors donc voila ok oui stp merci svp quoi fait coup s'il plait te si ca cela finalement juste "
  + 'seulement exceptionnellement que qui je j tu il elle ils elles on nous vous le la les l un une des du de d a au aux en y ce cet '
  + 'cette ces c est sera sont seront ai as avoir aura doit va vont vais peut faut pour par avec chez moi toi lui s se qu ne n son sa ses '
  + 'mon ma mes leur petit petite date heure heures jour jours journee horaire horaires change changer changement modifie modifier mets '
  + 'mettre met note noter prevu prevue prevois prends vers environ bien fois toute tout tous etre la lendemain meme aujourd hui seul '
  + 'deja la-bas salut bonjour dis dit dire faire fais gardes gardee garder jusqu maman papa parents ses grand').split(' '));

const PROCHE = 0.4; // au-delà, les deux prénoms ne se ressemblent plus
const AVANCE = 0.12; // avance du premier sur le deuxième pour ne pas poser la question

/** Les enfants dont le prénom sonne comme ce mot, ou presque. Un seul : c'est lui. Plusieurs : il faut demander. */
export function prenomsProches(mot: string, enfants: Enfant[]): Enfant[] {
  const cle = son(mot);
  if (mot.length < 2) return [];
  const tries = enfants
    .map((e) => ({ e, ecart: memePrenom(mot, e.prenom) ? 0 : Math.max(0.01, ecartSonore(cle, son(e.prenom))) }))
    .filter(({ ecart }) => ecart <= PROCHE)
    .sort((a, b) => a.ecart - b.ecart);
  const premier = tries[0]?.ecart ?? 0;
  return tries.filter(({ ecart }) => ecart === premier || (premier > 0.01 && ecart - premier < AVANCE)).map(({ e }) => e);
}
export const prenomProche = (mot: string, enfants: Enfant[]): Enfant | undefined => prenomsProches(mot, enfants)[0];

const DU_AU = colle("(?:du|de|d'|entre) ?(?:le )?");
const AU = colle(" ?(?:au|a|jusqu'au|jusqu'a|et) (?:le )?");
const DEPUIS = colle("(?:a partir d[eu']|a compter d[eu']|des|depuis) ?(?:le )?");
const JUSQUE = colle("jusqu'(?:au|a) (?:le )?");
const MOT = /[\p{L}]+(?:-[\p{L}]+)*/uy;

export function decouper(texte: string, enfants: Enfant[]): Jeton[] {
  const plat = aplatir(texte);
  const parPrenom = new Map(enfants.map((e) => [sansAccent(e.prenom), e]));
  const jetons: Jeton[] = [];
  let i = 0;

  const essayer = (motif: RegExp, depart: number) => {
    motif.lastIndex = depart;
    return motif.exec(plat)?.[0].length ?? 0;
  };

  boucle: while (i < plat.length) {
    const c = plat[i] as string;
    if (/[,.;!?]/.test(c)) { jetons.push({ t: 'separateur' }); i++; continue; }
    if (!/[a-z0-9œæ]/.test(c)) { i++; continue; }

    MOT.lastIndex = i;
    const mot = MOT.exec(texte)?.[0] ?? '';
    const connu = parPrenom.get(sansAccent(mot)) ?? parPrenom.get(sansAccent(mot.split('-')[0] ?? ''));
    if (connu) { jetons.push({ t: 'enfant', id: connu.id }); i += parPrenom.has(sansAccent(mot)) ? mot.length : connu.prenom.length; continue; }

    // Périodes et points de départ, avant les dates simples.
    const du = essayer(DU_AU, i);
    if (du) {
      const de = lireDate(plat, i + du, true);
      const lien = de ? essayer(AU, de.fin) : 0;
      const a = de && lien ? lireDate(plat, de.fin + lien, true) : null;
      if (de && a) { jetons.push({ t: 'periode', de: de.ref, a: a.ref }); i = a.fin; continue; }
    }
    const depuis = essayer(DEPUIS, i);
    if (depuis) {
      const d = lireDate(plat, i + depuis, true);
      if (d) { jetons.push({ t: 'depuis', ref: d.ref }); i = d.fin; continue; }
    }
    const jusque = essayer(JUSQUE, i);
    if (jusque) {
      const d = lireDate(plat, i + jusque, true);
      if (d) { jetons.push({ t: 'jusque', ref: d.ref }); i = d.fin; continue; }
    }

    for (const [motif, action] of REGLES) {
      motif.lastIndex = i;
      const m = motif.exec(plat);
      if (!m || !m[0]) continue;
      const j = action(m);
      if (!j) continue;
      jetons.push(...(Array.isArray(j) ? j : [j]));
      i += m[0].length;
      continue boucle;
    }
    const date = lireDate(plat, i);
    if (date) { jetons.push({ t: 'date', ref: date.ref }); i = date.fin; continue; }

    // « le 12, 13 et 14 janvier » : un nombre seul juste après une date en est une autre.
    const dernierUtile = jetons.findLast((j) => j.t !== 'separateur');
    const nombreSeul = /^\d{1,2}(?![\dh])/.exec(plat.slice(i));
    if (nombreSeul && dernierUtile?.t === 'date' && dernierUtile.ref.numero) {
      const suite = lireDate(plat, i, true);
      if (suite) { jetons.push({ t: 'date', ref: suite.ref }); i = suite.fin; continue; }
    }
    if (!mot) {
      const chiffres = /^[a-z0-9]+/.exec(plat.slice(i))?.[0] ?? c;
      jetons.push({ t: 'mot', mot: chiffres });
      i += chiffres.length;
      continue;
    }
    if (!SANS_EFFET.has(sansAccent(mot))) {
      const proche = prenomProche(mot, enfants);
      jetons.push({ t: 'mot', mot, ...(proche && { proche }) });
    }
    i += mot.length;
  }

  // « le 12 et le 14 janvier » : le mois vaut aussi pour les dates qui précèdent.
  for (let k = jetons.length - 1; k >= 0; k--) {
    const j = jetons[k] as Jeton;
    const apres = jetons.slice(k + 1).find((x) => x.t !== 'separateur');
    if (j.t === 'date' && j.ref.numero && !j.ref.mois && apres?.t === 'date' && apres.ref.numero && apres.ref.mois) j.ref.mois = apres.ref.mois;
    if (j.t === 'periode' && j.de.numero && !j.de.mois && j.a.mois && j.de.numero <= (j.a.numero ?? 0)) j.de.mois = j.a.mois;
  }
  return jetons;
}
