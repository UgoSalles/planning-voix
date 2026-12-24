// Dit si deux écritures sont le même prénom à l'oreille : « Charlie » et « Charly », « Mathis » et « Matisse ».
// Plus précis que `son`, qui sert à trouver des mots simplement ressemblants.

const EXCEPTIONS: Record<string, string> = { michael: 'mikael', michaela: 'mikaela', ryan: 'rayan', jean: 'jant' };
const VOYELLE = 'aeiouéy';

/** Toutes les façons plausibles de prononcer un prénom écrit. É, A, I, O : é et sons du nez ; 1 : ch ; 2 : ou. */
export function prononciations(prenom: string): Set<string> {
  // On garde « é » et la séparation du tréma, le reste des accents ne change rien ici.
  const lettres = prenom.toLowerCase().normalize('NFC').replace(/œ/g, 'e').replace(/[èêë]/g, 'é').replace(/ï/g, '|i').replace(/ÿ/g, '|y')
    .normalize('NFD').replace(/e\u0301/g, 'é').replace(/\p{M}/gu, '').replace(/[^a-zé|]/g, '');
  const depart = EXCEPTIONS[lettres.replace(/é/g, 'e')] ?? lettres;
  let formes = [depart];
  /** Ajoute une deuxième lecture possible. */
  const aussi = (motif: RegExp, par: string) => { formes = [...new Set(formes.flatMap((f) => [f, f.replace(motif, par)]))]; };
  const partout = (motif: RegExp, par: string) => { formes = formes.map((f) => f.replace(motif, par)); };

  aussi(/ai(?=[^nm])/g, 'a|i'); // Aisha, Aïcha
  partout(/ch(?=[rl])/g, 'k');
  partout(/ch|sh/g, '1');
  partout(/ph/g, 'f');
  partout(/h/g, '');
  aussi(/es$/g, 'és'); // Ines
  aussi(/oa/g, '2a'); // Soan, Swan
  partout(/w/g, '2');
  partout(/ou/g, '2');
  partout(/e?au/g, 'o');
  partout(/ee|ie$|ies$/g, 'i');
  partout(new RegExp(`y(?=[${VOYELLE}])`, 'g'), 'i|');
  partout(/a[iy](?![nm|])|e[iy](?![nm|])/g, 'é');
  partout(/^a[iy](?=m[eé])/g, 'é'); // Aymeric
  partout(/y/g, 'i');
  partout(/(?<=[aeiouéy|2])s(?=[aeiouéy|2])/g, 'z');
  partout(/ck|qu?/g, 'k');
  partout(/c(?=[eéi])/g, 's');
  partout(/c/g, 'k');
  partout(/g(?=[eéi])/g, 'j');
  partout(/pt/g, 't');
  // Sons du nez, devant une consonne ou à la fin.
  partout(/(?:ai|ei|i)[nm](?=[^aeiouénm|2]|$)/g, 'I');
  partout(/ien$/g, 'iI');
  partout(/(?:[ae]nt|[ae]nd)$/g, 'A');
  partout(/[ae][nm](?=[^aeiouénm|2])/g, 'A');
  partout(/o[nm](?=[^aeiouénm|2])|on$/g, 'O');
  partout(/am$/g, 'an');
  // Fin du mot : une seule consonne écrite peut se dire ou non (Mathis, Margot ; mais Eliot se dit), « sse » ou « tte » se disent.
  partout(/(?:é|e)es?$|er$|ez$/g, 'é');
  if (/[^stdxp][stdxp]$/.test(depart) && !depart.endsWith('iot')) aussi(/[stdxp]$/, '');
  partout(/x/g, 'ks');
  partout(/(?<=[^aiou2|])es?$|(?<=[aiou2])e$/g, '');
  partout(/e/g, 'é');
  partout(/\|/g, '');
  partout(/(.)\1+/g, '$1');
  return new Set(formes);
}

const memoire = new Map<string, Set<string>>();
const lire = (prenom: string) => {
  const deja = memoire.get(prenom);
  if (deja) return deja;
  const formes = prononciations(prenom);
  memoire.set(prenom, formes);
  return formes;
};

/** Même prénom à l'oreille, quelle que soit l'orthographe. */
export function memePrenom(a: string, b: string): boolean {
  const formes = lire(b);
  return [...lire(a)].some((f) => f.length > 1 && formes.has(f));
}
