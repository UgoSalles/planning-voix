// Fait tenir toute la semaine à l'écran. D'abord un enfant par ligne, en réduisant le texte jusqu'à 16 px.
// Si ça ne suffit pas, les jours les plus chargés passent sur deux moitiés.

/** Tailles de texte et hauteur de ligne, de la plus confortable à la plus serrée. */
const REGLAGES = [
  ...[20, 19, 18, 17, 16].map((taille) => ({ taille, ligne: Math.round(taille * 1.5), marge: 14 })),
  { taille: 16, ligne: 22, marge: 10 },
];
type Reglage = (typeof REGLAGES)[number];
const SERRE = REGLAGES.at(-1) as Reglage;
/** Le numéro du jour a toujours besoin de cette hauteur. */
const HAUTEUR_MIN = 56;
export const ESPACE = 8;
export const ESPACE_MOITIES = 14;

export const hauteurJour = (lignes: number, r: Reglage) => Math.max(HAUTEUR_MIN, lignes * r.ligne + r.marge);

/** `phrase` : une petite phrase remplace une heure (« 8h – après l’école »). Elle est large et sort des colonnes. */
export type Mesure = { prenom: number; heures: number[]; phrase?: boolean };
/** `doubles` : les lignes dont la petite phrase est trop longue, écrite sur deux lignes. */
export type JourPlace<T> = { lignes: T[][]; doubles: boolean[]; reste: number };
export type Repartition<T> = {
  reglage: Reglage; jours: JourPlace<T>[];
  /** 1 : tableau prénom, heures. 2 : heures alignées à droite de chaque moitié. */
  moities: 1 | 2;
  prenom: number; heures: number;
  /** Trop de petites phrases pour tenir sans défiler : la semaine glisse de haut en bas. */
  defile: boolean;
};

/** Hauteur d'un jour, en lignes. */
export const nombreLignes = (j: JourPlace<unknown>) => j.lignes.length + j.doubles.filter(Boolean).length + (j.reste ? 1 : 0);

export function repartir<T>(semaine: T[][], place: { largeur: number; hauteur: number }, mesurer: (e: T, taille: number) => Mesure): Repartition<T> {
  const tous = semaine.flat();
  const plusCharge = Math.max(0, ...semaine.map((j) => j.length));
  const moitie = (place.largeur - ESPACE_MOITIES) / 2;
  const total = (nombres: number[], r: Reglage) => nombres.reduce((s, n) => s + hauteurJour(n, r), 0);

  /** Les jours de plus de `seuil` enfants sont sur deux moitiés. */
  const disposer = (reglage: Reglage, seuil: number) => {
    const mesures = tous.map((e) => mesurer(e, reglage.taille));
    const prenom = Math.max(0, ...mesures.map((m) => m.prenom));
    const enChiffres = mesures.filter((m) => !m.phrase);
    const heures = Math.max(0, ...enChiffres.flatMap((m) => m.heures));
    const passages = Math.max(1, ...enChiffres.map((m) => m.heures.length));
    // Une phrase qui ne tient pas sur une ligne, même en petit, passe à la ligne au lieu de réduire toute la semaine.
    const phrases = Math.max(0, ...tous.flatMap((e, k) => {
      const m = mesures[k] as Mesure;
      const petite = mesurer(e, SERRE.taille);
      return m.phrase && prenom * (SERRE.taille / reglage.taille) + ESPACE + (petite.heures[0] as number) <= place.largeur ? m.heures : [];
    }));
    const moities = plusCharge > seuil ? 2 as const : 1 as const;
    const enMoitie = (e: T) => {
      const m = mesurer(e, reglage.taille);
      return m.heures.length === 1 && m.prenom + ESPACE + (m.heures[0] as number) <= moitie;
    };
    const largeur = (m: Mesure) => m.prenom + ESPACE + (m.heures[0] as number);
    /** Une petite phrase partage sa ligne avec un enfant assez court, sans suivre les moitiés. */
    const ensemble = (a: T, b: T) => {
      const [ma, mb] = [mesurer(a, reglage.taille), mesurer(b, reglage.taille)];
      if (!ma.phrase && !mb.phrase) return enMoitie(a) && enMoitie(b);
      return ma.heures.length === 1 && mb.heures.length === 1 && largeur(ma) + ESPACE_MOITIES + largeur(mb) <= place.largeur;
    };
    const jours = semaine.map((enfants) => {
      const lignes: T[][] = [];
      for (const e of enfants) {
        // Un enfant complète la première ligne libre ; celui qui vient deux fois prend toute la ligne.
        const libre = enfants.length > seuil ? lignes.find((l) => l.length === 1 && ensemble(l[0] as T, e)) : undefined;
        if (libre) libre.push(e); else lignes.push([e]);
      }
      const doubles = lignes.map(([e, autre]) => {
        const m = mesurer(e as T, reglage.taille);
        return !autre && m.phrase === true && (moities === 1 ? prenom : m.prenom) + ESPACE + (m.heures[0] as number) > place.largeur;
      });
      return { lignes, doubles, reste: 0 };
    });
    return { reglage, jours, moities, prenom, heures, defile: false, large: moities === 1 && prenom + Math.max(passages * (heures + ESPACE), phrases + ESPACE) > place.largeur };
  };

  const seuils = [plusCharge, ...Array.from({ length: Math.max(0, plusCharge - 2) }, (_, i) => plusCharge - 1 - i)];
  for (const seuil of seuils) {
    for (const reglage of REGLAGES) {
      // Sur deux moitiés, le texte reste petit pour garder deux enfants par ligne.
      if (seuil < plusCharge && reglage.taille > 17) continue;
      const r = disposer(reglage, seuil);
      if ((!r.large || reglage === SERRE) && total(r.jours.map(nombreLignes), reglage) <= place.hauteur) return r;
    }
  }

  // Rien ne tient, même serré : le jour le moins servi reçoit la ligne suivante, tant qu'elle tient. Puis « +2 ».
  const r = disposer(SERRE, 1);
  if (tous.some((e) => mesurer(e, SERRE.taille).phrase)) return { ...r, defile: true };
  const nombres = r.jours.map(() => 1);
  for (;;) {
    const servis = nombres.map((n, i) => ({ n, i })).filter(({ n, i }) => n < (r.jours[i]?.lignes.length ?? 0)).sort((a, b) => a.n - b.n || a.i - b.i);
    const suivant = servis.find(({ i }) => total(nombres.map((n, k) => (k === i ? n + 1 : n)), SERRE) <= place.hauteur);
    if (!suivant) break;
    nombres[suivant.i] = suivant.n + 1;
  }
  return {
    ...r,
    jours: r.jours.map(({ lignes, doubles }, i) => {
      const n = nombres[i] as number;
      return lignes.length <= n ? { lignes, doubles, reste: 0 } : { lignes: lignes.slice(0, n - 1), doubles, reste: lignes.slice(n - 1).flat().length };
    }),
  };
}
