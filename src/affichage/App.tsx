import { useCallback, useEffect, useRef, useState } from 'react';
import { creerEcouteLocale } from '../ecoute/moteurLocal';
import type { EtatMoteur } from '../ecoute/types';
import {
  MOIS, jourSemaine, suite, ajouterJours, ajouterMois, aujourdhuiParis, dateTitre, jourDuMois, lundiDe, mois, moisTitre, type DateISO,
} from '../planning/dates';
import { appliquerTout, nouvelId, planningVide } from '../planning/planning';
import { ligneEnClair } from '../planning/recap';
import { ajouterEtape, enregistrer, proteger, type Etat } from '../planning/stockage';
import type { Action } from '../planning/types';
import { BoutonMicro } from './BoutonMicro';
import { Jour } from './Jour';
import { Mois } from './Mois';
import { Panneau } from './Panneau';
import { Reglages, exporter } from './Reglages';
import { Semaine } from './Semaine';
import { AccueilTuto, CarteTuto, FinTuto } from './Tuto';
import { ETAPES, faireEtape, noterTutoVu, tutoVu } from './tuto';
import { useDialogue } from './useDialogue';
import { useGestes } from './useGestes';

const DUREE_ANNULER = 8000;
const RETOUR_ACCUEIL = 10 * 60_000; // après 10 min en arrière-plan, l'appli rouvre sur la semaine en cours
const RAPPEL_SAUVEGARDE = 30; // jours

let surMoteur: (etat: EtatMoteur) => void = () => {};
const ecoute = creerEcouteLocale(`${import.meta.env.BASE_URL}moteur/`, (e) => surMoteur(e));

const moisCourt = (d: DateISO) => {
  const nom = MOIS[mois(d) - 1] as string;
  return nom.length > 5 ? `${nom.slice(0, nom.startsWith('jui') ? 5 : 4).replace(/e$/, '')}.` : nom;
};
function semaineTitre(ancre: DateISO): string {
  const lundi = lundiDe(ancre);
  const dimanche = ajouterJours(lundi, 6);
  return mois(lundi) === mois(dimanche)
    ? `${jourDuMois(lundi)} – ${jourDuMois(dimanche)} ${MOIS[mois(lundi) - 1]}`
    : `${jourDuMois(lundi)} ${moisCourt(lundi)} – ${jourDuMois(dimanche)} ${moisCourt(dimanche)}`;
}

/** Où aller pour voir le changement : la première date touchée. */
function premiereDate(actions: Action[]): DateISO | undefined {
  return actions.flatMap((a) => (a.type === 'changerJours' ? a.dates : a.type === 'changerHabitude' ? suite(a.depuis, 7).filter((d) => a.jours.includes(jourSemaine(d))).slice(0, 1) : [])).sort()[0];
}

const etatVide = (): Etat => ({ planning: planningVide(), historique: [] });

type Message = { texte: string; annuler?: boolean; corriger?: { id: string; prenom: string } };

export function App({ initial }: { initial: Etat | null }) {
  const [reel, setReel] = useState<Etat>(initial ?? etatVide);
  /** Pendant le tuto, un planning d'essai remplace le vrai, qui n'est ni lu ni modifié. */
  const [essai, setEssai] = useState<Etat | null>(null);
  const [tuto, setTuto] = useState<'accueil' | 'fin' | number | null>(() => (!initial?.planning.enfants.length && !tutoVu() ? 'accueil' : null));
  const etat = essai ?? reel;
  const enEssai = essai !== null;
  const [aujourdhui, setAujourdhui] = useState(aujourdhuiParis);
  const [vue, setVue] = useState<'semaine' | 'mois'>('semaine');
  const [ancre, setAncre] = useState<DateISO>(aujourdhui);
  const [jour, setJour] = useState<DateISO | null>(null);
  const [sens, setSens] = useState<'avant' | 'apres' | ''>('');
  const [moteur, setMoteur] = useState<EtatMoteur>({ etat: 'chargement', part: 0 });
  const [message, setMessage] = useState<Message | null>(null);
  const [reglages, setReglages] = useState(false);
  const [protege, setProtege] = useState<boolean | null>(null);
  const { planning, historique } = etat;
  const prenoms = planning.enfants.map((e) => e.prenom);
  const dialogue = useDialogue({ ecoute, planning, historique, aujourdhui, jourOuvert: jour ?? undefined, ajouter: (actions) => ajouter(actions) });

  useEffect(() => { surMoteur = setMoteur; }, []);
  // Pendant l'essai, « Léo » est attendu dès la première phrase ; ça évite aussi de recharger le moteur entre deux étapes.
  const clePrenoms = tuto !== null ? 'Léo' : prenoms.join('\n');
  useEffect(() => { ecoute.favoriser(clePrenoms ? clePrenoms.split('\n') : []); }, [clePrenoms]);
  useEffect(() => { void proteger().then(setProtege); }, []);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), DUREE_ANNULER);
    return () => clearTimeout(t);
  }, [message]);

  // Le jour peut changer pendant que l'appli est ouverte ou en arrière-plan.
  const cacheDepuis = useRef(0);
  useEffect(() => {
    const verifier = () => {
      const maintenant = aujourdhuiParis();
      const revenir = !document.hidden && cacheDepuis.current > 0 && Date.now() - cacheDepuis.current > RETOUR_ACCUEIL;
      cacheDepuis.current = document.hidden ? Date.now() : 0;
      setAujourdhui(maintenant);
      if (revenir) { setVue('semaine'); setJour(null); setAncre(maintenant); setSens(''); }
    };
    const minuterie = setInterval(() => setAujourdhui(aujourdhuiParis()), 60_000);
    document.addEventListener('visibilitychange', verifier);
    return () => { clearInterval(minuterie); document.removeEventListener('visibilitychange', verifier); };
  }, []);

  /** N'affiche le nouvel état qu'une fois écrit sur le téléphone. */
  const garder = useCallback(async (nouveau: Etat, reussite?: Message) => {
    if (enEssai) { setEssai(nouveau); return true; }
    try {
      await enregistrer(nouveau);
      setReel(nouveau);
      setMessage(reussite ?? null);
      return true;
    } catch (e) {
      console.error(e);
      setMessage({ texte: 'Le téléphone n’a pas pu enregistrer. Rien n’a changé, réessaie.' });
      return false;
    }
  }, [enEssai]);

  const changer = (actions: Action[], resume: string, reussite: Message) =>
    garder({ ...etat, planning: appliquerTout(planning, actions), historique: ajouterEtape(historique, { avant: planning, resume }) }, reussite);

  const ajouter = (actions: Action[]) => {
    const nouveaux = actions.flatMap((a) => (a.type === 'ajouterEnfant' ? [a] : []));
    const texte = `${nouveaux.length > 1 ? 'Enfants ajoutés' : 'Enfant ajouté'} : ${nouveaux.map((a) => a.prenom).join(', ')}`;
    void changer(actions, texte, { texte, ...(nouveaux.length === 1 && nouveaux[0] ? { corriger: nouveaux[0] } : { annuler: true }) });
  };
  /** Prénom écrit à la main : un nouvel enfant, ou la correction d'un enfant connu. */
  const ecrirePrenom = (prenom: string, enfantId?: string) => {
    if (!enfantId) { ajouter([{ type: 'ajouterEnfant', id: nouvelId(planning, prenom), prenom }]); return; }
    const texte = `Prénom corrigé : ${prenom}`;
    void changer([{ type: 'renommerEnfant', enfantId, prenom }], texte, { texte, annuler: true });
  };

  const corriger = ({ corriger: enfant }: Message) => {
    setMessage(null);
    if (enfant) dialogue.ecrirePrenom(enfant.prenom, enfant.id);
  };

  const annuler = () => {
    const derniere = historique.at(-1);
    if (derniere) void garder({ ...etat, planning: derniere.avant, historique: historique.slice(0, -1) }, { texte: 'C’est annulé.' });
  };

  const montrer = (date: DateISO) => {
    if (jour) { if (jour !== date) setJour(date); }
    setAncre(date);
    setSens('');
  };

  const valider = async () => {
    const { phase } = dialogue;
    if (phase.nom !== 'recap') return;
    dialogue.fermer();
    if (phase.actions.some((a) => a.type === 'annuler')) { annuler(); return; }
    const resume = phase.lignes.map(ligneEnClair).join(' ; ');
    const fait = await changer(phase.actions, resume, { texte: 'C’est noté.', annuler: true });
    const date = premiereDate(phase.actions);
    const visible = date && (jour ? date === jour : vue === 'mois' ? date.slice(0, 7) === ancre.slice(0, 7) : lundiDe(date) === lundiDe(ancre));
    if (fait && date && !visible) montrer(date);
  };

  const avancer = (n: 1 | -1) => {
    setSens(n > 0 ? 'apres' : 'avant');
    if (jour) { const d = ajouterJours(jour, n); setJour(d); setAncre(d); }
    else setAncre(vue === 'mois' ? ajouterMois(ancre, n) : ajouterJours(lundiDe(ancre), 7 * n));
  };
  const allerVue = (v: 'semaine' | 'mois') => { setJour(null); setVue(v); setSens(''); };
  const gestes = useGestes({
    gauche: () => avancer(1), droite: () => avancer(-1),
    pincer: () => (jour ? allerVue(vue) : allerVue('mois')), ecarter: () => { if (!jour) allerVue('semaine'); },
  });

  const ouvrirJour = (d: DateISO) => { setSens(''); setAncre(d); setJour(d); };
  const surAujourdhui = jour ? jour === aujourdhui
    : vue === 'mois' ? ancre.slice(0, 7) === aujourdhui.slice(0, 7) : lundiDe(ancre) === lundiDe(aujourdhui);
  const titre = jour ? dateTitre(jour, aujourdhui) : vue === 'mois' ? moisTitre(ancre) : semaineTitre(ancre);
  const unite = jour ? 'Jour' : vue === 'mois' ? 'Mois' : 'Semaine';

  // Rappel discret : une fois par mois, s'il y a quelque chose à sauvegarder.
  const aRappeler = planning.habitudes.length + Object.keys(planning.exceptions).length > 0
    && (etat.rappelLe ? aujourdhui >= etat.rappelLe : false);
  useEffect(() => {
    if (!etat.rappelLe && planning.enfants.length) void garder({ ...etat, rappelLe: ajouterJours(aujourdhui, RAPPEL_SAUVEGARDE) }, message ?? undefined);
  }, [etat, planning.enfants.length, aujourdhui, garder, message]);
  const plusTard = (jours: number, fait: boolean) =>
    garder({ ...etat, rappelLe: ajouterJours(aujourdhui, jours), ...(fait && { sauvegardeLe: aujourdhui }) }, fait ? { texte: 'Sauvegarde faite.' } : undefined);

  const preparation = moteur.etat === 'chargement' && moteur.part > 0 ? Math.round(moteur.part * 100) : null;

  // ————— Tuto —————
  const accueillir = () => { setJour(null); setVue('semaine'); setAncre(aujourdhui); setSens(''); setMessage(null); };
  const commencerTuto = () => { accueillir(); setEssai(etatVide()); setTuto(0); };
  const quitterTuto = () => { noterTutoVu(); dialogue.fermer(); accueillir(); setEssai(null); setTuto(null); };
  const etape = typeof tuto === 'number' ? ETAPES[tuto] : undefined;
  const suivante = (n: number) => setTuto(n + 1 < ETAPES.length ? n + 1 : 'fin');
  useEffect(() => {
    if (!etape?.reussie({ etat, jour }) || typeof tuto !== 'number') return;
    // Le temps de voir le résultat avant la consigne suivante.
    const t = setTimeout(() => suivante(tuto), etape.phrase ? 900 : 2500);
    return () => clearTimeout(t);
  }, [etape, etat, jour, tuto]);
  const passer = () => {
    if (!etape || typeof tuto !== 'number') return;
    setEssai(faireEtape(etat, etape, aujourdhui));
    // Va à la semaine où l'exemple se voit : les lundis et mardis, puis lundi prochain.
    if (tuto === 1 || tuto === 2) setAncre(ajouterJours(lundiDe(aujourdhui), 7));
    suivante(tuto);
  };

  const occupe = dialogue.phase.nom !== 'repos';
  return (
    <div className="appli">
      <header className="barre-haut">
        <button type="button" className="rond" onClick={() => avancer(-1)} aria-label={`${unite} avant`}>‹</button>
        <h1>{titre}</h1>
        <button type="button" className="rond" onClick={() => avancer(1)} aria-label={`${unite} après`}>›</button>
        <button type="button" className={`rond${aRappeler ? ' a-voir' : ''}`} onClick={() => setReglages(true)} aria-label="Réglages" disabled={tuto !== null}>⋯</button>
      </header>

      <main {...gestes}>
        <div className={`ecran ${sens}`} key={`${jour ?? vue}-${ancre}`}>
          {jour ? <Jour planning={planning} date={jour} />
            : vue === 'mois' ? <Mois planning={planning} ancre={ancre} aujourdhui={aujourdhui} ouvrirJour={ouvrirJour} />
              : <Semaine planning={planning} ancre={ancre} aujourdhui={aujourdhui} ouvrirJour={ouvrirJour} />}
        </div>
      </main>

      {occupe && <button type="button" className="voile" onClick={dialogue.fermer} aria-label="Fermer" tabIndex={-1} />}
      <footer className="barre-bas">
        {etape && typeof tuto === 'number' && !occupe && <CarteTuto numero={tuto} preparation={preparation} passer={passer} quitter={quitterTuto} />}
        {message && !occupe && tuto === null && (
          <div className="message" role="status">
            <span>{message.texte}</span>
            {message.corriger && <button type="button" onClick={() => corriger(message)}>Corriger</button>}
            {message.annuler && <button type="button" onClick={annuler}>Annuler</button>}
          </div>
        )}
        {!message && !occupe && aRappeler && tuto === null && (
          <div className="message">
            <span>Sauvegarder ?</span>
            <button type="button" onClick={() => void plusTard(7, false)}>Plus tard</button>
            <button type="button" onClick={async () => { if (await exporter(planning, aujourdhui)) void plusTard(RAPPEL_SAUVEGARDE, true); }}>Oui</button>
          </div>
        )}
        <Panneau
          phase={dialogue.phase} prenoms={prenoms} preparation={preparation} modele={etape?.phrase} choisir={dialogue.choisir} valider={() => void valider()}
          repeter={dialogue.repeter} corrigerPrenom={dialogue.corrigerPrenom} ecrirePrenom={ecrirePrenom} fermer={dialogue.fermer} ecrire={dialogue.ecrire}
        />
        <div className="commandes">
          <button type="button" className="onglet" onClick={() => (jour ? allerVue(vue) : allerVue(vue === 'mois' ? 'semaine' : 'mois'))}>
            {jour ? (vue === 'mois' ? '‹ Mois' : '‹ Semaine') : vue === 'mois' ? 'Semaine' : 'Mois'}
          </button>
          <BoutonMicro phase={dialogue.phase} niveau={dialogue.niveau} moteur={moteur} onClick={() => { setMessage(null); dialogue.appuyer(); }} />
          <button type="button" className="onglet" disabled={surAujourdhui} onClick={() => { setSens(''); setAncre(aujourdhui); if (jour) setJour(aujourdhui); }}>Aujourd’hui</button>
        </div>
      </footer>

      {tuto === 'accueil' && <AccueilTuto preparation={preparation} commencer={commencerTuto} plusTard={quitterTuto} />}
      {tuto === 'fin' && <FinTuto terminer={quitterTuto} />}
      {reglages && (
        <Reglages
          planning={planning} aujourdhui={aujourdhui} sauvegardeLe={etat.sauvegardeLe} protege={protege} fermer={() => setReglages(false)} revoirTuto={() => { setReglages(false); commencerTuto(); }}
          ecrirePrenom={ecrirePrenom}
          sauvegarde={() => void plusTard(RAPPEL_SAUVEGARDE, true)}
          remplacer={(p, date) => {
            setReglages(false);
            void garder(
              { ...etat, planning: p, historique: ajouterEtape(historique, { avant: planning, resume: `Sauvegarde du ${dateTitre(date).toLowerCase()} reprise` }) },
              { texte: 'Sauvegarde reprise.', annuler: true },
            );
          }}
        />
      )}
    </div>
  );
}

/** Le planning n'a pas pu être lu : on ne touche à rien. */
export function Illisible({ message }: { message: string }) {
  return (
    <div className="illisible">
      <h1>Le planning n’a pas pu être ouvert</h1>
      <p>{message}</p>
      <p>Rien n’a été effacé. Ferme l’appli et rouvre-la. Si ça continue, préviens la personne qui l’a installée.</p>
      <button type="button" className="bouton bouton-plein" onClick={() => location.reload()}>Réessayer</button>
    </div>
  );
}

