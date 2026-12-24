import { ajouterJours, dateTitre, ferie, jourDuMois, lundiDe, mois, suite, ajouterMois, type DateISO } from '../planning/dates';
import { NOUNOU, enVacances, gardesDu } from '../planning/planning';
import type { Planning } from '../planning/types';
import { Etiquette } from './Etiquette';
import { couleur } from './couleurs';

type Props = { planning: Planning; ancre: DateISO; aujourdhui: DateISO; ouvrirJour: (d: DateISO) => void };
const PASTILLES = 9; // trois lignes de trois

export function Mois({ planning, ancre, aujourdhui, ouvrirJour }: Props) {
  const premier = ajouterMois(ancre, 0);
  const debut = lundiDe(premier);
  const fin = ajouterJours(ajouterMois(ancre, 1), -1);
  const semaines = Math.ceil((suite(debut, 42).indexOf(fin) + 1) / 7);
  const jours = suite(debut, semaines * 7).map((date) => ({ date, gardes: gardesDu(planning, date), vacances: enVacances(planning, date) }));
  const presents = planning.enfants.filter((e) => jours.some((j) => mois(j.date) === mois(ancre) && j.gardes.some((g) => g.enfant.id === e.id)));
  const aDesVacances = jours.some((j) => j.vacances && mois(j.date) === mois(ancre));

  return (
    <div className="mois">
      <div className="mois-entete" aria-hidden="true">{['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map((j) => <span key={j}>{j}</span>)}</div>
      <div className="mois-grille">
        {jours.map(({ date, gardes, vacances }) => (mois(date) === mois(ancre) ? (
          <button
            key={date} type="button" className={`case${date === aujourdhui ? ' case-actuelle' : ''}${vacances ? ' case-vacances' : ''}`} onClick={() => ouvrirJour(date)}
            aria-label={`${dateTitre(date)} : ${gardes.map((g) => g.enfant.prenom).join(', ') || (vacances ? 'nounou en vacances' : ferie(date) ? 'jour férié' : 'personne')}`}
          >
            <span className="case-numero">{jourDuMois(date)}</span>
            <span className={`pastilles${gardes.length > 4 ? ' pastilles-serrees' : ''}`}>
              {gardes.slice(0, gardes.length > PASTILLES ? PASTILLES - 1 : PASTILLES).map((g) => (
                <span key={g.enfant.id} className="pastille" style={{ backgroundColor: couleur(g.enfant.couleur) }}>{g.enfant.prenom.charAt(0)}</span>
              ))}
              {gardes.length > PASTILLES && <span className="pastille-reste">+{gardes.length - PASTILLES + 1}</span>}
            </span>
          </button>
        ) : <span key={date} className="case case-vide" />))}
      </div>
      <div className="legende">
        {presents.map((e) => <Etiquette key={e.id} enfant={e} />)}
        {aDesVacances && <span className="vacances legende-vacances">{NOUNOU} en vacances</span>}
        {presents.length === 0 && !aDesVacances && <span className="personne">Personne ce mois-ci</span>}
      </div>
    </div>
  );
}
