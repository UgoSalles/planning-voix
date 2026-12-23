import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { JOURS, dateTitre, jourDuMois, jourSemaine, semaineDe, type DateISO } from '../planning/dates';
import { exceptionDe, gardesDu, habituel, plageEnClair, type Garde } from '../planning/planning';
import type { Planning } from '../planning/types';
import { Etiquette } from './Etiquette';
import { ESPACE_COLONNES, repartir } from './repartir';

type Props = { planning: Planning; ancre: DateISO; aujourdhui: DateISO; ouvrirJour: (d: DateISO) => void };

export const horaires = (g: Garde) => g.plages.map(plageEnClair).join(', ');

const COLONNE_DATE = 58;
const BORD = 10;
const POLICE = { prenom: 700, heures: 600 };
let crayon: CanvasRenderingContext2D | null = null;
function largeurTexte(texte: string, graisse: number, taille: number, police: string): number {
  crayon ??= document.createElement('canvas').getContext('2d');
  if (!crayon) return 0;
  crayon.font = `${graisse} ${taille}px ${police}`;
  return Math.ceil(crayon.measureText(texte).width);
}

export function Semaine({ planning, ancre, aujourdhui, ouvrirJour }: Props) {
  const cadre = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ largeur: 390, hauteur: 570, police: 'sans-serif' });
  useLayoutEffect(() => {
    const el = cadre.current;
    if (!el) return;
    const mesurer = () => setPlace({ largeur: el.clientWidth, hauteur: el.clientHeight, police: getComputedStyle(el).fontFamily });
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  const jours = useMemo(() => semaineDe(ancre)
    .map((date) => ({
      date,
      gardes: gardesDu(planning, date),
      enVacances: planning.enfants.filter((e) => exceptionDe(planning, e.id, date)?.motif && habituel(planning, e.id, date).length),
    }))
    // Le week-end n'apparaît que s'il y a une garde.
    .filter(({ date, gardes }) => jourSemaine(date) <= 5 || gardes.length > 0), [planning, ancre]);
  const { taille, places, premieres, prenoms, ecart } = useMemo(() => {
    const largeur = place.largeur - COLONNE_DATE - BORD;
    const etiquette = (g: Garde, t: number) => largeurTexte(g.enfant.prenom, POLICE.prenom, t, place.police) + 12;
    const heures = (g: Garde, t: number) => largeurTexte(horaires(g), POLICE.heures, t, place.police) + 7;
    const r = repartir(jours.map((j) => j.gardes), { largeur, hauteur: place.hauteur }, (g, t) => etiquette(g, t) + heures(g, t));
    // Un enfant par ligne : les heures s'alignent, si la place le permet.
    const seuls = r.jours.flatMap((j) => (j.colonnes === 1 ? j.lignes.flat() : []));
    const commune = Math.max(0, ...seuls.map((g) => etiquette(g, r.taille)));
    const aligne = seuls.every((g) => commune + heures(g, r.taille) <= largeur);
    // Deux par ligne : la seconde colonne s'aligne sur le plus large de la première, si la place le permet.
    const l = (g: Garde) => etiquette(g, r.taille) + heures(g, r.taille);
    const colonnes = r.jours.map((j) => {
      const paires = j.lignes.filter((x) => x.length === 2) as [Garde, Garde][];
      const premiere = Math.max(0, ...paires.map(([a]) => l(a)));
      return paires.every(([, b]) => premiere + ESPACE_COLONNES + l(b) <= largeur) ? premiere : 0;
    });
    const lignes = r.jours.reduce((s, j) => s + j.lignes.length, 0);
    return { taille: r.taille, places: r.jours, premieres: colonnes, prenoms: aligne ? commune : 0, ecart: Math.min(7, Math.floor(r.libre / 2 / Math.max(1, lignes))) };
  }, [jours, place]);

  return (
    <div className="semaine" ref={cadre} style={{ '--taille': `${taille}px`, '--ecart': `${ecart}px`, ...(prenoms && { '--prenoms': `${prenoms}px` }) } as React.CSSProperties}>
      {jours.map(({ date, gardes, enVacances }, i) => {
        const { lignes, reste, colonnes } = places[i] as (typeof places)[number];
        const estAujourdhui = date === aujourdhui;
        return (
          <button
            key={date} type="button" className={`jour${estAujourdhui ? ' jour-actuel' : ''}`} style={{ flexGrow: Math.max(2, lignes.length) }}
            onClick={() => ouvrirJour(date)}
            aria-label={`${dateTitre(date)}${estAujourdhui ? ', aujourd’hui' : ''} : ${gardes.map((g) => `${g.enfant.prenom} ${horaires(g)}`).join(', ') || 'personne'}`}
          >
            <span className="jour-date">
              <span className="jour-nom">{(JOURS[jourSemaine(date) - 1] as string).slice(0, 3)}.</span>
              <span className="jour-numero">{jourDuMois(date)}</span>
            </span>
            <span className="jour-gardes">
              {lignes.map((ligne, k) => (
                <span className={`ligne ligne-${colonnes}`} key={ligne[0]?.enfant.id ?? 'reste'}>
                  {ligne.map((g) => (
                    <span className="garde" key={g.enfant.id} style={ligne.length === 2 && g === ligne[0] ? { minWidth: premieres[i] } : undefined}>
                      <span className="garde-prenom"><Etiquette enfant={g.enfant} /></span>
                      <span className="garde-heures">{horaires(g)}</span>
                    </span>
                  ))}
                  {reste > 0 && k === lignes.length - 1 && <span className="garde-reste">+{reste}</span>}
                </span>
              ))}
              {gardes.length === 0 && <span className="personne">Personne{enVacances.length > 0 && ', vacances'}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
