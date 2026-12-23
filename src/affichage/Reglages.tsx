import { useRef, useState } from 'react';
import { dateEnClair, dateTitre, type DateISO } from '../planning/dates';
import { depuisSauvegarde, versSauvegarde } from '../planning/stockage';
import type { Enfant, Planning } from '../planning/types';
import { Etiquette } from './Etiquette';
import { SaisiePrenom } from './SaisiePrenom';
import { THEMES, appliquerTheme, lireTheme } from './theme';

type Props = {
  planning: Planning; aujourdhui: DateISO; sauvegardeLe: DateISO | undefined; protege: boolean | null;
  sauvegarde: () => void; remplacer: (planning: Planning, date: DateISO) => void; fermer: () => void; revoirTuto: () => void;
  ecrirePrenom: (prenom: string, enfantId?: string) => void;
  derniere: string | undefined; annuler: () => void;
};

/** Ouvre la feuille de partage de l'iPhone, ou télécharge le fichier ailleurs. Rend faux si la personne renonce. */
export async function exporter(planning: Planning, aujourdhui: DateISO): Promise<boolean> {
  const fichier = new File([versSauvegarde(planning, aujourdhui)], `planning-${aujourdhui}.json`, { type: 'application/json' });
  if (navigator.canShare?.({ files: [fichier] })) {
    try { await navigator.share({ files: [fichier] }); return true; } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(fichier);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = fichier.name;
  lien.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return true;
}

export function Reglages({ planning, aujourdhui, sauvegardeLe, protege, sauvegarde, remplacer, fermer, revoirTuto, ecrirePrenom, derniere, annuler }: Props) {
  const entree = useRef<HTMLInputElement>(null);
  const [aReprendre, setAReprendre] = useState<{ planning: Planning; date: DateISO } | null>(null);
  const [theme, setTheme] = useState(lireTheme);
  const [saisie, setSaisie] = useState<Enfant | 'nouveau' | null>(null);
  const [erreur, setErreur] = useState('');

  const lireFichier = async (fichier: File | undefined) => {
    if (!fichier) return;
    try { setAReprendre(depuisSauvegarde(await fichier.text())); setErreur(''); } catch (e) {
      setErreur(e instanceof Error ? e.message : 'Fichier illisible.');
    }
  };

  return (
    <div className="reglages" role="dialog" aria-label="Réglages">
      <header className="barre-haut"><h1>Réglages</h1><button type="button" className="rond" onClick={fermer} aria-label="Fermer">×</button></header>
      <div className="reglages-corps">
        {aReprendre ? (
          <section>
            <h2>Reprendre la sauvegarde du {dateEnClair(aReprendre.date, aujourdhui)} ?</h2>
            <p>Elle remplace tout le planning actuel. Elle contient :</p>
            <p className="legende">{aReprendre.planning.enfants.map((e) => <Etiquette key={e.id} enfant={e} />)}</p>
            <div className="actions">
              <button type="button" className="bouton" onClick={() => setAReprendre(null)}>Non</button>
              <button type="button" className="bouton bouton-plein" onClick={() => remplacer(aReprendre.planning, aReprendre.date)}>Remplacer</button>
            </div>
          </section>
        ) : (
          <>
            {derniere && (
              <section>
                <h2>Dernière modification</h2>
                <p>{derniere}</p>
                <button type="button" className="bouton" onClick={() => { annuler(); fermer(); }}>Annuler cette modification</button>
              </section>
            )}
            <section>
              <h2 id="theme">Thème</h2>
              <div className="themes" role="radiogroup" aria-labelledby="theme">
                {THEMES.map(([valeur, nom]) => (
                  <button key={valeur} type="button" role="radio" aria-checked={theme === valeur} onClick={() => { setTheme(valeur); appliquerTheme(valeur); }}>{nom}</button>
                ))}
              </div>
              <p className="aide">Auto suit le réglage clair ou sombre de l’iPhone.</p>
            </section>
            <section>
              <h2>Sauvegarde</h2>
              <p>{sauvegardeLe ? `Dernière sauvegarde : ${dateTitre(sauvegardeLe, aujourdhui)}.` : 'Aucune sauvegarde pour l’instant.'}</p>
              <button type="button" className="bouton bouton-plein" onClick={async () => { if (await exporter(planning, aujourdhui)) sauvegarde(); }}>Sauvegarder le planning</button>
              <p className="aide">Choisis « Enregistrer dans Fichiers » ou envoie-le-toi. Le fichier contient les prénoms et les horaires.</p>
              <button type="button" className="bouton" onClick={() => entree.current?.click()}>Reprendre une sauvegarde</button>
              <input ref={entree} type="file" accept="application/json,.json" hidden onChange={(e) => { void lireFichier(e.target.files?.[0]); e.target.value = ''; }} />
              {erreur && <p className="alerte">{erreur}</p>}
            </section>
            <section>
              <h2>Enfants</h2>
              <ul className="enfants">
                {planning.enfants.map((e) => (
                  <li key={e.id}><Etiquette enfant={e} /><button type="button" onClick={() => setSaisie(e)} aria-label={`Corriger le prénom ${e.prenom}`}>Corriger</button></li>
                ))}
              </ul>
              <button type="button" className="bouton" onClick={() => setSaisie('nouveau')}>Ajouter un enfant</button>
              <p className="aide">Pour ses horaires, dis par exemple « Léo vient tous les lundis de 8h à 17h ». Pour l’enlever, dis « Supprime Léo ».</p>
            </section>
            <section>
              <h2>Prise en main</h2>
              <button type="button" className="bouton" onClick={revoirTuto}>Refaire l’essai guidé</button>
              <p className="aide">Il ne touche pas à ton planning.</p>
            </section>
            <section>
              <h2>Vie privée</h2>
              <p className="aide">La voix et le planning restent sur ce téléphone. Rien n’est envoyé, ni à Apple ni ailleurs.{protege === false && ' Le téléphone peut effacer le planning s’il manque de place : fais une sauvegarde de temps en temps.'}</p>
            </section>
          </>
        )}
      </div>
      {saisie && (
        <SaisiePrenom
          titre={saisie === 'nouveau' ? 'Prénom de l’enfant' : 'Comment s’écrit son prénom ?'} initial={saisie === 'nouveau' ? '' : saisie.prenom}
          bouton={saisie === 'nouveau' ? 'Ajouter' : 'Corriger'} fermer={() => setSaisie(null)}
          autres={planning.enfants.filter((e) => e !== saisie).map((e) => e.prenom)}
          valider={(prenom) => { ecrirePrenom(prenom, saisie === 'nouveau' ? undefined : saisie.id); setSaisie(null); }}
        />
      )}
    </div>
  );
}
