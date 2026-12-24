import { ETAPES } from './tuto';

/** Premier écran, et dernier : une chose à lire, un bouton. */
export function AccueilTuto({ preparation, commencer, plusTard }: { preparation: number | null; commencer: () => void; plusTard: () => void }) {
  return (
    <div className="tuto-page" role="dialog" aria-label="Bienvenue">
      <h1>Ton planning se change en parlant</h1>
      <p>On essaie ensemble, en une minute, avec un enfant inventé. Rien de cet essai ne sera gardé.</p>
      {preparation !== null && <p className="aide">Le micro se prépare : {preparation} %. Ça n’arrive qu’une fois.</p>}
      <div className="tuto-boutons">
        <button type="button" className="bouton bouton-plein" onClick={commencer}>Essayer</button>
        <button type="button" className="abandon" onClick={plusTard}>Plus tard</button>
      </div>
    </div>
  );
}

export function FinTuto({ terminer }: { terminer: () => void }) {
  return (
    <div className="tuto-page" role="dialog" aria-label="Fin de l’essai">
      <h1>C’est tout, tu sais t’en servir</h1>
      <p>Tu peux aussi dire :</p>
      <ul className="tuto-phrases">
        <li>« Emma ne vient pas vendredi »</li>
        <li>« Je suis en vacances du 8 au 19 février »</li>
        <li>« Jeudi, Tom de 7h30 à 8h30 et de 16h30 à 18h30 »</li>
        <li>« Supprime Tom »</li>
      </ul>
      <p>Glisse à gauche ou à droite pour changer de semaine. Pour revoir cet essai, touche ⋯ en haut à droite.</p>
      <div className="tuto-boutons"><button type="button" className="bouton bouton-plein" onClick={terminer}>Ouvrir mon planning</button></div>
    </div>
  );
}

type Props = { numero: number; preparation: number | null; passer: () => void; quitter: () => void };
export function CarteTuto({ numero, preparation, passer, quitter }: Props) {
  const etape = ETAPES[numero];
  if (!etape) return null;
  return (
    <section className="tuto-carte" aria-live="polite">
      <p className="tuto-compte">Essai, étape {numero + 1} sur {ETAPES.length}</p>
      <h2>{etape.titre}</h2>
      {etape.phrase
        ? <p>Appuie sur le micro et dis :<strong className="tuto-phrase">« {etape.phrase} »</strong></p>
        : <p>{etape.consigne}</p>}
      {etape.phrase && preparation !== null && <p className="aide">Le micro se prépare : {preparation} %.</p>}
      <div className="tuto-liens">
        <button type="button" onClick={quitter}>Quitter l’essai</button>
        <button type="button" onClick={passer}>Passer</button>
      </div>
    </section>
  );
}
