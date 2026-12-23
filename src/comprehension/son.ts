// Compare deux clés sonores (voir `son` dans texte.ts) : 0 si elles se prononcent pareil, 1 si elles n'ont rien en commun.

// Sons que le moteur confond souvent : les échanger coûte moins cher.
const VOISINS = ['mn', 'bpv', 'dt', 'sj1', 'fv', 'kj', 'o2', 'ei', 'ea', 'ia', 'lr'];
const echange = (a: string, b: string) => (a === b ? 0 : VOISINS.some((v) => v.includes(a) && v.includes(b)) ? 0.5 : 1);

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
