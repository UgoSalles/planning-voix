// Le planning reste sur le téléphone, dans IndexedDB. Un seul document, avec sa version.

import type { DateISO } from './dates';
import { VERSION, type Moment, type Planning } from './types';

/** Une modification validée : ce qu'il y avait avant, pour pouvoir y revenir. */
export type Etape = { avant: Planning; resume: string };

export type Etat = {
  planning: Planning;
  historique: Etape[];
  /** Dernière sauvegarde exportée, et date avant laquelle ne plus la rappeler. */
  sauvegardeLe?: DateISO;
  rappelLe?: DateISO;
};

const HISTORIQUE_MAX = 20;
const BASE = 'planning-voix';
const MAGASIN = 'etat';
const CLE = 'courant';

const estObjet = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const estDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const estMoment = (v: unknown): v is Moment => Number.isInteger(v) || (typeof v === 'string' && v.trim() !== '');
const sontPlages = (v: unknown) =>
  Array.isArray(v) && v.every((p) => estObjet(p) && estMoment(p.debut) && estMoment(p.fin)
    && (typeof p.debut === 'string' || typeof p.fin === 'string' || p.debut < p.fin));

export class DonneesIllisibles extends Error {}

/** Passages d'une version à la suivante. Ne jamais modifier un passage déjà publié : en ajouter un. */
const MIGRATIONS: Record<number, (ancien: Record<string, unknown>) => Record<string, unknown>> = {
  // Une arrivée ou un départ peut être une petite phrase. Les heures déjà enregistrées ne changent pas.
  1: (ancien) => ({ ...ancien, version: 2 }),
  // Vacances de la nounou.
  2: (ancien) => ({ ...ancien, version: 3, vacances: [] }),
};

/** Amène un planning enregistré à la version actuelle, et refuse ce qui est abîmé plutôt que de le perdre. */
export function migrer(brut: unknown): Planning {
  if (!estObjet(brut) || typeof brut.version !== 'number') throw new DonneesIllisibles('Ce n’est pas un planning.');
  let p = brut;
  while ((p.version as number) < VERSION) {
    const passage = MIGRATIONS[p.version as number];
    if (!passage) throw new DonneesIllisibles('Ce planning vient d’une version inconnue.');
    p = passage(p);
  }
  if (p.version !== VERSION) throw new DonneesIllisibles('Ce planning vient d’une version plus récente de l’appli.');
  const { enfants, habitudes, exceptions, vacances } = p;
  const correct =
    Array.isArray(enfants) && enfants.every((e) => estObjet(e) && typeof e.id === 'string' && typeof e.prenom === 'string' && Number.isInteger(e.couleur))
    && Array.isArray(habitudes) && habitudes.every((h) => estObjet(h) && typeof h.enfantId === 'string' && Number.isInteger(h.jour) && estDate(h.depuis) && sontPlages(h.plages))
    && Array.isArray(vacances) && vacances.every(estDate)
    && estObjet(exceptions) && Object.entries(exceptions).every(([d, jour]) => estDate(d) && estObjet(jour) && Object.values(jour).every((x) => estObjet(x) && sontPlages(x.plages)));
  if (!correct) throw new DonneesIllisibles('Ce planning est abîmé.');
  return p as unknown as Planning;
}

export const ajouterEtape = (historique: Etape[], etape: Etape) => [...historique, etape].slice(-HISTORIQUE_MAX);

function ouvrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const demande = indexedDB.open(BASE, 1);
    demande.onupgradeneeded = () => demande.result.createObjectStore(MAGASIN);
    demande.onsuccess = () => resolve(demande.result);
    demande.onerror = () => reject(demande.error);
    demande.onblocked = () => reject(new Error('Base occupée'));
  });
}

async function transaction<T>(mode: IDBTransactionMode, faire: (m: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const base = await ouvrir();
  try {
    return await new Promise<T>((resolve, reject) => {
      const t = base.transaction(MAGASIN, mode);
      const demande = faire(t.objectStore(MAGASIN));
      t.oncomplete = () => resolve(demande.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    base.close();
  }
}

/** Rend null la première fois. */
export async function charger(): Promise<Etat | null> {
  const brut: unknown = await transaction('readonly', (m) => m.get(CLE));
  if (brut === undefined) return null;
  if (!estObjet(brut)) throw new DonneesIllisibles('Ce planning est abîmé.');
  const historique = (Array.isArray(brut.historique) ? brut.historique : []).flatMap((e): Etape[] => {
    try { return [{ avant: migrer(e.avant), resume: String(e.resume) }]; } catch { return []; }
  });
  return {
    planning: migrer(brut.planning),
    historique,
    ...(estDate(brut.sauvegardeLe) && { sauvegardeLe: brut.sauvegardeLe }),
    ...(estDate(brut.rappelLe) && { rappelLe: brut.rappelLe }),
  };
}

export const enregistrer = (etat: Etat) => transaction('readwrite', (m) => m.put(etat, CLE));

/** Demande au téléphone de ne pas effacer les données tout seul. */
export async function proteger(): Promise<boolean> {
  try { return (await navigator.storage?.persisted?.()) || (await navigator.storage?.persist?.()) || false; } catch { return false; }
}

const FORMAT = 'planning-voix';
export const versSauvegarde = (planning: Planning, date: DateISO) => JSON.stringify({ format: FORMAT, date, planning }, null, 1);

export function depuisSauvegarde(texte: string): { planning: Planning; date: DateISO } {
  let brut: unknown;
  try { brut = JSON.parse(texte); } catch { throw new DonneesIllisibles('Ce fichier n’est pas une sauvegarde du planning.'); }
  if (!estObjet(brut) || brut.format !== FORMAT || !estDate(brut.date)) throw new DonneesIllisibles('Ce fichier n’est pas une sauvegarde du planning.');
  return { planning: migrer(brut.planning), date: brut.date };
}
