// Trie une parole libre : garde ce qui parle de la garde des enfants, laisse le reste (météo, dentiste,
// travail des parents…). Le texte est déjà mis au propre (heures en chiffres). Trois temps :
// 1. enlever les façons d'annoncer (« elle m'a dit que ») et les reprises (« Léo, non pas Léo, Emma ») ;
// 2. découper en idées, même sans ponctuation : le moteur vocal en met peu ;
// 3. écarter les idées hors sujet, en gardant l'enfant et le jour qu'elles seules nommaient.

import { JOURS, MOIS } from '../planning/dates';
import { aplatir } from './jetons';
import { sansAccent } from './son';

const FIN = '(?![a-z0-9])';
const DEBUT = '(?<![a-z0-9])';
const memoire = new Map<string, RegExp>();
/** Un motif construit avec les prénoms ne change pas d'une parole à l'autre : il n'est préparé qu'une fois. */
function motifDe(source: string, drapeaux = ''): RegExp {
  const cle = `${drapeaux}/${source}`;
  const deja = memoire.get(cle);
  if (deja) return deja;
  if (memoire.size > 400) memoire.clear();
  const motif = new RegExp(source, drapeaux);
  memoire.set(cle, motif);
  return motif;
}
const mot = (source: string, drapeaux = '') => motifDe(`${DEBUT}(?:${source})(?:(?<=')|${FIN})`, drapeaux);

const JOUR = JOURS.join('|');
const NOM_MOIS = MOIS.map(sansAccent).join('|');
const H = '\\d{1,2}h(?:\\d\\d)?(?!\\d)';
const HEURE = new RegExp(DEBUT + H);
const DATE = `(?:(?:tous les |chaque |le |ce )?(?:${JOUR})s?(?: prochain)?(?: (?:\\d{1,2}|1er)(?![\\dh]))?(?: (?:${NOM_MOIS}))?|le (?:\\d{1,2}|1er)(?![\\dh])(?: (?:${NOM_MOIS}))?`
  + `|(?:apres-)?demain|aujourd'hui|(?:toute )?(?:la |cette )semaine(?: prochaine)?|(?:tout )?(?:le |ce )?mois (?:prochain|de (?:${NOM_MOIS}))|(?:pour|en) (?:${NOM_MOIS})|du (?:\\d+|1er|premier)(?: (?:${NOM_MOIS}))? au \\d+(?: (?:${NOM_MOIS}))?)`;
const DATES = mot(DATE, 'g');

const PROCHE = '(?:maman|mere|papa|pere|parents|mamie|papi|mamy|papy|grand-mere|grand-pere|grands-parents|tata|tonton|tante|oncle|soeur|frere|famille)';

// ————— 1. Façons d'annoncer et reprises —————

const ANNONCES = mot(
  "(?:pour )?(?:m'a|m'ont|me|m'avait|nous a|vient de me) (?:dit|dire|demandee?|demande|prevenue?|ecrit|telephonee?|appelee?|envoye un (?:message|texto|sms))(?: (?:tout a l'heure|hier|hier soir|ce matin))?(?: pour (?:me |nous )?(?:dire|prevenir|demander))? (?:que(?= )|qu'|si(?= )|de(?= (?:le|la|les) ))(?:je pouvais |je peux )?|m'a donne(?= (?:de )?\\d)"
  + "|(?:que |qu'est-ce que )?j(?:'ai oublie|'allais oublier|'avais oublie|e voulais|e dois|e voudrais)(?: de)?(?: te| vous)? (?:le )?(?:dire|prevenir|signaler)(?: que(?= )| qu')?|j'allais oublier"
  + "|(?:il )?(?:faut|faudrait) que (?:je te (?:dise|note|previenne|parle d[e'])|tu (?:saches|notes|mettes))(?: que(?= )| qu')?"
  + "|je te (?:parle|parlais) d[e'](?= )?|je (?:crois|pense|disais)(?: bien)? (?:que(?= )|qu')|je (?:disais|dis)"
  + "|(?:rappelle-toi|rappelle toi|souviens-toi|n'oublie pas|figure-toi|note bien|tu notes|tu vois|tu sais(?: quoi)?|tu te rends compte)(?: que(?= )| qu')?"
  + "|j'ai (?:\\d+|deux|trois|quelques|plusieurs) (?:trucs?|choses?|infos?|changements?) a (?:te |vous )?(?:dire|noter)|(?:le|la) (?:1er|premiere?|deuxieme|seconde?|troisieme|2e|3e|dernier) c'est (?:que(?= )|qu')"
  + "|(?:je|on) (?:lui|leur) (?:ai|a) (?:dit|demande) (?:de(?= )|d'|que(?= )|qu')|ah (?:si|oui|non)(?=[ ,])|j'ai dit (?:oui|ok|d'accord)(?: pour| a)?|enfin (?:bref|bon|voila)|bref|attends|ecoute|voyons|c'est ce qu(?:'il|'elle|e|'on) [^,.]*?m'a dit|comment dire|qu'est-ce que|(?:oui )?c'est ca|ce jour-la|ce jour la|(?:que )?je (?:me )?rappelle|je me suis trompee?",
  'g',
);

/** Remplace dans le texte ce que `motif` trouve dans sa forme sans accent : les deux ont la même longueur. */
function remplacer(texte: string, motif: RegExp, par: (m: RegExpExecArray, original: (i: number) => string) => string): string {
  const plat = aplatir(texte);
  let sortie = '';
  let fait = 0;
  for (const m of plat.matchAll(motifDe(motif.source, 'dg')) as Iterable<RegExpExecArray>) {
    const original = (i: number) => { const [a, b] = m.indices?.[i] ?? [0, 0]; return texte.slice(a, b); };
    sortie += texte.slice(fait, m.index) + par(m, original);
    fait = m.index + m[0].length;
  }
  return sortie + texte.slice(fait);
}

function alleger(texte: string, noms: string): string {
  const reprise = noms ? `${JOUR}|demain|${noms}` : `${JOUR}|demain`;
  let t = texte;
  // « Léo, enfin non pas Léo, Emma »
  t = remplacer(t, motifDe(`${DEBUT}(${reprise})[ ,]+(?:(?:euh|enfin|ah|oh)[ ,]+)*non[ ,]+pas (?:le )?\\1[ ,]+`), () => '');
  // « demain hein, pas aujourd'hui »
  t = remplacer(t, motifDe(`(${DEBUT}(?:${JOUR}|demain))(?:[ ,]+hein)?(?:, | )(?:et )?pas (?:aujourd'hui|demain|(?:le )?(?:${JOUR}))(?=[ ,.]*$)`), (_, o) => o(1));
  // « c'est pas 9h, c'est 10h »
  t = remplacer(t, motifDe(`(?:c'est |c'etait )?pas (?:a )?${H}[ ,]+(?:mais |c'est |plutot )+(?:a )?(${H})`), (_, o) => `à ${o(1)}`);
  // « pour Emma y a rien de changé »
  if (noms) t = remplacer(t, motifDe(`${DEBUT}(?:pour )?(?:${noms})[ ,]+(?:il y a |y a |c'est |ca )?(?:rien (?:de |ne |qui )?chang[a-z]*|change (?:pas|rien))`), () => '');
  t = remplacer(t, /(?<![a-z])j'arrete (?:pas|plus) d(?:e |')[a-z]+/, () => ', ');
  if (noms) t = remplacer(t, motifDe(`(?:rien(?: [a-z']+){0,3}|comme d'habitude|(?:c'est )?pareil|normal)[ ,]+(?:sauf|a part|excepte|a l'exception d(?:e|')) ?(?:que |pour )?(?=(?:${noms})[ ,])`), () => ', ');
  // « Léo, enlève-le mercredi »
  if (noms) t = remplacer(t, motifDe(`(${DEBUT}(?:${noms}))[ ,]+(enleve|supprime|retire|annule|efface|vire)[- ](?:le|la)(?: (?:le )?)`), (_, o) => `${o(2)} ${o(1)} `);
  t = remplacer(t, /(?<![a-z])quand meme /, () => '');
  t = remplacer(t, /(?<![a-z])(faut|faudrait|faudra) (?:aussi|encore|bien|absolument|vraiment) (?=que |qu')/, (_, o) => `${o(1)} `);
  // « au lieu de venir jeudi, Tom il vient vendredi »
  if (noms) t = remplacer(t, motifDe(`${DEBUT}au lieu de venir ((?:le )?(?:${JOUR}|demain))[ ,]+(${noms})${FIN}`), (_, o) => `${o(2)} vient pas ${o(1)}, ${o(2)}`);
  // « Emma vendredi c'est bon, Léo lundi… » : rien à noter pour elle.
  if (noms) t = remplacer(t, motifDe(`${DEBUT}(?:${noms})(?:[ ,]+(?:${noms}))?(?: (?:le )?(?:${JOUR}|demain))? (?:c'est bon|c'est ok|ca change pas|ca bouge pas|rien de special)(?! pour)[ ,.]+`), () => ', ');
  // « c'est férié, non, ah non »
  t = remplacer(t, motifDe(`${DEBUT}(?:(?:${JOUR}|demain) )?c'est ferie[ ,]+non(?:[ ,]+ah)?[ ,]+(?:non[ ,]+)?`), () => ', ');
  // « j'ai demandé aux parents de venir à 15h »
  t = remplacer(t, motifDe(`${DEBUT}(?:j'ai|je vais|on a) (?:demander?|dit|dire|proposer?) (?:aux|au|a la|a sa|a son|a ses|a leurs?) (${PROCHE}(?: d(?:e |')[a-z-]+)?) (?:de |d'|que |qu')(?=vien|venir|pass|arriv|recup|cherch|le |la |les )`), (_, o) => `, les ${o(1)} `);
  // « deux semaines en mars, du 8 au 19 mars »
  t = remplacer(t, motifDe(`${DEBUT}en (${NOM_MOIS})[ ,]+(?=du \\d+ au \\d+ \\1${FIN})`), () => '');
  // « 2h de sieste » n'est pas une heure d'arrivée
  t = remplacer(t, motifDe(`${DEBUT}(?:\\d{1,2}h(?:\\d\\d)?|\\d+ heures?) d[e'] ?(?:sieste|route|train|avion|bus|voiture|menage|marche|repos|dodo|sommeil|queue|attente)${FIN}`), () => 'un moment');
  // « mardi, non c'est pas mardi, c'est lundi », « à 9h… finalement c'est 8h »
  t = remplacer(t, motifDe(`${DEBUT}(${reprise})[ ,]+(?:enfin |ah )?non[ ,]+c'est pas (?:le )?\\1[ ,]+c'est (?:le )?(?=(?:${reprise})${FIN})`), () => '');
  t = remplacer(t, motifDe(`(${H}.*?)[ ,]+(?:(?:mais|bah|ben|bon|et)[ ,]+)*(?:finalement|en fait|en fin de compte) (?:c'est|ce sera|ca sera|non) (?:a )?(?=${H}(?! ?(?:a |-|jusqu|\\d)))`), (_, o) => `${o(1)} plutôt `);
  // « 17h30, il repart à 17h30 »
  t = remplacer(t, motifDe(`^(${H})[ ,]+(?=(?:[a-z']+ ){1,4}\\1(?!\\d))`), () => '');
  // « comme d'habitude sauf mardi où il finit à 16h », « repos le mercredi sauf mercredi prochain où j'ai Tom »
  t = remplacer(t, motifDe(`(?:c'est |il vient |elle vient )?comme d'habitude[ ,]+(?:sauf|a part)(?: que)? (?=${DATE} ou )`), () => '');
  t = remplacer(t, motifDe(`^.*(?:repos|vient pas|travaille pas|rien|personne)[ ,]+(?:sauf|a part)(?: que)? (?=${DATE} ou )`), () => '');
  // « la semaine prochaine, tous les jours » : cette semaine-là seulement.
  t = remplacer(t, /((?:semaine prochaine|cette semaine).*?) (?:tous les jours|chaque jour)(?= de |[ ,.]*$)/, (_, o) => `${o(1)} du lundi au vendredi`);
  // « Bon, c'est tout, à demain »
  t = remplacer(t, motifDe(`((?:voila|c'est tout|merci|salut|bisous?|allez)[ ,]+)a (?:demain|plus(?: tard)?|bientot|(?:${JOUR}))[ .!]*$`), (_, o) => o(1));
  // « Le mercredi je garde personne, mais mercredi 27 j'ai Léo »
  t = remplacer(t, motifDe(`^(?:[^,.]*[ ,])?(?:le|les) (?:${JOUR})s?[ ,][^\\d]*(?:repos|personne|travaille pas)[ ,][^\\d]*mais (?:bon |la )?(?=${DATE})`), () => '');
  return remplacer(t, ANNONCES, () => ', ').replace(/(?: ?, ?){2,}/g, ', ').replace(/^[ ,]+/, '');
}

// ————— 2. Découpage en idées —————

/** Une nouvelle idée commence souvent par un lien, ou par celui ou celle qui agit. */
const coupe = (noms: string) => motifDe(
  `[,.!?;:]+ ?|(?<= )(?=(?:(?:donc|parce qu[e']|car (?=il|elle|on|j|sa|son|ses)|vu qu[e']|puisqu[e']|comme (?=sa|son|ses|il|elle|la m|le p)|du coup|enfin|bref|sinon|bon${FIN}|alors|mais${FIN}|et${FIN}(?! (?:l'|(?:la|le|les|son|sa|ses|du|de) (?!${PROCHE})))|puis${FIN}|(?<!(?<![a-z])(?:faut|faudrait|des|apres|avant|pendant|parce|vu|alors|ce|fois|aussitot|tandis|sauf) )(?:que${FIN}|qu')))`
  + `|(?<!(?<![a-z])(?:qu[e']|quand|lorsque|si|ou|dont|chez|avec|d[eu']|a|par|pour|et|c'est|parce|vu|comme|des|avant|apres|chercher|recuperer|voir) )(?:(?:il|elle|ils|elles|on|je|c'est|c'etait|y a|ma|mon|mes|notre|nos|(?:la|le|une?) (?:dame|voisine?|copine|copain|collegue|facteur|plombier|medecin)|(?:il )?faut(?:drait|dra)?) |j'(?!ai (?:pas|plus))|(?:la|le|les|sa|son|ses|leurs?) ${PROCHE}|sa nounou))${noms ? `|(?<= )(?<!(?<![a-z])(?:pas|plus|sans|sauf|d[eu']|avec|pour|et|qu[e']|par|chez|le|ce|du|au|tous les|les|a partir d[eu]|des|jusqu'a) )(?=(?:${DATE} (?:${noms})|(?:${noms}) (?:${DATE}|il|elle|part|arrive|vient|finit|reste|repart|viendra|sera|${H}))${FIN})` : ''}`,
  'g',
);

function decouperIdees(texte: string, noms: string): string[] {
  const plat = aplatir(texte);
  const morceaux: string[] = [];
  let debut = 0;
  for (const m of plat.matchAll(coupe(noms))) {
    const fin = m.index + m[0].length;
    if (fin > debut) morceaux.push(texte.slice(debut, fin));
    debut = Math.max(debut, fin);
  }
  morceaux.push(texte.slice(debut));
  return morceaux.filter((x) => x !== '');
}

// ————— 3. Tri des idées —————

/** Ce qui se dit d'une garde. */
const GARDE = "vien(?:t|s|ne|nent|dra|dras|dront|drait|draient)|venir|arriv[a-z]*|(?:re)?par(?:t|s|te|tent|tes|tira|tiront|tirait|tir)|depos[a-z]*|amen(?!er|age)[a-z]*|recuper[a-z]*|(?:re)?cherch(?:er|e|ent)"
  + "|rest(?:e|ent|era|eront|erait)|fini(?:t|ra|ssent|rait|sse)|termin[a-z]*|absente?s?|malades?|vacances|conges?|pas la|plus la|sera la|est la|s'en va|jour ferie|ferm(?:e|erai|ee?)"
  + '|gard(?:e|es|er|erai|ais)|prend(?:s|re|rai|ra)|enlev[a-z]*|supprim[a-z]*|retir[a-z]*|annul[a-z]*|ajout[a-z]*|rajout[a-z]*|remplac[a-z]*|effac[a-z]*|en retard|en avance|plus tot|plus tard';
/** Mots courts qui complètent une demande : à ne jamais écarter. */
const COMPLEMENT = mot(`${NOM_MOIS}|annee|week|noel|paques|toussaint|` + "sauf|aussi|pareil|meme|non|oui|pardon|plutot|habitude|matins?|soirs?|midi|semaines?|toujours|seulement|jusqu[a-z']*|journee|heures?|fois|egalement|exceptionnel[a-z]*|desormais|maintenant|appelle|prenom|enfants?|bebe|nouveau|nouvelle|avant|apres|quand|tous|toutes|chaque|normalement|minutes?|quart|demi[a-z-]*|\\d+");
const NEGATION = mot("y (?:a|aura) (?:pas|plus) (?!d[e']|ecole)[a-z]+|(?:pas|plus) (?:la(?! [a-z]+(?:er|ir|re)(?![a-z]))|present[a-z]*)|(?:maman|mere|papa|pere|parents|mamie|papi|grand-mere|grand-pere|grands-parents)(?: d(?:e |')[a-z-]+)? (?:(?:prefere|preferent|va|vont|veut|veulent) )?(?:le|la|les) gard(?:e|ent|era|eront|er)|(?:vient|viens|viennent|viendra|viendront|viendrait|aurai|garde|prends) (?:pas|plus)|absente?s?|malades?|(?:pas|plus) d[e'] ?[a-z]+|(?:sera|seront|restera|reste) (?:chez (?!moi|nous)|a la maison)[a-z]*");

const AILLEURS = "medecin|docteur|dentiste|pediatre|orthophoniste|coiffeur|kine|osteo|psychomotricien[a-z]*|psy|hopital|plombier|garage|courses|marche|parc|piscine|ski|judo|danse|foot|restaurant|resto|yoga|gym|mairie|banque|poste|boulangerie|magasin|pharmacie|centre aere|relais|bibliotheque|cinema";
/** Raison donnée au passage : jamais une consigne. */
const RAISON = /^(?:et |mais )?(?:parce qu|car |vu qu|puisqu|comme (?:sa|son|ses|il|elle|la m|le p)|a cause d|pour cause d)/;
/** Autre chose que la garde : ni ces heures ni ces verbes ne comptent. */
const HORS_SUJET = [
  // La nounou et ses proches.
  `(?:le|la|un|une) (?!${PROCHE}|petite?|${JOUR}|matin|soir|semaine|nounou|bebe|depart|garde|fin|monde|grande?|puce|loulou)[a-z]* (?:vient|passe|arrive|livre|(?:est|commence|ferme|ouvre|part) a(?= \\d))`,
  '(?:tout le monde|les (?:enfants|petits)) (?:va|vont|dort|dorment|joue|jouent|mange|mangent|font|ont|touss[a-z]*|pleur[a-z]*|cri[a-z]*|se|sont (?:a|en|au|fatigues?|sages?|contents?|adorables?)|est (?:content|fatigue|sage))|habit(?:e|ent|ait)|part(?:ent|s)? (?:voir|faire)|j\'(?:en [a-z]+|ai (?:besoin|envie|failli))|il parait',
  'devai(?:t|ent) [a-z]+|part(?:ent|iront|s|ons)? (?:(?:une semaine|\\d+ (?:jours|semaines)|quelques jours) )?en (?!vacances|conges?|avance|retard|meme|fin|debut)[a-z]+',
  '(?:mes|nos) [a-z-]+ (?:rentr[a-z]*|sont|ont|passent|viennent)|mes (?!enfants|petits|loulous)[a-z-]+ (?:arrivent|partent)',
  `(?:la|le|un|une) (?:dame|monsieur|copine|copain|voisine?|collegue|amie?|pmi|facteur|puericultrice|assistante sociale|proprio[a-z]*|plombier|livreur|technicien|electricien)`,
  'va (?:pleuvoir|neiger|faire (?:beau|chaud|froid))|(?:rien|ca) (?:de )?change[a-z]*(?: pas| rien)?|rien de change',
  // Ce qui est déjà passé.
  '(?:est|sont|etait|etaient) (?:[a-z]+ )?(?:partie?s?|venue?s?|arrivee?s?|restee?s?)',
  `(?:ma|mon|notre) (?!vacances|conges?|petite?|journee|jour d)[a-z-]+(?: [a-z]+)? (?:a|ont|est|vien[a-z]*|arriv[a-z]*|(?:re)?part[a-z]*|pass[a-z]*|va|vont|fait|m'[a-z]+)`,
  `(?:je|on|moi)(?: me| m'| y| ne| n')? ?(?:suis|serai|sera|est|vais|va|ira|irai|dois|doit|pourra|pourrai|fera|ferai|fait|fais|regard[a-z]*|mang[a-z]*|dor[a-z]*|emmen[a-z]*|pense|croi[a-z]*|demand[a-z]*|cours|sort[a-z]*|rentre[a-z]*|commence|finis|finit|reprends|mets la|(?:re)?par(?:s|t|tons) (?:en(?! vacances| conges?)|a|au|aux|chez))(?! (?:pas |plus )?(?:en |de )?(?:vacances|conges?|repos|absente?|malade|fermee?|(?:le |la |les |l')?(?:chercher|garder|prendre|avoir|recuperer|amener)|partir en vacances|etre (?:en |fermee?|absente?)))`,
  "j'(?:ai|avais|aurai|en ai) (?:[a-z]+ )?(?:mal|froid|chaud|faim|soif|sommeil|peur|hate|oublie|regarde|croise|vu|eu|recu|achete|dormi|mange|parle|demande|dit|signe|attrape|couru|rendez-vous|rdv|(?:une|un|des) (?!enfants?|petite?s?|bebes?|gardes?|nouve)[a-z-]+)|j'(?:en peux|emmen[a-z]*|appell[a-z]*)",
  "(?:il )?faut que (?:je|j'|on) ?(?!garde|prenne|recupere)[a-z]+",
  `(?:il|elle|ca) (?:fait|pleut|neige|pleuvait|faisait|sent) (?!\\d|de \\d)[a-z]+|il (?:pleut|neige)|il est ${H}`,
  // Le travail et les obligations des parents, les rendez-vous de l'enfant.
  "(?:commence|commencera|fini(?:t|ra)|termine|terminera|reprend|quitte|sort|debute)(?: d[eu])? (?:(?:son|le|leur|a|au|du|de|sa) )?(?:boulot|travail[a-z]*|bosser|service|bureau|tot|tard|journee|reunion|poste)",
  "travaill[a-z]*(?! pas)|boss(?:e|ent|er|ait)(?! pas)|teletravail|en deplacement|hospitalisee?|reunion|entretien|formation|heures sup[a-z]*|pose (?:sa|une|la|son) (?:journee|jour)|prend (?:le|un|son) (?:train|avion|bus|poste|service)",
  `(?:la|le|les|sa|son|ses|leurs?) ${PROCHE}(?: d(?:e |')[a-z-]+)? (?:(?:ne |n'|se |s'|m'|nous )(?!vien|arriv)[a-z]+|a|ont|est|sont|va|vont|fait|font|finit|commence|reprend|part|partent|prefer[a-z]*(?! (?:le |la |les )?(?:ven|recup|cherch|pass|dep|amen)[a-z]*)|doit|doivent|peut|peuvent|sera|seront|attend|voyage|embauche|demenage[a-z]*|(?:re)?passe (?:un|une|son|sa|le))`,
  `(?:il|elle|ils|elles) (?:va|vont|ira|iront|est|sont|sera|sort d[eu]|a|ont|aura) (?:(?:chez|voir|a|au|aux|en|un|une|le|la|son|sa|des|de la|du|eu|encore|[a-z]+e) )*(?!vacances|conges?|absente?|malade)[a-z-]+`,
  `moi a ${H}|j'(?:ai|aurai) (?:${AILLEURS})|(?:sa|leur) nounou|rendez-vous|rdv|(?:chez|voir) (?:le|la|l'|un|une) ?(?:${AILLEURS})|anniversaire|gateau`,
].map((source) => mot(source));
const PROCHES_MALADES = mot('(?:sa|leur) nounou|(?:ma|mon|mes) (?!petite?s?)[a-z-]+ (?:est|sont) (?:tombee?s? )?malades?');
/** Parler de quelqu'un sans rien dire de ses horaires. */
const BAVARDAGE = mot("rien (?:de )?prevu|je me demand[a-z]*|tu te souviens|je sais (?:pas|plus)|(?:quand )?est-ce que (?:je|j'|on)|qu'est-ce qu[e']|qui est-ce qui|tu connais|quel jour|quelle heure");
/** « part après le cours de danse », « jusqu'à ce que sa mère finisse le travail » : la fin vaut une heure. */
const MOMENT = mot("(?:arriv[a-z]*|(?:re)?part[a-z]*|(?:re)?cherch[a-z]*|recuper[a-z]*|rest[a-z]*)(?: [a-z]+){0,3} (?:apres|avant|quand|des qu[e']|lorsqu[e']|jusqu[a-z']*|une fois|a la (?:fin|sortie))");

/** La nounou parle d'elle : aucun enfant ne manque. */
const NOUNOU = mot('nounou|vacances|conges?|repos|ferm[a-z]*|travaille');

const CAUSE = motifDe(`^(?:(?:il|elle|ils|elles) (?:commence|finit|termine|reprend|embauche|debauche|est|a|doit)|(?:et )?(?:la|le|les|sa|son|ses|leurs?) ${PROCHE}) .*?(?:${H}|(?:plus |tres |trop )?(?:tot|tard))`);

type Idee = { texte: string; plat: string; genre: 'garder' | 'ecarter' };

/** Rend la parole sans ce qui ne concerne pas la garde. Vide : rien pour le planning. */
export function trier(texte: string, prenoms: string[]): string {
  const noms = prenoms.map((p) => aplatir(p).replace(/[^a-z' -]/g, '.')).join('|');
  const net = alleger(texte, noms);
  const nommes = (plat: string) => (noms ? [...plat.matchAll(mot(`${noms}|(?:tous )?les (?:enfants|petits|petites|loulous|bouts de chou)|tout le monde`, 'g'))] : []);
  const dates = (plat: string) => [...plat.matchAll(DATES)];
  const sauf = `(?!pas|plus|que|tous|toutes|personne|les|aucun|convenu|decide|change|annule|deplace|note|ajoute|mis${noms ? `|${noms}` : ''})`;
  const vecu = mot(`(?:on|nous|y) (?:a|avait|aura|avons) ${sauf}[a-z]+|(?:j'ai|j'avais|tu as${noms ? `|(?:${noms}) a` : ''}) (?:bien |mal |deja |encore |pas |trop )?${sauf}[a-z]+(?:e|i|u|is|it)${noms ? `|(?:${noms}) (?:il |elle )?(?:touss|pleur|jou|rigol|march|parl|grandi|ronfl)[a-z]*` : ''}`);
  const garde = mot(`${GARDE}${noms ? `|j'(?:ai|aurai) (?:que |aussi )?(?:${noms})` : ''}`);

  const idees = decouperIdees(net, noms).map((t): Idee => {
    const plat = aplatir(t);
    const consigne = NEGATION.test(plat) || MOMENT.test(plat);
    const horsSujet = RAISON.test(plat) || PROCHES_MALADES.test(plat) || (!consigne && [vecu, ...HORS_SUJET].some((r) => r.test(plat)));
    const contenu = garde.test(plat) || HEURE.test(plat) || COMPLEMENT.test(plat) || nommes(plat).length > 0 || dates(plat).length > 0;
    const long = (plat.match(/[a-z]+/g) ?? []).length >= 3;
    const vide = !contenu && long && !/[A-ZÀ-Ý]/.test(t.trim().slice(1));
    return { texte: t, plat, genre: horsSujet || vide || (BAVARDAGE.test(plat) && !HEURE.test(plat)) ? 'ecarter' : 'garder' };
  });
  // « il commence à 7h, donc il le dépose à 6h45 » : la première heure n'est que la cause.
  for (const [i, x] of idees.entries()) {
    const suite = idees[i + 1];
    // « j'ai rendez-vous mardi, à 8h, donc… » : l'heure va avec ce qui est écarté.
    if (idees[i - 1]?.genre === 'ecarter' && motifDe(`^(?:a |vers )?${H}[ ,.]*$`).test(x.plat) && idees.slice(i + 1).some((y) => HEURE.test(y.plat))) x.genre = 'ecarter';
    if (suite && /^(?:donc|du coup|alors)/.test(suite.plat) && HEURE.test(suite.plat + (idees[i + 2]?.plat ?? '')) 
      && (CAUSE.test(x.plat) || (HEURE.test(x.plat) && !garde.test(x.plat) && !nommes(x.plat).length))) x.genre = 'ecarter';
  }
  // « aujourd'hui c'était sympa » : ce jour n'est là que pour le hors sujet. Il revient s'il manque.
  for (const [k, x] of idees.entries()) {
    const suite = idees[k + 1];
    if (suite?.genre === 'ecarter' && /^(?:[a-z]+ )?hier(?: soir| matin)?[ ,]*$/.test(x.plat)) x.genre = 'ecarter';
    if (suite?.genre === 'ecarter' && !RAISON.test(suite.plat) && dates(x.plat).length && !/semaine|mois|(?<![a-z])du .* au /.test(x.plat) && !nommes(x.plat).length && !garde.test(x.plat) && !HEURE.test(x.plat) && !COMPLEMENT.test(x.plat.replace(DATES, ''))) x.genre = 'ecarter';
  }
  if (idees.every((x) => x.genre === 'garder')) return net;

  const dit = (x: Idee) => garde.test(x.plat) || HEURE.test(x.plat) || NEGATION.test(x.plat);
  if (!idees.some((x) => x.genre === 'garder' && dit(x))) {
    // Rien de clair : soit la phrase entière compte, soit elle ne parle pas du planning.
    return idees.some((x) => nommes(x.plat).length) ? net : '';
  }

  // Une idée écartée laisse son enfant et son jour à la suite, s'ils manquent.
  const extraits = (x: Idee, trouver: (plat: string) => RegExpMatchArray[]) =>
    trouver(x.plat).map((m) => x.texte.slice(m.index ?? 0, (m.index ?? 0) + m[0].length)).join(' et ');
  /** « la maman d'Emma m'a offert des fleurs, elle viendra à 15h » : c'est elle qui vient, pas Emma. */
  const parents = noms ? mot(`(?:la|le|les) ${PROCHE} d(?:e |')(?:${noms})`, 'g') : null;
  const quiVient = /^(?:et |donc |alors )*(?:qu')?(?:il|elle|ils) (?:vien|passe)/;
  const enfantsDe = (x: Idee, k: number) => {
    const suite = idees.slice(k + 1).find((y) => y.genre === 'garder' && dit(y));
    const parent = parents && suite && quiVient.test(suite.plat) ? extraits(x, (plat) => [...plat.matchAll(parents)]) : '';
    return parent || extraits(x, (plat) => nommes(plat).filter((m) => !/^(?:tous |les |tout )/.test(m[0])));
  };
  const sortie: string[] = [];
  let enAttente: { enfants: string; dates: string } = { enfants: '', dates: '' };
  let enfantDit = '';
  let dateDite = false;
  for (const [k, x] of idees.entries()) {
    const enfants = x.genre === 'ecarter' ? enfantsDe(x, k) : extraits(x, nommes);
    const jours = extraits(x, dates);
    if (x.genre === 'ecarter') {
      if (!RAISON.test(x.plat)) enAttente = { enfants: enfants || enAttente.enfants, dates: jours || enAttente.dates };
      continue;
    }
    if (dit(x)) {
      const autre = enAttente.enfants !== '' && enAttente.enfants !== enfantDit && !enfants;
      if (enAttente.dates && !jours && (!dateDite || autre)) { sortie.push(`${enAttente.dates} `); dateDite = true; }
      if (autre) { sortie.push(`${enAttente.enfants} `); enfantDit = enAttente.enfants; }
      enAttente = { enfants: '', dates: '' };
    }
    if (enfants) { enfantDit = enfants; enAttente.enfants = ''; }
    if (jours) dateDite = true;
    sortie.push(x.texte);
  }
  const apres = idees.filter((x) => x.genre === 'ecarter');
  if (!dateDite) sortie.push(' ', apres.map((x) => extraits(x, dates)).find(Boolean) ?? '');
  if (!enfantDit && !NOUNOU.test(aplatir(sortie.join('')))) sortie.push(' ', apres.map((x) => extraits(x, nommes)).find(Boolean) ?? '');
  return sortie.join('').replace(/ {2,}/g, ' ').trim();
}
