// Mise au propre du texte entendu, avant toute compréhension :
// 1. les nombres et les heures toujours en chiffres (« sept heures trente » devient « 7h30 ») ;
// 2. les prénoms enregistrés, même si la dictée les écrit comme un mot courant (« tome » devient « Tom »).

import { memePrenom } from './prononciation';
import { prenomCourant } from './prenoms';
import { sansAccent, son } from './son';

const UNITES: Record<string, number> = {
  zéro: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16,
};
const DIZAINES: Record<string, number> = { vingt: 20, trente: 30, quarante: 40, cinquante: 50 };
const petit = Object.keys(UNITES).filter((m) => m !== 'zéro').join('|');
const L = '\\p{L}\\p{N}'; // \b ne connaît pas les lettres accentuées
const mot = (source: string) => new RegExp(`(?<![${L}])(?:${source})(?![${L}])`, 'giu');

const NOMBRES = mot(
  `(vingt|trente|quarante|cinquante)(?:(?:[ -]et[ -]|[ -])(${petit}))?|(dix)[ -](sept|huit|neuf)|(${Object.keys(UNITES).join('|')})`,
);

function nombresEnChiffres(texte: string) {
  const unites = (m: string) => UNITES[m.toLowerCase()] ?? 0;
  const dizaines = (m: string) => DIZAINES[m.toLowerCase()] ?? 0;
  return texte.replace(NOMBRES, (
    tout: string, dizaine: string | undefined, unite: string | undefined, dix: string | undefined,
    apresDix: string | undefined, seul: string | undefined, position: number, phrase: string,
  ) => {
    if (dizaine) {
      const u = unite ? unites(unite) : 0;
      // « vingt douze » n'est pas un nombre : on garde les deux séparés.
      return u > 9 ? `${dizaines(dizaine)} ${u}` : String(dizaines(dizaine) + u);
    }
    if (dix && apresDix) return String(10 + unites(apresDix));
    if (!seul) return tout;
    // « un enfant », « une garde » : ce n'est un nombre que devant « heure ».
    if (/^une?$/i.test(seul) && !/^\s*(h|heures?)(?![\p{L}])/iu.test(phrase.slice(position + tout.length))) return tout;
    return String(unites(seul));
  });
}

const heure = (h: number, m = 0) => {
  const total = (((h * 60 + m) % 1440) + 1440) % 1440;
  const minutes = total % 60;
  return `${Math.floor(total / 60)}h${minutes ? String(minutes).padStart(2, '0') : ''}`;
};

function heuresEnChiffres(texte: string) {
  return texte
    // « cet heures », « cette heures » : la dictée a mal entendu « sept heures ».
    .replace(mot('(?:cet|cette|set) heures'), '7 heures')
    // « 17 heures mois le quart », « dix-huit, heures trente »
    .replace(/(heures?|h) (?:au moins|mois|moi) le quart/giu, '$1 moins le quart')
    .replace(/(\d), (?=heures?(?!\p{L}))/giu, '$1 ')
    .replace(mot('(?<!après[ -])midi'), '12 heures')
    .replace(mot('minuit'), '0 heures')
    .replace(/(?<![\p{N}:])([01]?\d|2[0-4])\s*:\s*([0-5]\d)(?![\p{N}:])/gu, (_, h: string, m: string) => heure(+h, +m))
    .replace(
      /(?<!\p{N})([01]?\d|2[0-4])\s*(?:heures?|h)(?!\p{L})(?:\s*(?:(et demie?)|(et quart|un quart)|moins (le quart|\d{1,2})|([0-5]?\d)(?!\p{N}|\s*(?:heures?|h)(?!\p{L}))(?:\s*(?:minutes?|min)(?!\p{L}))?))?/giu,
      (_tout, h: string, demie?: string, quart?: string, moins?: string, minutes?: string) => {
        if (demie) return heure(+h, 30);
        if (quart) return heure(+h, 15);
        if (moins) return heure(+h, /quart/i.test(moins) ? -15 : -Number(moins));
        return heure(+h, Number(minutes ?? 0));
      },
    );
}

// Mots utiles aux phrases de planning : jamais pris pour un prénom, même s'ils sonnent pareil.
const PROTEGES = new Set(
  ('lundi mardi mercredi jeudi vendredi samedi dimanche janvier fevrier mars avril mai juin juillet aout septembre octobre '
  + 'novembre decembre demain apres avant hier matin midi soir minuit heure heures semaine mois jour jours tous toutes les le la '
  + 'l un une des du de d a au aux en et ou mais pas ne n non oui je tu il elle on ce c est cet cette qui que qu chez pour par sur '
  + 'dans vient viens venir arrive arriver part pars partir garde garder reste absent absente malade vacances conges conge nounou ajoute ajouter enfant '
  + 'supprime supprimer annule annuler derniere modification place lieu moins quart demi demie prochain prochaine desormais jusqu '
  + 'plus sera ma mon sa son ses mes s y').split(' '),
);
const ARTICLE = /^(?:un|une|le|la|les|des|du)$/i;

function prenomsReconnus(texte: string, prenoms: string[]): string {
  const parSon = new Map<string, string>();
  for (const p of prenoms) if (!parSon.has(son(p))) parSon.set(son(p), p);
  const connus = new Set(prenoms.map(sansAccent));
  // Prénom collé au mot voisin : « cet homme » pour « c'est Tom », « Léopard » pour « Léo part ».
  const colles = new Map<string, string>();
  for (const p of prenoms) {
    colles.set(son(`cé${p}`), `c’est ${p}`);
    colles.set(son(`${p}part`), `${p} part`);
  }

  const morceaux = texte.split(/([\p{L}]+)/u); // les mots sont aux indices impairs
  const sortie: string[] = [];
  for (let i = 0; i < morceaux.length; i++) {
    const m = morceaux[i] ?? '';
    if (i % 2 === 0) { sortie.push(m); continue; }
    if (connus.has(sansAccent(m))) {
      sortie.push(prenoms.find((p) => sansAccent(p) === sansAccent(m)) ?? m);
      continue;
    }
    // Prénom coupé en deux par la dictée : « et ma » pour « Emma ».
    const suivant = morceaux[i + 2];
    if (suivant && /^[ '’-]$/.test(morceaux[i + 1] ?? '') && !connus.has(sansAccent(suivant))) {
      const p = parSon.get(son(m, { enTete: true }) + son(suivant));
      if (p) { sortie.push(p); i += 2; continue; }
      const colle = colles.get(son(m + suivant));
      if (colle) { sortie.push(colle); i += 2; continue; }
    }
    const colle = PROTEGES.has(sansAccent(m)) ? undefined : colles.get(son(m));
    if (colle) { sortie.push(colle); continue; }
    // Un mot courant (« mari ») n'est pas un prénom : hors même clé sonore, il faut une majuscule ou un prénom courant.
    const nomPossible = /^\p{Lu}/u.test(m) || prenomCourant(m) !== undefined;
    const pareil = nomPossible ? prenoms.find((x) => memePrenom(x, m)) : undefined;
    // « Louise » n'est pas « Louis » : un autre vrai prénom n'est jamais remplacé en silence.
    const p = PROTEGES.has(sansAccent(m)) ? undefined : pareil ?? (prenomCourant(m) ? undefined : parSon.get(son(m)));
    if (!p) { sortie.push(m); continue; }
    // « une tome » : l'article vient de la dictée, pas de la phrase.
    if (sortie.length >= 2 && ARTICLE.test(sortie.at(-2) ?? '') && sortie.at(-1) === ' ') sortie.splice(-2, 2);
    sortie.push(p);
  }
  return sortie.join('');
}

/** Erreurs fréquentes du moteur vocal, relevées en écoute réelle ou de synthèse. */
function corrigerEcoute(texte: string, prenoms: string[]): string {
  return texte
    // Un bout de prénom ajouté pendant le silence final : « Emma part à 16h30. Emm »
    .replace(/^((?:\S+ ){3,}\S+)\. (\p{L}{1,9})[.]?$/u, (tout, debut: string, fin: string) =>
      (!/enfant/i.test(debut) && prenoms.some((p) => son(p, { enTete: true }).startsWith(son(fin, { enTete: true })) || fin.startsWith(p)) ? debut : tout))
    .replace(mot('trent'), 'trente')
    // « Emmain, Léo part » quand Emma est enregistrée, « Des mains, Tom part » : demain
    .replace(/^(?:emmain|(?:des|deux|de) mains?)(?!\p{L})/iu, 'Demain')
    .replace(/^(?:annu|anule|à lui|à nu)(?= (?:mes|les|la|ma) )/iu, 'Annule')
    // « Noulou », « nous nous laissons en vacances » : la nounou
    .replace(mot('nou[lnm]ous?|nounours'), 'Nounou')
    .replace(/^nous nous (?:\p{L}+ )?(?=(?:est )?en (?:vacances|cong))/iu, 'Nounou ')
    .replace(/(?<!\p{L})quand même (?:y |il )?(?=arriv)/giu, 'quand mamie ')
    .replace(/(\d{1,2}h)([34])(?!\d)/g, '$1$20') // « 16h3 » : la fin de « trente » a été coupée
    .replace(mot('(?:à )?(?:ses|ces|assez) heures'), 'à seize heures')
    // « vient demande huit heures », « vient de moins de 8h » : demain
    .replace(/(?<!\p{L})(?:me )?demande[rz]?(?= (?:de |à )?(?:\d|\p{L}+ heures?))/giu, 'demain')
    .replace(/(vien\p{L}*|bien) de moins(?= de )/giu, '$1 demain')
    // « Léo pas à 16h » : part
    .replace(/(?<!\b(?:vient|viens|viendra|viennent|est|sera|arrive|part|partira|garde|reste|peut|sont)) (?:pas|par|parts?) à (?=\d|\p{L}+ heures?)/giu, ' part à ');
}

export function mettreAuPropre(texte: string, prenoms: string[] = []): string {
  const net = texte.normalize('NFC').replace(/[\u00a0\u202f\s]+/g, ' ').trim();
  const heures = heuresEnChiffres(nombresEnChiffres(corrigerEcoute(net, prenoms)))
    .replace(/(\d{1,2}h) ?(\d\d) heures?(?![\p{L}\d])/giu, '$1$2') // « 18h 30 heures »
    .replace(/(?<!\p{L})(premier|1er) \p{L}+ (?=\d{1,2} \p{L}+)/giu, '$1 au ') // « premier Robot 15 août »
    .replace(/^je dis(?=[ ,]+(?!que?(?![\p{L}])))/iu, 'jeudi'); // « Je dis Tom de 7h30 à 8h30 »
  return prenomsReconnus(heures, prenoms);
}
