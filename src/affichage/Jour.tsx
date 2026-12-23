import { enumerer, type DateISO } from '../planning/dates';
import { affluence, exceptionDe, gardesDu, habituel, heureEnClair, plagesDu, plagesEnClair } from '../planning/planning';
import type { Planning } from '../planning/types';
import { Etiquette } from './Etiquette';
import { horaires } from './Semaine';
import { couleur } from './couleurs';

export function Jour({ planning, date }: { planning: Planning; date: DateISO }) {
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

  const debut = Math.min(8 * 60, ...gardes.flatMap((g) => g.plages.map((p) => Math.floor(p.debut / 60) * 60)));
  const fin = Math.max(18 * 60, ...gardes.flatMap((g) => g.plages.map((p) => Math.ceil(p.fin / 60) * 60)));
  const place = (m: number) => `${((m - debut) / (fin - debut)) * 100}%`;
  const pas = fin - debut > 12 * 60 ? 180 : 120;
  const reperes = Array.from({ length: Math.floor((fin - debut) / pas) + 1 }, (_, i) => debut + i * pas);
  const mouvements = gardes
    .flatMap((g) => g.plages.flatMap((p) => [{ m: p.debut, arrive: true, enfant: g.enfant }, { m: p.fin, arrive: false, enfant: g.enfant }]))
    .sort((a, b) => a.m - b.m || Number(a.arrive) - Number(b.arrive));
  const { nombre, quand } = affluence(gardes);

  const notes = remarques.length > 0 && (
        <section>
          <h2>Remarques</h2>
          <ul className="remarques">{remarques.map(({ enfant, texte }) => <li key={enfant.id}><Etiquette enfant={enfant} /> {texte}</li>)}</ul>
        </section>
      );

  return (
    <div className="detail">
      {gardes.length === 0 ? <><p className="detail-vide">Personne ce jour-là</p>{notes}</> : (
        <>
          <section className="frise" aria-label="Frise de la journée">
            <div className="frise-heures" aria-hidden="true">
              {reperes.map((m) => <span key={m} style={{ left: place(m) }}>{heureEnClair(m)}</span>)}
            </div>
            <div className="frise-lignes">
              {reperes.map((m) => <span key={m} className="frise-trait" style={{ left: place(m) }} />)}
              {gardes.map((g) => (
                <div className="frise-enfant" key={g.enfant.id}>
                  <div className="frise-tete"><Etiquette enfant={g.enfant} /><span className="garde-heures">{horaires(g)}</span></div>
                  <div className="frise-piste">
                    {g.plages.map((p) => (
                      <span key={p.debut} className="frise-barre" style={{ left: place(p.debut), width: `${((p.fin - p.debut) / (fin - debut)) * 100}%`, backgroundColor: couleur(g.enfant.couleur) }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
          <p className="affluence">
            {nombre > 1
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
