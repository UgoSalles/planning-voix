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
