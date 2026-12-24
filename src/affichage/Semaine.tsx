import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { JOURS, dateTitre, ferie, jourDuMois, jourSemaine, semaineDe, type DateISO } from '../planning/dates';
import { NOUNOU, aUnePhrase, enVacances, exceptionDe, gardesDu, habituel, plageEnClair, type Garde } from '../planning/planning';
import type { Planning } from '../planning/types';
import { Etiquette } from './Etiquette';
import { hauteurJour, nombreLignes, repartir } from './repartir';

type Props = { planning: Planning; ancre: DateISO; aujourdhui: DateISO; ouvrirJour: (d: DateISO) => void };

export const horaires = (g: Garde) => g.plages.map(plageEnClair).join(', ');

/** Avec une petite phrase, chaque passage a sa ligne : deux passages n'y tiendraient pas. */
const lignesDe = (g: Garde): Garde[] => (g.plages.length > 1 && g.plages.some(aUnePhrase) ? g.plages.map((p) => ({ ...g, plages: [p] })) : [g]);
const cle = (g: Garde) => `${g.enfant.id} ${horaires(g)}`;

/** Colonne de la date et marge de droite, comme dans style.css. */
const COLONNE_DATE = 50;
const BORD = 10;
/** Trait de couleur devant le prénom. */
const TRAIT = 10;
const POLICE = { prenom: 700, heures: 500 };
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
      nounouAbsente: enVacances(planning, date),
      absents: planning.enfants.filter((e) => exceptionDe(planning, e.id, date)?.motif && habituel(planning, e.id, date).length),
    }))
    // Le week-end n'apparaît que s'il y a une garde.
    .filter(({ date, gardes }) => jourSemaine(date) <= 5 || gardes.length > 0), [planning, ancre]);
  const { reglage, jours: places, prenom, heures, moities, defile } = useMemo(() => repartir(
    jours.map((j) => j.gardes.flatMap(lignesDe)), { largeur: place.largeur - COLONNE_DATE - BORD, hauteur: place.hauteur },
    (g, t) => ({
      prenom: largeurTexte(g.enfant.prenom, POLICE.prenom, t, place.police) + TRAIT,
      heures: g.plages.map((p) => largeurTexte(plageEnClair(p), POLICE.heures, t, place.police) + 1),
      phrase: g.plages.some(aUnePhrase),
    }),
  ), [jours, place]);
  const mesures = { '--taille': `${reglage.taille}px`, '--ligne': `${reglage.ligne}px`, '--prenom': `${prenom}px`, '--heures': `${heures}px` };

  return (
    <div className={`semaine${defile ? ' semaine-defile' : ''}`} ref={cadre} style={mesures as React.CSSProperties}>
      {jours.map(({ date, gardes, nounouAbsente, absents }, i) => {
        const jour = places[i] as (typeof places)[number];
        const { lignes, doubles, reste } = jour;
        const estAujourdhui = date === aujourdhui;
        return (
          <button
            key={date} type="button" className={`jour${estAujourdhui ? ' jour-actuel' : ''}${nounouAbsente ? ' jour-vacances' : ''}`} style={{ minHeight: hauteurJour(nombreLignes(jour), reglage) }}
            onClick={() => ouvrirJour(date)}
            aria-label={`${dateTitre(date)}${estAujourdhui ? ', aujourd’hui' : ''} : ${gardes.map((g) => `${g.enfant.prenom} ${horaires(g)}`).join(', ') || (nounouAbsente ? 'nounou en vacances' : ferie(date) ? 'jour férié' : 'personne')}`}
          >
            <span className="jour-date">
              <span className="jour-nom">{(JOURS[jourSemaine(date) - 1] as string).slice(0, 3)}.</span>
              <span className="jour-numero">{jourDuMois(date)}</span>
            </span>
            <span className="jour-gardes">
              {lignes.map((ligne, k) => (
                <span className={`ligne ligne-${moities}${ligne.some((g) => g.plages.some(aUnePhrase)) ? ' ligne-phrase' : ''}${doubles[k] ? ' ligne-haute' : ''}`} key={ligne[0] && cle(ligne[0])}>
                  {ligne.map((g) => (
                    <span className={`garde garde-${g.plages.some(aUnePhrase) ? 'phrase' : g.plages.length > 1 ? 'double' : 'simple'}`} key={cle(g)}>
                      <Etiquette enfant={g.enfant} />
                      {g.plages.map((p) => <span className="heures" key={p.debut}>{plageEnClair(p)}</span>)}
                    </span>
                  ))}
                </span>
              ))}
              {reste > 0 && <span className="garde-reste">+{reste}</span>}
              {nounouAbsente ? <span className="vacances">{NOUNOU} en vacances</span>
                : gardes.length === 0 && <span className="personne">{ferie(date) ? 'Jour férié' : 'Personne'}{absents.length > 0 && ', vacances'}</span>}
            </span>
          </button>
        );
      })}
    </div>
  );
}
