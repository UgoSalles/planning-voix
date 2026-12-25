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
export type HeureChiffree = { minutes: number; moment?: 'matin' | 'soir' };
/** Une heure, ou une petite phrase libre à sa place (« après l’école »). */
export type Heure = HeureChiffree | { phrase: string };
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
  | { t: 'plage'; debut: HeureChiffree; fin: HeureChiffree }
  | { t: 'heure'; heure: Heure; sens?: Sens }
  | { t: 'ancienne'; heure: HeureChiffree }
  | { t: 'decalage'; minutes: number | null; signe: 1 | -1; sens?: Sens }
  | { t: 'verbe'; sens?: Sens }
  | { t: 'absence'; motif?: 'vacances'; definitif?: boolean }
  | { t: 'retrait' }
  | { t: 'tous' }
  /** La nounou, c'est-à-dire l'utilisatrice. */
  | { t: 'nounou' }
  | { t: 'place' }
  | { t: 'aussi' }
  | { t: 'moment'; moment: 'matin' | 'apres-midi' }
  | { t: 'correction' }
  | { t: 'sauf' }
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

const heureDe = (h?: string, m?: string, quand?: string): HeureChiffree => ({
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

const VENIR = "vient|viennent|viendra|viendront|viendrait|viendraient|venait|venir|arrive|arrivent|arrivera|arriveront|arriver|depose|deposent|deposera|amene|amenent|amenera|commence|commencera|debarque|est la|sera la|seront la|sont la|est present|est presente|sera present|sera presente";
const PARTIR = "part|parte|finisse|finissent|s'en aille|soit partie?|soient partis|soient parties|partent|partira|partiront|partir|repart|repartent|repartira|repartiront|finit|finira|termine|terminera|s'en va|s'en ira|quitte|quittera|sort|(?:vient|viennent|viendra|viendront|vienne|passe|passent|passera) (?:le |la |les )?(?:chercher|recuperer|reprendre|prendre)|recuperee?|recuperees?|recupere|chercher|reste jusqu'a|restera jusqu'a";
/** « la maman de Léo », juste avant le verbe. */
const PARENT = /(?:parents|maman|mere|papa|pere|mamie|papi|grand-mere|grand-pere)(?: d(?:e |')[a-z-]+)? (?:(?:qu')?(?:elle|il|ils|de|prefere|preferent|voudrait|voudraient|veut|veulent|va|vont|doit|peut) )*$/;
const PAS = "(?:ne |n')?(?:sera|seront|est|sont|viendra|viendront|viendrait|vient|viennent|garde|garderai|prends|prendrai|ai|aurai|aurais|a|aura|y a|y aura|reste) (pas|plus|ni)(?! tot| tard| de| longtemps| qu[e'])(?: la| present| presente| presents)?|(?:ne |n')?(?:va|vont|pourra|pourront|peut|peuvent|doit) (pas|plus|ni) (?:venir|etre la)";
const DUREE = "(?:(\\d+) ?(?:minutes?|min)|(\\d+)h(\\d{2})?|(?:une? |1 )?(demi[- ]heure)|(?:une? |1 )?(quart d'heure))";
const minutesDe = (m: RegExpExecArray, i: number) =>
  m[i] ? Number(m[i]) : m[i + 1] ? Number(m[i + 1]) * 60 + Number(m[i + 2] ?? 0) : m[i + 3] ? 30 : m[i + 4] ? 15 : null;

const impossible = (texte: string): Regle[1] => () => ({ t: 'impossible', texte });

const PAS_DE_REPONSE = 'Je note les changements, mais je ne réponds pas aux questions.';
const JE = "(?:je |j'|on |nous )";
const CONGES = "(?:(?:petites|grandes) )?(?:vacances?|conges?)(?: scolaires| annuels| payes)?(?: d(?:e la |e |'|u )(?:noel|paques|toussaint|ete|hiver|printemps|automne|fin d'annee))?";
const OTER = '(?:supprimer?|effacer?|enlever?|retirer?|annuler?|virer?|degager?|barrer?|rayer?|oter?|desinscri(?:s|re)|desinscrit)s?(?:[- ]moi)?';
/** « supprime tout pour Léo » : un enfant est nommé. */
const NOMMES = /(?:tout|journee)(?: [a-z]+)* (?:pour|chez) (?!demain|aujourd|le |la |lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)[a-z]/;
const REGLES: Regle[] = [
  // Ce que l'appli ne sait pas faire : mieux vaut le dire que l'ignorer.
  regle(`une? (?:${JOUR}|semaine|jour) sur (?:2|deux)|1 (?:${JOUR}|semaine|jour) sur 2|toutes les (?:2|3|4) semaines|(?:les )?semaines? (?:paires?|impaires?)`,
    impossible('Je ne sais pas encore gérer une semaine sur deux.')),
  regle('sauf que|sauf qu', () => ({ t: 'separateur' })),
  regle('sauf|excepte|a part|a l\'exception d[eu]|mais pas(?= (?:le |les |la )?(?:' + JOUR + '))', () => ({ t: 'sauf' })),
  // « Est-ce que tu peux mettre Léo… » : un ordre poli, pas une question.
  regle("(?:est-ce que )?(?:tu (?:peux|pourrais)|vous pouvez|on peut|peux-tu|pourrais-tu)", () => []),
  regle('qui (?:vient|est la|sera la|je garde|part|arrive)', (m) => (m.index === 0 ? { t: 'impossible', texte: PAS_DE_REPONSE } : null)),
  regle("combien|est-ce que|quand est-ce|quels? (?:jours?|heures?|enfants?)", impossible(PAS_DE_REPONSE)),

  // Remplacement
  regle("(?:a|en) la place d[eu]?|en place d[eu]?|a la place|remplace|remplacera|au lieu d[eu]?(?= ?[a-z])(?! (?:l'|la |le )?\\d)", () => ({ t: 'place' })),

  // Horaire habituel
  regle('(?:tous les|chaque) (matin|soir|apres-midi)s?', (m) => [{ t: 'habitude', jours: [1, 2, 3, 4, 5] }, { t: 'moment', moment: m[1] === 'matin' ? 'matin' : 'apres-midi' }]),
  regle("(?:tous|toutes) les jours(?: de la semaine)?|chaque jour|tous les jours ouvres", () => ({ t: 'habitude', jours: [1, 2, 3, 4, 5] })),
  regle(`(?:tous les|chaque|les(?= ${JOUR}s)) ((?:(?:, | et |, et | )?(?:tous )?(?:les |chaque |le )?${JOUR}s?(?![a-z]))+)`, (m) => ({
    t: 'habitude',
    jours: [...(` ${m[2] ?? m[0]}`).matchAll(new RegExp(JOUR, 'g'))].map((j) => numeroJour(j[1] as string)),
  })),
  regle('(?:pareil|la meme chose|meme chose) que d\'habitude', () => ({ t: 'verbe' })),
  regle('que d\'habitude', () => []),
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
  regle(`a ${H} (?:a|jusqu'a) ${H}`, (m) => ({ t: 'plage', debut: heureDe(m[1], m[2], m[3]), fin: heureDe(m[4], m[5], m[6]) })),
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
  regle('au plus (?:tard|tot)', () => []),
  regle('plus tard|en retard', () => ({ t: 'decalage', minutes: null, signe: 1 })),
  regle('plus tot|en avance', () => ({ t: 'decalage', minutes: null, signe: -1 })),
  regle(`(?:a |vers |pour )?${H}`, (m) => ({ t: 'heure', heure: heureDe(m[1], m[2], m[3]) })),

  // Semaines entières
  regle('(?:toute )?(?:la )?semaine prochaine|la semaine qui vient', () => ({ t: 'semaine', quand: 'prochaine' })),
  regle('(?:toute )?(?:cette|la) semaine', () => ({ t: 'semaine', quand: 'cette' })),

  // Tout le monde
  regle("je (?:ne )?(?:travaille|travaillerai|bosse|bosserai) pas|je (?:serai|suis) (?:en repos|absente?|malade|fermee?)|je ne (?:garde|prends) personne|je garde personne|personne ne (?:vient|viendra)|(?:c'est |jour )?feriee?|personne|aucun enfant|pas d'enfants?",
    () => [{ t: 'tous' }, { t: 'absence' }]),
  // Vacances : celles de la nounou, sauf si un enfant est nommé (comprendre.ts).
  regle(`${JE}(?:ne |n')?(?:suis|serai|sera|est|sommes|serons|etais|pars|partirai|vais|irai|part|ai|aurai) (?:pas|plus) (?:en |de )?${CONGES}`,
    () => [{ t: 'nounou' }, { t: 'retrait' }, { t: 'absence', motif: 'vacances' }]),
  regle(`${JE}(?:suis|serai|sera|est|sommes|serons|pars|partirai|part|vais (?:etre |partir )?|irai|prends|prendrai|prend|pose|poserai|mets|ai|aurai) (?:en |un |des |mes |de )?${CONGES}|(?:mes|nos) ${CONGES}`,
    () => [{ t: 'nounou' }, { t: 'absence', motif: 'vacances' }]),
  regle(`(?:(?:ne |n')?(?:est|sera|sont|seront) (?:pas|plus) en|pas de|plus de) ${CONGES}`, () => [{ t: 'retrait' }, { t: 'absence', motif: 'vacances' }]),
  regle('(?:(?:je|on) )?(?:(?:vais|va) )?(?:prends|prendre|prendrai|pose|poser|poserai) (?:ma|mes|une|\\d+) (?:semaines?|journee)(?: de (?:vacances|conges?|repos))?', () => [{ t: 'nounou' }, { t: 'absence', motif: 'vacances' }]),
  regle('(?:je|on) (?:ferme|fermerai|fermera)', () => [{ t: 'nounou' }, { t: 'absence', motif: 'vacances' }]),
  regle('(?:la |ma |ta )?nounous?|nounours', () => ({ t: 'nounou' })),
  regle('(?:tous )?les (?:enfants|petits|petites|loulous|bouts de chou)|tout le monde', () => ({ t: 'tous' })),

  // Absence
  regle("(?:(?:il )?n?'?y a |il a |c'est )?(?:pas|plus) (?:d'|l')?ecole|pas classe", () => []),
  regle(`c'est (?:fini|termine)(?= (?:le |les |tous les )(?:${JOUR}))`, () => ({ t: 'absence', definitif: true })),
  // « sa mère le garde » : il ne vient pas.
  regle("(?:(?:va|vont|prefere|preferent|veut|veulent) )?(?:le |la |les )gard(?:e|ent|era|eront|er)(?! (?:jusqu|le matin))", (m) => (PARENT.test(m.input.slice(0, m.index)) ? { t: 'absence' } : null)),
  regle(PAS, (m) => ({ t: 'absence', ...((m[1] ?? m[2]) === 'plus' && { definitif: true }) })),
  regle('(?:pendant|durant) (?:les|ses|leurs) (?:petites |grandes )?vacances', impossible('Donne-moi les dates des vacances, par exemple : « du 8 au 19 février ».')),
  // « une semaine de vacances » : la durée est lue dans comprendre.ts.
  regle('(?:pendant |durant |pour )?(?:une|\\d+) (?:semaines?|jours?)(?: d[e\'])?', (m) => (/vacances|conges?/.test(m.input) ? [] : null)),
  regle(`(?:les |ses |des )?${CONGES}|(?:est |sera |sont |seront |part |partent )?en ${CONGES}`, () => ({ t: 'absence', motif: 'vacances' })),
  regle("(?:est |sera |sont |seront )?(?:absent|absente|absents|absentes|malade|malades|pas la)|pas de garde|non plus|pas|(?:reste|restera|restent|sera|est) (?:chez (?:elle|lui|eux|(?:sa|son|ses|leurs) [a-z]+)|a la maison)", () => ({ t: 'absence' })),
  // « supprime tout demain », « vide la journée de vendredi » : tous les enfants.
  regle(`(?:me |m')?(?:${OTER} (?:tout(?! le monde|e)|(?:toute )?(?:la|ma) journee(?: d[eu'])?)|vider? (?:tout(?! le monde|e)|(?:toute )?(?:la |ma )?journee(?: d[eu'])?|(?:le|mon) planning(?: d[eu'])?))`,
    (m) => (NOMMES.test(m.input) ? { t: 'retrait' } : [{ t: 'tous' }, { t: 'retrait' }])),
  regle(`(?:me |m'|l'|le |la |les )?${OTER}`, () => ({ t: 'retrait' })),

  // Arrivée, départ, présence
  regle('revient|reviennent|reviendra|reviendront', (m) => [...(/part|cherch|recuper|midi|\dh/.test(m.input.slice(0, m.index)) ? [{ t: 'aussi' } as const] : []), { t: 'verbe', sens: 'arrivee' }]),
  // « je récupère Tom à l'école à 16h30 » : il arrive. « ses parents viennent à 18h » : il part.
  regle('(?:je|on) (?:le |la |les |l\')?(?:(?:vais|va|passe|irai|dois|doit) (?:le |la |les |l\')?(?:chercher|recuperer|prendre)|recupere|recupererai)', () => ({ t: 'verbe', sens: 'arrivee' })),
  regle('(?:ses parents|(?:sa|son|la|le|une?) (?:maman|mere|papa|pere|mamie|papi|nounou|grand-mere|grand-pere)|maman|papa|mamie|papi) (?:vient|viennent|viendra|viendront|arrive|arrivent|arrivera|passe|passera|sera la|est la)(?= (?:a |vers )?(?:1[2-9]|2\\d)h)', () => ({ t: 'verbe', sens: 'depart' })),
  regle('(?:je|on) (?:le |la |les )?(?:rends|rend|rendrai|rendra)', () => ({ t: 'verbe', sens: 'depart' })),
  regle(PARTIR, () => ({ t: 'verbe', sens: 'depart' })),
  regle("(?:l'|son |leur |d')?arrivee|a l'arrivee", () => ({ t: 'verbe', sens: 'arrivee' })),
  regle('(?:le |son |leur |au )?depart', () => ({ t: 'verbe', sens: 'depart' })),
  // « les parents de Léo viennent à 18h » : pour le reprendre.
  regle(VENIR, (m) => ({
    t: 'verbe',
    sens: PARENT.test(m.input.slice(0, m.index)) && /^ (?:plus (?:tot|tard),? )?(?:a |vers )?(?:1[2-9]|2\d)h/.test(m.input.slice(m.index + m[0].length)) ? 'depart' : 'arrivee',
  })),
  regle("comme d'habitude|normalement|je garde|je garderai|je prends|je prendrai|j'ai|j'aurai|garde|reste|restera|restent|ajoute|ajouter|a une garde|c'est", () => ({ t: 'verbe' })),
  regle('rajoute|rajouter|rajoutes', () => [{ t: 'verbe' }, { t: 'aussi' }]),
  regle("aussi|en plus|egalement|de nouveau|encore", () => ({ t: 'aussi' })),
  regle("(?:le |du |dans la |en |ce )?(?:matin|matinee)", () => ({ t: 'moment', moment: 'matin' })),
  regle("(?:l'|de l'|en |cet |en fin d'|dans l')?apres-midi|(?:le |ce )?soir", () => ({ t: 'moment', moment: 'apres-midi' })),

  regle("non|pardon|je veux dire|plutot|enfin|je me trompe|ou plutot", () => ({ t: 'correction' })),
  regle('et|ni|puis|mais|ensuite|et puis|(?:et )?apres(?= (?:de |a )?\\d)|d\'abord|alors que|pendant que|tandis que', () => ({ t: 'separateur' })),
];

// Mots sans effet sur le sens. Tout autre mot non reconnu est signalé dans le récapitulatif.
const SANS_EFFET = new Set((
  "euh heu hum hein ah oh eh ben bah bon alors donc voila ok oui stp merci svp quoi fait coup s'il plait te si ca cela finalement juste "
  + 'seulement exceptionnellement que qui je j tu il elle ils elles on nous vous le la les l un une des du de d a au aux en y ce cet '
  + 'cette ces c est sera sont seront ai as avoir aura doit va vont vais peut faut pour par avec chez moi toi lui s se qu ne n son sa ses '
  + 'mon ma mes leur petit petite date heure heures jour jours journee horaire horaires change changer changement modifie modifier mets '
  + 'emmene emmener mettre met soit soient aurais aurait viendrait note noter prevu prevue prevois prends vers environ bien fois toute tout tous etre la lendemain meme aujourd hui seul '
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

/** Une réponse à « à quelle heure ? » : une heure, ou une petite phrase. */
export const lireMoment = (reponse: string): Heure | undefined =>
  [reponse, `part ${reponse}`].flatMap((t) => decouper(t, [])).find((j) => j.t === 'heure')?.heure;

const DU_AU = colle("(?:du|de|d'|entre) ?(?:le )?");
const AU = colle(" ?(?:au|a|jusqu'au|jusqu'a|et) (?:le )?");
const DEPUIS = colle("(?:a partir d[eu']|a compter d[eu']|des|depuis) ?(?:le )?");
const JUSQUE = colle("jusqu'(?:au|a) (?:le )?");
const MOT = /[\p{L}]+(?:-[\p{L}]+)*/uy;

// ————— Petite phrase libre à la place d'une heure : « part après l'école », « part quand mamie arrive » —————

/** Ces mots annoncent un moment, où qu'ils soient dans la phrase. */
const ANNONCE = "(?:juste |un peu |tout de suite )?(?:avant|apres|pendant|durant|quand|lorsqu[e']|aussitot|une fois qu[e']|des(?: que| qu')?|au moment|a la (?:fin|sortie)|a l'heure d(?:e|u|es)|en (?:debut|fin|milieu|cours) d[e'])";
const JUSQU_A = "jusqu'(?:a|au|aux)";
const PHRASE_SURE = colle(`(?:a )?(?:${ANNONCE}|${JUSQU_A})(?:(?<=')|${FIN})`);
/** Ceux-ci seulement juste après « arrive » ou « part » : ailleurs, ils ne disent rien de l'heure. */
const PHRASE_SUIVANT_VERBE = colle(`(?:avec|sans|chez|vers|dans|a|au|aux|en|par|sur|pour)${FIN}`);
const VERBE_NET = /(?:^|[^a-z])(?:arriv\w+|(?:re)?part\w*|s'en va|s'en ira|quitte\w*|sort|chercher|recuperer|(?:chercher|recuperer) [^ ,]+)[ ,]+$/;
const ARRIVE_AVANT = /(?:^|[^a-z])arriv\w+ $/;
const PART_APRES = /(?:^|[^a-z])(?:re)?part\w* $/;
const PAS_UN_MOMENT = /^(?:a|au|chez|pour) (?:(?:la |ma |l')?(?:maison|cause|heure|place)|moi|nous|toi|vous)\b/;
const MOTS_PHRASE_MAX = 8;
/** Mots qui ne terminent pas une phrase, et politesses. */
const FIN_VIDE = /(?:^|[ ,'])(?:le|la|les|l|un|une|des|du|de|d|a|au|aux|en|et|que|qu|qui|il|elle|on|ce|c|est|son|sa|ses|pour|euh|stp|merci|s'il te plait|voila|donc|alors|quand|avant|apres|pendant)$/;
const LIAISON = colle("et (?=(?:l'|la |le |les |son |sa |ses |du |de |d'))");

/** `jeton` reconnaît ce qui suit : une date, une heure ou un autre enfant terminent la phrase. */
function lirePhrase(texte: string, plat: string, i: number, precedent: Jeton | undefined, jeton: (i: number) => { types: Jeton['t'][]; fin: number } | null):
  { phrase: string; sens?: Sens; fin: number } | null {
  const lire = (motif: RegExp, k: number) => { motif.lastIndex = k; return motif.exec(plat)?.[0] ?? ''; };
  const sure = lire(PHRASE_SURE, i);
  // « des » sans accent est un article, pas « dès ».
  if (/^(?:a )?des\b/.test(sure) && !/^(?:à )?dès/i.test(texte.slice(i))) return null;
  const apresDe = precedent?.t === 'heure' && /(?:de|d'|entre) ?\d{1,2}h\d* $/.test(plat.slice(0, i));
  const suivant = !sure && (VERBE_NET.test(plat.slice(0, i)) || (apresDe && /^au?\b/.test(plat.slice(i)))) && !PAS_UN_MOMENT.test(plat.slice(i));
  const annonce = sure || (suivant ? lire(PHRASE_SUIVANT_VERBE, i) : '');
  if (!annonce) return null;

  let fin = i + annonce.length;
  let contenu = 0;
  let mots = annonce.split(' ').length;
  const avecVerbe = /quand|lorsqu|que$|qu'$/.test(annonce);
  while (fin < plat.length && mots < MOTS_PHRASE_MAX) {
    const espace = /^[ '’-]+/.exec(plat.slice(fin))?.[0].length ?? 0;
    const k = fin + espace;
    if (!/[a-z]/.test(plat[k] ?? '') || (contenu && lire(PHRASE_SURE, k))) break;
    const reconnu = jeton(k);
    const types = reconnu?.types ?? [];
    if (reconnu && types.length) {
      const lie = types.every((t) => t === 'separateur') && contenu > 0 && lire(LIAISON, k) !== '' && !jeton(k + 3);
      const permis = lie
        || (types.every((t) => t === 'verbe') && (avecVerbe || !contenu))
        || types.every((t) => t === 'moment')
        || (types[0] === 'enfant' && !contenu && /(?:apres|avant|quand|que|qu')$/.test(plat.slice(i, fin)));
      if (!permis) break;
      fin = reconnu.fin;
      if (!lie) contenu++;
    } else {
      const m = /^[a-zœæ]+/.exec(plat.slice(k))?.[0] ?? '';
      if (/^heures?$/.test(m)) return null;
      fin = k + m.length;
      if (!FIN_VIDE.test(m)) contenu++;
    }
    mots++;
  }
  while (fin > i) {
    const vide = FIN_VIDE.exec(plat.slice(i, fin).trimEnd());
    if (!vide) break;
    fin = i + vide.index;
  }
  if (!contenu || fin <= i + annonce.length) return null;
  // « part avec mamie à 17h » : l'heure est dite, elle suffit.
  if (suivant && /^[^.;]*?\d{1,2}h/.test(plat.slice(fin).split(/[,.;]| et /)[0] ?? '')) return null;

  // « de 8h à la sortie de l'école », « de 8h à après l'école », « jusqu'à la sieste » : c'est le départ.
  const depart = /^(?:a )?jusqu'/.test(annonce) || (sure !== '' && /^a (?!la |l')/.test(sure))
    || (precedent?.t === 'heure' && (/(?:^| )a $/.test(plat.slice(0, i)) || (apresDe && /^au? /.test(plat.slice(i)))));
  const phrase = texte.slice(i, fin).trim().replace(/'/g, '’')
    .replace(/^à (?=avant|après|juste|pendant|quand|un peu)/iu, '')
    .replace(/^jusqu’(?!à ce )/iu, '')
    .replace(/^\p{Lu}/u, (l) => l.toLowerCase());
  return { phrase, fin, ...(depart && { sens: 'depart' as const }) };
}

export function decouper(texte: string, enfants: Enfant[]): Jeton[] {
  const plat = aplatir(texte);
  const parPrenom = new Map(enfants.map((e) => [sansAccent(e.prenom), e]));
  const jetons: Jeton[] = [];
  let i = 0;

  const essayer = (motif: RegExp, depart: number) => {
    motif.lastIndex = depart;
    return motif.exec(plat)?.[0].length ?? 0;
  };

  const enfantEn = (k: number) => {
    MOT.lastIndex = k;
    const mot = MOT.exec(texte)?.[0] ?? '';
    return parPrenom.get(sansAccent(mot)) ? k + mot.length : 0;
  };
  /** Ce qui commence ici, sans l'ajouter : sert à savoir où finit une petite phrase. */
  const regarder = (k: number): { types: Jeton['t'][]; fin: number } | null => {
    const prenom = enfantEn(k);
    if (prenom) return { types: ['enfant'], fin: prenom };
    for (const [motif, action] of REGLES) {
      motif.lastIndex = k;
      const m = motif.exec(plat);
      const j = m?.[0] ? action(m) : null;
      if (m && j) return { types: (Array.isArray(j) ? j : [j]).map((x) => x.t), fin: k + m[0].length };
    }
    const date = lireDate(plat, k);
    const du = essayer(DU_AU, k);
    if (date || (du && lireDate(plat, k + du, true))) return { types: ['date'], fin: date?.fin ?? k + du };
    return null;
  };
  const ajouterPhrase = () => {
    const p = lirePhrase(texte, plat, i, jetons.at(-1), regarder);
    if (!p) return false;
    jetons.push({ t: 'heure', heure: { phrase: p.phrase }, ...(p.sens && { sens: p.sens }) });
    i = p.fin;
    return true;
  };

  const longue = (texte.match(/\p{L}{2,}/gu) ?? []).length > 12;
  const memeNom = (mot: string) => enfants.some((e) => memePrenom(mot, e.prenom));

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

    // « part en fin d'après-midi », « dans la matinée » : avant la règle qui y lit « l'après-midi ».
    if (/^(?:en (?:debut|fin|milieu) d|dans l)/.test(plat.slice(i)) && VERBE_NET.test(plat.slice(0, i)) && ajouterPhrase()) continue;
    // « arrive avant 9h », « part après 17h » : pas d'heure exacte, la phrase reste telle quelle.
    const vague = ARRIVE_AVANT.test(plat.slice(0, i)) ? /^avant \d{1,2}h\d*/ : PART_APRES.test(plat.slice(0, i)) ? /^apres \d{1,2}h\d*/ : null;
    const borne = vague?.exec(plat.slice(i))?.[0].length;
    if (borne) { jetons.push({ t: 'heure', heure: { phrase: texte.slice(i, i + borne) } }); i += borne; continue; }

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

    if (ajouterPhrase()) continue;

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
    // « en Belgique », « à Nantes » : un lieu, dans une longue parole.
    const lieu = longue && /^\p{Lu}/u.test(mot) && /(?:^|[^a-z])(?:a|en|au|aux) $/.test(plat.slice(0, i));
    if (!lieu && !SANS_EFFET.has(sansAccent(mot))) {
      // « elle m'a demandé », « de venir » : un verbe, même s'il sonne un peu comme un prénom.
      const verbe = /(?:^|[^a-z])(?:a|ai|ont|as|avait|est|etait|de|d'|pour|va|vais|faut|se|me) (?:[a-z]+ )?$/.test(plat.slice(0, i)) && /^[a-z]+(?:é|ée|és|ées|er|ir|re|u)$/.test(mot.toLowerCase().replace(/[èêâîôûç]/g, 'e'));
      const proche = verbe && !memeNom(mot) ? undefined : prenomProche(mot, enfants);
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
