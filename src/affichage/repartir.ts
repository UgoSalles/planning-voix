// Fait tenir toute la semaine à l'écran : choisit la taille du texte, et met les jours chargés sur deux colonnes.

export const TAILLES = [20, 19, 18, 17, 16] as const;
/** Jusqu'à ce nombre d'enfants, un par ligne. Au-delà, deux par ligne. */
const UN_PAR_LIGNE = 4;
const MARGE_JOUR = 8;
/** Le numéro du jour a toujours besoin de cette hauteur. */
const HAUTEUR_MIN = 48;
export const ESPACE_COLONNES = 8;

export const hauteurJour = (lignes: number, taille: number) => Math.max(HAUTEUR_MIN, lignes * Math.round(taille * 1.4) + MARGE_JOUR);

export type JourPlace<T> = { lignes: T[][]; reste: number; colonnes: 1 | 2 };
export type Repartition<T> = { taille: number; jours: JourPlace<T>[]; libre: number };

/** Range les enfants par ordre d'arrivée. Sur deux colonnes, un enfant complète la première ligne où il tient. */
function ranger<T>(enfants: T[], colonnes: 1 | 2, ensemble: (a: T, b: T) => boolean): T[][] {
  const lignes: T[][] = [];
  for (const e of enfants) {
    const libre = colonnes === 2 ? lignes.find((l) => l.length === 1 && ensemble(l[0] as T, e)) : undefined;
    if (libre) libre.push(e);
    else lignes.push([e]);
  }
  return lignes;
}

/** Garde `n` lignes ; la dernière finit par « +2 ». */
function couper<T>(lignes: T[][], n: number, laissePlace: (e: T) => boolean): { lignes: T[][]; reste: number } {
  if (lignes.length <= n) return { lignes, reste: 0 };
  const gardees = lignes.slice(0, n).map((l) => [...l]);
  const derniere = gardees.at(-1) as T[];
  if (derniere.length === 2 || !derniere.every(laissePlace)) derniere.pop();
  const total = (l: T[][]) => l.reduce((s, x) => s + x.length, 0);
  return { lignes: gardees, reste: total(lignes) - total(gardees) };
}

export function repartir<T>(semaine: T[][], place: { largeur: number; hauteur: number }, mesurer: (e: T, taille: number) => number): Repartition<T> {
  const total = (nombres: number[], taille: number) => nombres.reduce((s, n) => s + hauteurJour(n, taille), 0);
  const essayer = (taille: number, seuil: number) => semaine.map((enfants) => {
    const colonnes = enfants.length > seuil ? 2 as const : 1 as const;
    return { lignes: ranger(enfants, colonnes, (a, b) => mesurer(a, taille) + mesurer(b, taille) + ESPACE_COLONNES <= place.largeur), reste: 0, colonnes };
  });

  for (const seuil of [UN_PAR_LIGNE, 1]) {
    for (const taille of TAILLES) {
      if (taille > 16 && semaine.some((j) => j.some((e) => mesurer(e, taille) > place.largeur))) continue;
      const jours = essayer(taille, seuil);
      const libre = place.hauteur - total(jours.map((j) => j.lignes.length), taille);
      if (libre >= 0) return { taille, jours, libre };
    }
  }

  // Rien ne tient, même à 16 px : le jour le moins servi reçoit la ligne suivante, tant qu'elle tient.
  const jours = essayer(16, 1);
  const lignes = jours.map(() => 1);
  for (;;) {
    const servis = lignes.map((n, i) => ({ n, i })).filter(({ n, i }) => n < (jours[i]?.lignes.length ?? 0)).sort((a, b) => a.n - b.n || a.i - b.i);
    const suivant = servis.find(({ i }) => total(lignes.map((n, k) => (k === i ? n + 1 : n)), 16) <= place.hauteur);
    if (!suivant) break;
    lignes[suivant.i] = suivant.n + 1;
  }
  return {
    taille: 16, libre: 0,
    jours: jours.map((j, i) => ({ ...j, ...couper(j.lignes, lignes[i] as number, (e) => mesurer(e, 16) + 40 <= place.largeur) })),
  };
}
