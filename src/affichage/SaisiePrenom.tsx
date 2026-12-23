import { useState } from 'react';
import { enPrenom } from '../comprehension/commandes';
import { sansAccent } from '../comprehension/texte';

/** « jules » devient « Jules », « marie lou » devient « Marie-Lou ». Rend une chaîne vide si ce n'est pas un prénom. */
export function nettoyerPrenom(saisi: string): string {
  const propre = saisi.normalize('NFC').trim().replace(/[\s-]+/g, '-').replace(/^-|-$/g, '');
  return /^\p{L}+(?:-\p{L}+){0,2}$/u.test(propre) && propre.length <= 20 ? enPrenom(propre) : '';
}

type Props = { titre: string; initial: string; autres: string[]; bouton: string; valider: (prenom: string) => void; fermer: () => void };

/** Le champ est en haut de l'écran : le clavier de l'iPhone ne le cache jamais. */
export function SaisiePrenom({ titre, initial, autres, bouton, valider, fermer }: Props) {
  const [saisi, setSaisi] = useState(initial);
  const [erreur, setErreur] = useState('');
  const envoyer = () => {
    const prenom = nettoyerPrenom(saisi);
    if (!prenom) setErreur('Écris seulement un prénom, avec des lettres.');
    else if (autres.some((a) => sansAccent(a) === sansAccent(prenom))) setErreur(`Il y a déjà un enfant qui s’appelle ${prenom}.`);
    else valider(prenom);
  };
  return (
    <form className="page saisie" role="dialog" aria-label={titre} onSubmit={(e) => { e.preventDefault(); envoyer(); }}>
      <label htmlFor="prenom">{titre}</label>
      <input
        id="prenom" className="champ" value={saisi} autoFocus autoComplete="off" autoCorrect="off" autoCapitalize="words" spellCheck={false}
        enterKeyHint="done" onChange={(e) => { setSaisi(e.target.value); setErreur(''); }} onFocus={(e) => e.target.select()}
      />
      {erreur && <p className="alerte" role="alert">{erreur}</p>}
      <div className="actions">
        <button type="button" className="bouton" onClick={fermer}>Retour</button>
        <button type="submit" className="bouton bouton-plein">{bouton}</button>
      </div>
    </form>
  );
}
