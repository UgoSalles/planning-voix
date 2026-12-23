import { useState } from 'react';
import { mettreAuPropre } from '../comprehension/texte';
import type { LigneRecap } from '../planning/recap';
import { Etiquette } from './Etiquette';
import type { Phase } from './useDialogue';

type Props = {
  phase: Phase; prenoms: string[]; preparation: number | null; modele?: string | undefined;
  choisir: (valeur: string) => void; valider: () => void; redire: () => void; fermer: () => void; ecrire: (texte: string) => void;
};

function Ligne({ ligne }: { ligne: LigneRecap }) {
  return (
    <li>
      <p className="recap-quand">{ligne.quand}</p>
      <p className="recap-quoi">
        {ligne.prenom !== undefined && ligne.couleur !== undefined && <Etiquette enfant={{ prenom: ligne.prenom, couleur: ligne.couleur }} />}
        {ligne.avant && <><s>{ligne.avant}</s><span className="recap-devient">devient</span></>}
        <strong>{ligne.apres}</strong>
      </p>
      {ligne.note && <p className="recap-note">{ligne.note}</p>}
    </li>
  );
}

function Secours({ ecrire }: { ecrire: (texte: string) => void }) {
  const [texte, setTexte] = useState('');
  return (
    <form className="secours" onSubmit={(e) => { e.preventDefault(); if (texte.trim()) ecrire(texte.trim()); }}>
      <label htmlFor="secours">En attendant, écris ta phrase ici :</label>
      <input id="secours" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Demain Léo part à 16h" autoComplete="off" enterKeyHint="send" />
      <button type="submit" className="bouton bouton-plein">Envoyer</button>
    </form>
  );
}

export function Panneau({ phase, prenoms, preparation, modele, choisir, valider, redire, fermer, ecrire }: Props) {
  if (phase.nom === 'repos') return null;
  const propre = (texte: string) => mettreAuPropre(texte, prenoms);
  const danger = phase.nom === 'recap' && phase.lignes.some((l) => l.danger);
  const question = phase.nom === 'question' ? phase.question : 'attente' in phase ? phase.attente?.question : undefined;

  return (
    <div className="panneau" role="dialog" aria-live="polite">
      {phase.nom !== 'recap' && <button type="button" className="fermer" onClick={fermer} aria-label="Fermer">×</button>}

      {(phase.nom === 'ecoute' || phase.nom === 'analyse') && (
        <>
          <p className="panneau-etat">{phase.nom === 'analyse' ? 'J’analyse' : 'J’écoute'}{preparation !== null && ` (le micro se prépare : ${preparation} %)`}</p>
          {question && <p className="panneau-question">{question.texte}</p>}
          {modele && !question && phase.nom === 'ecoute' && <p className="rappel">Dis : « {modele} »</p>}
          <p className={`entendu${phase.texte ? '' : ' entendu-vide'}`}>
            {phase.texte ? propre(phase.texte) : phase.nom === 'analyse' ? 'Un instant…' : phase.capte ? 'Parle, je t’écoute.' : 'J’ouvre le micro…'}
          </p>
        </>
      )}

      {phase.nom === 'question' && (
        <>
          <p className="rappel">« {propre(phase.phrase)} »</p>
          {phase.alerte && <p className="alerte">{propre(phase.alerte)}</p>}
          <p className="panneau-question">{phase.question.texte}</p>
          <div className="choix">
            {phase.question.choix.map((c) => <button key={c.valeur} type="button" className="bouton" onClick={() => choisir(c.valeur)}>{c.libelle}</button>)}
          </div>
          <p className="aide">{phase.question.choix.length ? 'Touche une réponse, ou dis-la au micro.' : 'Réponds au micro.'}</p>
        </>
      )}

      {phase.nom === 'recap' && (
        <>
          <p className="rappel">« {propre(phase.phrase)} »</p>
          <ul className="recap">{phase.lignes.map((l, i) => <Ligne key={i} ligne={l} />)}</ul>
          {phase.notes.map((n) => <p className="alerte" key={n}>{n}</p>)}
          <div className="actions">
            <button type="button" className="bouton" onClick={redire}>Redire</button>
            <button type="button" className={`bouton ${danger ? 'bouton-danger' : 'bouton-plein'}`} onClick={valider}>{danger ? 'Supprimer' : 'Valider'}</button>
          </div>
          <button type="button" className="abandon" onClick={fermer}>Ne rien changer</button>
        </>
      )}

      {phase.nom === 'erreur' && (
        <>
          <p className="panneau-question">{phase.message}</p>
          {phase.entendu && <p className="rappel">J’ai entendu : « {propre(phase.entendu)} »</p>}
          {phase.secours && <Secours ecrire={ecrire} />}
          <button type="button" className={`bouton ${phase.secours ? '' : 'bouton-plein'}`} onClick={redire}>Réessayer</button>
        </>
      )}
    </div>
  );
}
