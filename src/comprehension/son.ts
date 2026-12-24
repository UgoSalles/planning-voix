// Écriture et son des mots, et comparaison de deux clés sonores.

export const sansAccent = (s: string) => s.toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/\p{M}/gu, '');

/** Clé sonore approximative du français : deux mots qui se prononcent pareil ont la même clé. */
export function son(brut: string, { enTete = false } = {}): string {
  const cle = sansAccent(brut)
    .replace(/[^a-z]/g, '')
    .replace(/ph/g, 'f')
    .replace(/ch|sh/g, '1')
    .replace(/h/g, '')
    .replace(/(e?au|o)(?=[^aeiouy]|$)/g, 'o')
    .replace(/ou/g, '2')
    .replace(/(ai|ei|ay|ey)(?![nm])/g, 'e')
    .replace(/(er|ez|et|es)$/g, 'e')
    .replace(/y/g, 'i')
    .replace(/qu?/g, 'k')
    .replace(/c(?=[ei])/g, 's')
    .replace(/c/g, 'k')
    .replace(/g(?=[ei])/g, 'j')
    .replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1');
  // Première moitié d'un prénom coupé (« les os » pour « Léo ») : sa fin se prononce.
  if (enTete) return cle;
  return cle
    .replace(/([^aeiou])e$/, '$1')
    .replace(/(?<=.)[tdxsp]+$/, '');
}

// Sons que le moteur confond souvent : les échanger coûte moins cher.
const VOISINS = ['mn', 'bpv', 'dt', 'sj1', 'fv', 'kj', 'o2', 'ei', 'ea', 'ia', 'lr'];
const echange = (a: string, b: string) => (a === b ? 0 : VOISINS.some((v) => v.includes(a) && v.includes(b)) ? 0.5 : 1);

/** 0 si les deux clés sont les mêmes, 1 si elles n'ont rien en commun. */
export function ecartSonore(a: string, b: string): number {
  const longueur = Math.max(a.length, b.length);
  if (longueur === 0) return 1;
  let ligne = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++) {
      suivante[j] = Math.min(
        (ligne[j] as number) + 1,
        (suivante[j - 1] as number) + 1,
        (ligne[j - 1] as number) + echange(a[i - 1] as string, b[j - 1] as string),
      );
    }
    ligne = suivante;
  }
  return (ligne[b.length] as number) / longueur;
}
