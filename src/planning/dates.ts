// Dates sous forme « 2027-01-13 », calculées en temps universel pour ignorer les changements d'heure.

export type DateISO = string;

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'] as const;
export const MOIS = [
  'janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
] as const;

const enDate = (iso: DateISO) => new Date(`${iso}T00:00:00Z`);
const enIso = (d: Date): DateISO => d.toISOString().slice(0, 10);

/** La date du jour à Paris, même si le téléphone est réglé sur un autre fuseau. */
export function aujourdhuiParis(maintenant = new Date()): DateISO {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(maintenant);
}

export const annee = (iso: DateISO) => Number(iso.slice(0, 4));
/** De 1 à 12. */
export const mois = (iso: DateISO) => Number(iso.slice(5, 7));
export const jourDuMois = (iso: DateISO) => Number(iso.slice(8, 10));
/** De 1 (lundi) à 7 (dimanche). */
export const jourSemaine = (iso: DateISO) => enDate(iso).getUTCDay() || 7;

export function ajouterJours(iso: DateISO, n: number): DateISO {
  const d = enDate(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return enIso(d);
}

export const lundiDe = (iso: DateISO) => ajouterJours(iso, 1 - jourSemaine(iso));
export const semaineDe = (iso: DateISO) => suite(lundiDe(iso), 7);
export const suite = (debut: DateISO, n: number) => Array.from({ length: n }, (_, i) => ajouterJours(debut, i));

export function intervalle(debut: DateISO, fin: DateISO): DateISO[] {
  const dates: DateISO[] = [];
  for (let d = debut; d <= fin && dates.length < 400; d = ajouterJours(d, 1)) dates.push(d);
  return dates;
}

/** Rend null si la date n'existe pas (30 février). Le mois peut dépasser 12 : 13 = janvier suivant. */
export function creerDate(a: number, m: number, j: number): DateISO | null {
  const d = new Date(Date.UTC(a, m - 1, j));
  return d.getUTCDate() === j ? enIso(d) : null;
}

export function ajouterMois(iso: DateISO, n: number): DateISO {
  return creerDate(annee(iso), mois(iso) + n, 1) as DateISO;
}

const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const nomJour = (iso: DateISO) => JOURS[jourSemaine(iso) - 1] as string;
export const nomMois = (iso: DateISO) => MOIS[mois(iso) - 1] as string;
const numero = (iso: DateISO) => (jourDuMois(iso) === 1 ? '1er' : String(jourDuMois(iso)));

/** « mercredi 13 janvier », avec l'année si elle diffère de celle de référence. */
export function dateEnClair(iso: DateISO, reference?: DateISO): string {
  const an = reference && annee(iso) !== annee(reference) && Math.abs(annee(iso) - annee(reference)) > 0
    ? ` ${annee(iso)}` : '';
  return `${nomJour(iso)} ${numero(iso)} ${nomMois(iso)}${an}`;
}
export const dateTitre = (iso: DateISO, reference?: DateISO) => majuscule(dateEnClair(iso, reference));
export const moisTitre = (iso: DateISO) => majuscule(`${nomMois(iso)} ${annee(iso)}`);

export function periodeEnClair(debut: DateISO, fin: DateISO, reference?: DateISO): string {
  return debut === fin ? dateTitre(debut, reference) : `Du ${dateEnClair(debut, reference)} au ${dateEnClair(fin, reference)}`;
}

/** « lundi, mardi et jeudi » */
export function enumerer(mots: string[]): string {
  return mots.length < 2 ? (mots[0] ?? '') : `${mots.slice(0, -1).join(', ')} et ${mots.at(-1)}`;
}

/** Le dimanche de Pâques (calcul de Meeus). */
function paques(a: number): DateISO {
  const siecle = Math.floor(a / 100);
  const reste = a % 100;
  const g = a % 19;
  const h = (19 * g + siecle - Math.floor(siecle / 4) - Math.floor((siecle - Math.floor((siecle + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (siecle % 4) + 2 * Math.floor(reste / 4) - h - (reste % 4)) % 7;
  const m = Math.floor((g + 11 * h + 22 * l) / 451);
  const total = h + l - 7 * m + 114;
  return creerDate(a, Math.floor(total / 31), (total % 31) + 1) as DateISO;
}

const FERIES_FIXES: Record<string, string> = {
  '01-01': 'Jour de l’an', '05-01': 'Fête du Travail', '05-08': 'Victoire 1945', '07-14': 'Fête nationale',
  '08-15': 'Assomption', '11-01': 'Toussaint', '11-11': 'Armistice', '12-25': 'Noël',
};
const FERIES_MOBILES: Record<number, string> = { 1: 'Lundi de Pâques', 39: 'Ascension', 50: 'Lundi de Pentecôte' };
const feriesMobiles = new Map<number, Record<DateISO, string>>();

/** Le nom du jour férié (France métropolitaine, hors Alsace-Moselle), ou rien. */
export function ferie(iso: DateISO): string | undefined {
  const fixe = FERIES_FIXES[iso.slice(5)];
  if (fixe) return fixe;
  const a = annee(iso);
  let mobiles = feriesMobiles.get(a);
  if (!mobiles) {
    mobiles = Object.fromEntries(Object.entries(FERIES_MOBILES).map(([n, nom]) => [ajouterJours(paques(a), Number(n)), nom]));
    feriesMobiles.set(a, mobiles);
  }
  return mobiles[iso];
}
/** Du lundi au vendredi, hors jours fériés. */
export const estOuvre = (iso: DateISO) => jourSemaine(iso) <= 5 && !ferie(iso);
