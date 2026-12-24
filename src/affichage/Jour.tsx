import { enumerer, ferie, type DateISO } from '../planning/dates';
import { NOUNOU, aUnePhrase, affluence, enVacances, exceptionDe, gardesDu, habituel, heureEnClair, placeDebut, placeFin, plageEnClair, plagesDu, plagesEnClair } from '../planning/planning';
import type { Planning } from '../planning/types';
import { Etiquette } from './Etiquette';
import { couleur } from './couleurs';

export function Jour({ planning, date }: { planning: Planning; date: DateISO }) {
  if (enVacances(planning, date)) return <div className="detail"><p className="detail-vide vacances">{NOUNOU} en vacances</p></div>;
  const gardes = gardesDu(planning, date);
  const remarques = planning.enfants.flatMap((enfant) => {
    const exception = exceptionDe(planning, enfant.id, date);
    if (!exception) return [];
    const avant = habituel(planning, enfant.id, date);
    const absent = !plagesDu(planning, enfant.id, date).length;
    if (absent && !avant.length) return [];
    const texte = exception.motif ? 'en vacances'
      : absent ? `ne vient pas (d’habitude ${plagesEnClair(avant)})`
        : avant.length ? `d’habitude ${plagesEnClair(avant)}` : 'ne vient pas d’habitude ce jour-là';
    return [{ enfant, texte }];
  });

  const debut = Math.min(8 * 60, ...gardes.flatMap((g) => g.plages.map((p) => Math.floor(placeDebut(p) / 60) * 60)));
  const fin = Math.max(18 * 60, ...gardes.flatMap((g) => g.plages.map((p) => Math.ceil(placeFin(p) / 60) * 60)));
  const place = (m: number) => `${((m - debut) / (fin - debut)) * 100}%`;
  const pas = fin - debut > 12 * 60 ? 180 : 120;
  const reperes = Array.from({ length: Math.floor((fin - debut) / pas) + 1 }, (_, i) => debut + i * pas);
  const mouvements = gardes
    .flatMap((g) => g.plages.flatMap((p) => [
      { m: p.debut, place: placeDebut(p), arrive: true, enfant: g.enfant },
      { m: p.fin, place: placeFin(p), arrive: false, enfant: g.enfant },
    ]))
    .sort((a, b) => a.place - b.place || Number(a.arrive) - Number(b.arrive));
  const { nombre, quand } = affluence(gardes);
  const avecPhrase = gardes.some((g) => g.plages.some(aUnePhrase));

  const notes = remarques.length > 0 && (
        <section>
          <h2>Remarques</h2>
          <ul className="remarques">{remarques.map(({ enfant, texte }) => <li key={enfant.id}><Etiquette enfant={enfant} /> {texte}</li>)}</ul>
        </section>
      );

  return (
    <div className="detail">
      {gardes.length === 0 ? <><p className="detail-vide">{ferie(date) ? `Jour férié : ${ferie(date)}` : 'Personne ce jour-là'}</p>{notes}</> : (
        <>
          <section className="frise" aria-label="Frise de la journée">
            <div className="frise-heures" aria-hidden="true">
              {reperes.map((m) => <span key={m} style={{ left: place(m) }}>{heureEnClair(m)}</span>)}
            </div>
            <div className="frise-lignes">
              {reperes.map((m) => <span key={m} className="frise-trait" style={{ left: place(m) }} />)}
              {gardes.map((g) => (
                <div className="frise-enfant" key={g.enfant.id}>
                  <div className="frise-tete"><Etiquette enfant={g.enfant} />{g.plages.map((p) => <span className="garde-heures" key={p.debut}>{plageEnClair(p)}</span>)}</div>
                  <div className="frise-piste">
                    {g.plages.map((p) => (
                      <span
                        key={p.debut} className={`frise-barre${typeof p.debut === 'string' ? ' debut-flou' : ''}${typeof p.fin === 'string' ? ' fin-floue' : ''}`}
                        style={{ left: place(placeDebut(p)), width: `${((placeFin(p) - placeDebut(p)) / (fin - debut)) * 100}%`, backgroundColor: couleur(g.enfant.couleur) }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
          <p className="affluence">
            {avecPhrase ? <><strong>Environ {nombre} enfant{nombre > 1 ? 's' : ''} en même temps</strong> au plus : certaines heures ne sont pas précises.</> : nombre > 1
              ? <><strong>{nombre} enfants en même temps</strong> au plus, {enumerer(quand.map((p) => `de ${heureEnClair(p.debut)} à ${heureEnClair(p.fin)}`))}.</>
              : <strong>Jamais plus d’un enfant à la fois.</strong>}
          </p>
          {notes}
          <section>
            <h2>Arrivées et départs</h2>
            <ol className="mouvements">
              {mouvements.map(({ m, arrive, enfant }) => (
                <li key={`${m}-${enfant.id}-${arrive}`}><span className="mouvement-heure">{heureEnClair(m)}</span><Etiquette enfant={enfant} />{arrive ? 'arrive' : 'part'}</li>
              ))}
            </ol>
          </section>
        </>
      )}
    </div>
  );
}
