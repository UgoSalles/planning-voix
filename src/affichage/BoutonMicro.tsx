import type { EtatMoteur } from '../ecoute/types';
import type { Phase } from './useDialogue';

type Props = { phase: Phase; niveau: number; moteur: EtatMoteur; onClick: () => void };

export function BoutonMicro({ phase, niveau, moteur, onClick }: Props) {
  const etat = phase.nom === 'ecoute' ? 'ecoute' : phase.nom === 'analyse' ? 'analyse'
    : phase.nom === 'erreur' || moteur.etat === 'panne' ? 'erreur' : 'pret';
  const chargement = moteur.etat === 'chargement' && moteur.part > 0 && moteur.part < 0.99;
  const texte = etat === 'ecoute' ? 'J’écoute' : etat === 'analyse' ? 'J’analyse' : etat === 'erreur' ? 'Erreur'
    : chargement ? `Préparation ${Math.round(moteur.part * 100)} %` : moteur.etat === 'chargement' ? 'Préparation' : 'Prêt';
  return (
    <div className="micro">
      <button
        type="button" className={`micro-bouton micro-${etat}`} onClick={onClick}
        aria-label={etat === 'ecoute' ? 'Terminer la phrase' : 'Parler'}
        style={{ '--niveau': Math.min(1, niveau * 4) } as React.CSSProperties}
      >
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
          {etat === 'ecoute' ? <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" /> : (
            <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="9" y="2.5" width="6" height="11.5" rx="3" fill="currentColor" />
              <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3.5M8.5 21.5h7" />
            </g>
          )}
        </svg>
      </button>
      {chargement && etat === 'pret' && (
        <svg className="micro-progres" viewBox="0 0 60 60" aria-hidden="true">
          <circle cx="30" cy="30" r="28" pathLength="100" strokeDasharray={`${Math.round(moteur.part * 100)} 100`} />
        </svg>
      )}
      <span className="micro-etat" role="status">{texte}</span>
    </div>
  );
}
