// Fait le lien entre l'écoute, la compréhension et le récapitulatif.
// Le planning ne change jamais sans `valider`. Seul l'ajout d'un enfant est fait tout de suite.

import { useEffect, useRef, useState } from 'react';
import { comprendre, repondre } from '../comprehension/comprendre';
import type { Question, Reponses } from '../comprehension/types';
import type { Ecoute } from '../ecoute/types';
import type { DateISO } from '../planning/dates';
import { recapituler, type LigneRecap } from '../planning/recap';
import type { Etape } from '../planning/stockage';
import type { Action, Planning } from '../planning/types';

type EnQuestion = { phrase: string; reponses: Reponses; question: Question };
export type Phase =
  | { nom: 'repos' }
  | { nom: 'ecoute'; capte: boolean; texte: string; attente?: EnQuestion | undefined }
  | { nom: 'analyse'; texte: string }
  | ({ nom: 'question'; alerte?: string } & EnQuestion)
  | { nom: 'recap'; phrase: string; actions: Action[]; lignes: LigneRecap[]; notes: string[] }
  | { nom: 'prenom'; prenom: string; enfantId?: string | undefined }
  | { nom: 'erreur'; message: string; entendu?: string; secours?: boolean; attente?: EnQuestion | undefined };

type Entrees = {
  ecoute: Ecoute; planning: Planning; historique: Etape[]; aujourdhui: DateISO; jourOuvert: DateISO | undefined;
  ajouter: (actions: Action[]) => void;
};

export function useDialogue(entrees: Entrees) {
  const [phase, setPhase] = useState<Phase>({ nom: 'repos' });
  const [niveau, setNiveau] = useState(0);
  const actuelles = useRef(entrees);
  useEffect(() => { actuelles.current = entrees; });
  const arret = useRef<ReturnType<Ecoute['ecouter']> | null>(null);

  function interpreter(phrase: string, reponses: Reponses): Phase {
    const { planning, historique, aujourdhui, jourOuvert } = actuelles.current;
    const r = comprendre(phrase, { planning, aujourdhui, jourOuvert }, reponses);
    if (r.type === 'incompris') return { nom: 'erreur', message: r.message, entendu: phrase };
    if (r.type === 'ecrirePrenom') return { nom: 'prenom', prenom: r.prenom, enfantId: r.enfantId };
    if (r.type === 'question') return { nom: 'question', phrase, reponses, question: r.question };
    if (r.actions.some((a) => a.type === 'annuler')) {
      const derniere = historique.at(-1);
      if (!derniere) return { nom: 'erreur', message: 'Il n’y a rien à annuler.', entendu: phrase };
      return { nom: 'recap', phrase, actions: r.actions, notes: [], lignes: [{ quand: 'Annuler la dernière modification', apres: derniere.resume }] };
    }
    return { nom: 'recap', phrase, actions: r.actions, notes: r.notes, lignes: recapituler(planning, r.actions, aujourdhui) };
  }

  /** « Ajoute un enfant, Léo » : c'est fait, sans rien demander d'autre. */
  function montrer(suite: Phase) {
    if (suite.nom !== 'recap' || suite.notes.length || !suite.actions.every((a) => a.type === 'ajouterEnfant')) { setPhase(suite); return; }
    setPhase({ nom: 'repos' });
    actuelles.current.ajouter(suite.actions);
  }

  /** Ce qui vient d'être dit : une réponse à la question posée, sinon une nouvelle phrase. */
  function recevoir(texte: string, attente?: EnQuestion) {
    if (attente) {
      const valeur = repondre(attente.question, texte);
      if (valeur !== null) {
        const suite = interpreter(attente.phrase, { ...attente.reponses, [attente.question.cle]: valeur });
        if (suite.nom !== 'erreur') { montrer(suite); return; }
      }
      const nouvelle = interpreter(texte, {});
      montrer(nouvelle.nom === 'erreur' ? { nom: 'question', ...attente, alerte: `Je n’ai pas compris « ${texte} ».` } : nouvelle);
      return;
    }
    montrer(interpreter(texte, {}));
  }

  /** `neuf` : redire toute la phrase, au lieu de répondre à la question posée. */
  function ecouter(neuf = false) {
    const attente = neuf ? undefined : phase.nom === 'question' ? { phrase: phase.phrase, reponses: phase.reponses, question: phase.question }
      : phase.nom === 'erreur' || phase.nom === 'ecoute' ? phase.attente : undefined;
    setPhase({ nom: 'ecoute', capte: false, texte: '', attente });
    setNiveau(0);
    arret.current = actuelles.current.ecoute.ecouter({
      surSon: () => setPhase((p) => (p.nom === 'ecoute' ? { ...p, capte: true } : p)),
      surNiveau: setNiveau,
      surTexte: (texte) => setPhase((p) => (p.nom === 'ecoute' || p.nom === 'analyse' ? { ...p, texte } : p)),
      surFin: (fin) => {
        arret.current = null;
        if (fin.issue === 'ok') recevoir(fin.texte, attente);
        else if (fin.issue === 'rien') setPhase({ nom: 'erreur', message: 'Je n’ai rien entendu.', attente });
        else if (fin.issue === 'panne') setPhase({ nom: 'erreur', message: fin.message, secours: true, attente });
      },
    });
  }

  return {
    phase,
    niveau,
    /** Le bouton du micro : commence, ou termine la phrase en cours. */
    appuyer() {
      if (phase.nom === 'analyse') return;
      if (phase.nom !== 'ecoute') { ecouter(); return; }
      setPhase({ nom: 'analyse', texte: phase.texte });
      arret.current?.finir();
    },
    ecrirePrenom(prenom: string, enfantId?: string) { setPhase({ nom: 'prenom', prenom, enfantId }); },
    repeter() { ecouter(true); },
    /** Le prénom écrit à la main remplace celui qui a été entendu. Il reste à valider. */
    corrigerPrenom(prenom: string) {
      if (phase.nom !== 'recap') return;
      const { planning, aujourdhui } = actuelles.current;
      const actions = phase.actions.map((a) => (a.type === 'ajouterEnfant' || a.type === 'renommerEnfant' ? { ...a, prenom } : a));
      setPhase({ ...phase, actions, lignes: recapituler(planning, actions, aujourdhui) });
    },
    choisir(valeur: string) {
      if (phase.nom === 'question') montrer(interpreter(phase.phrase, { ...phase.reponses, [phase.question.cle]: valeur }));
    },
    ecrire(texte: string) { recevoir(texte, phase.nom === 'erreur' ? phase.attente : undefined); },
    fermer() {
      arret.current?.abandonner();
      setPhase({ nom: 'repos' });
    },
  };
}
