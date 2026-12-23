// Écoute sur le téléphone, sans service extérieur : micro lu avec getUserMedia, texte reconnu par
// public/moteur/ouvrier.js. La reconnaissance vocale de Safari n'est pas utilisée : elle devient
// sourde après la première phrase (bug WebKit 321436).

import type { Ecoute, EtatMoteur, Fin, Suivi } from './types';

const SANS_SON = 900; // ms sans aucun son réel avant de rouvrir le micro
const REPONSE_MAX = 5000; // ms laissées au moteur pour rendre les derniers mots
const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

type Micro = { contexte: AudioContext; piste: MediaStreamTrack };
type DuMoteur =
  | { type: 'progression'; part: number }
  | { type: 'pret' }
  | { type: 'panne'; message: string }
  | { type: 'texte'; id: number; texte: string }
  | { type: 'termine'; id: number; texte: string; cause: string };
type EnCours = { id: number; suivi: Suivi; texte: string; sonRecu: boolean; clore: (fin: Fin) => void };

export function creerEcouteLocale(dossier: string, surMoteur: (etat: EtatMoteur) => void): Ecoute {
  let ouvrier: Worker | null = null;
  let favoris = '';
  let etat: EtatMoteur = { etat: 'chargement', part: 0 };
  let micro: Micro | null = null;
  let enCours: EnCours | null = null;
  let compteur = 0;

  const changer = (e: EtatMoteur) => { etat = e; surMoteur(e); };

  function lancerMoteur(prenoms: string[]) {
    ouvrier?.terminate();
    changer({ etat: 'chargement', part: 0 });
    const nouveau = new Worker(`${dossier}ouvrier.js`);
    ouvrier = nouveau;
    const recevoir = (m: DuMoteur) => {
      if (ouvrier !== nouveau) return;
      switch (m.type) {
        case 'progression': changer({ etat: 'chargement', part: m.part }); break;
        case 'pret': changer({ etat: 'pret' }); break;
        case 'panne': {
          const message = navigator.onLine ? 'La reconnaissance vocale n’a pas démarré.' : 'La première fois, le micro a besoin d’internet.';
          changer({ etat: 'panne', message });
          console.error('Moteur vocal :', m.message);
          enCours?.clore({ issue: 'panne', message });
          break;
        }
        case 'texte':
          if (enCours?.id === m.id) { enCours.texte = m.texte; enCours.suivi.surTexte(m.texte); }
          break;
        case 'termine':
          if (enCours?.id === m.id) enCours.clore(m.texte ? { issue: 'ok', texte: m.texte } : { issue: 'rien' });
      }
    };
    nouveau.onmessage = (e: MessageEvent<DuMoteur>) => recevoir(e.data);
    nouveau.onerror = (e) => recevoir({ type: 'panne', message: e.message || 'fichier introuvable' });
    nouveau.postMessage({ type: 'charger', prenoms });
  }

  function fermerMicro() {
    if (!micro) return;
    micro.piste.stop();
    micro.contexte.close().catch(() => {});
    micro = null;
  }

  /** Le micro est coupé mais gardé : le rouvrir ferait réapparaître la demande d'autorisation. */
  function reposerMicro() {
    if (!micro || enCours) return;
    micro.piste.enabled = false;
    micro.contexte.suspend().catch(() => {});
  }

  async function ouvrirMicro() {
    // Le contexte doit être créé pendant l'appui, avant toute attente.
    const contexte = new AudioContext();
    const reprise = contexte.resume();
    try {
      const flux = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      await Promise.race([reprise, pause(800)]);
      await contexte.audioWorklet.addModule(`${dossier}capteur.js`);
      const capteur = new AudioWorkletNode(contexte, 'capteur');
      const muet = contexte.createGain(); // relié à la sortie pour que Safari fasse tourner le capteur
      muet.gain.value = 0;
      contexte.createMediaStreamSource(flux).connect(capteur).connect(muet).connect(contexte.destination);
      const piste = flux.getAudioTracks()[0];
      if (!piste) throw new Error('aucune piste');
      capteur.port.onmessage = ({ data }: MessageEvent<Float32Array>) => recevoirSon(data, contexte.sampleRate);
      micro = { contexte, piste };
    } catch (e) {
      contexte.close().catch(() => {});
      throw e;
    }
  }

  function recevoirSon(echantillons: Float32Array, frequence: number) {
    if (!enCours) return;
    let max = 0;
    for (const x of echantillons) max = Math.max(max, Math.abs(x));
    if (!enCours.sonRecu) {
      if (max === 0) return; // iOS envoie parfois du silence parfait : ce n'est pas encore le micro
      enCours.sonRecu = true;
      enCours.suivi.surSon();
    }
    enCours.suivi.surNiveau(max);
    ouvrier?.postMessage({ type: 'son', id: enCours.id, echantillons, frequence }, [echantillons.buffer]);
  }

  function ecouter(suivi: Suivi) {
    enCours?.clore({ issue: 'abandon' });
    if (etat.etat === 'panne') lancerMoteur(favoris ? favoris.split('\n') : []);
    let fini = false;
    let essais = 0;
    let garde: ReturnType<typeof setTimeout> | undefined;
    const courante: EnCours = {
      id: ++compteur, suivi, texte: '', sonRecu: false,
      clore(fin) {
        if (fini) return;
        fini = true;
        clearTimeout(garde);
        if (enCours === courante) enCours = null;
        reposerMicro();
        suivi.surFin(fin);
      },
    };
    enCours = courante;

    const surveiller = () => {
      clearTimeout(garde);
      garde = setTimeout(() => {
        if (fini || courante.sonRecu) return;
        fermerMicro();
        essais += 1;
        if (essais > 2) courante.clore({ issue: 'panne', message: 'Le micro ne répond pas. Ferme l’appli, rouvre-la et réessaie.' });
        else void demarrer();
      }, SANS_SON);
    };

    const demarrer = async () => {
      try {
        if (micro && micro.piste.readyState === 'live' && micro.contexte.state !== 'closed') {
          micro.piste.enabled = true;
          await Promise.race([micro.contexte.resume(), pause(500)]);
        } else {
          fermerMicro();
          await ouvrirMicro();
        }
        if (fini) reposerMicro();
        else surveiller();
      } catch (e) {
        const refuse = e instanceof DOMException && e.name === 'NotAllowedError';
        courante.clore({ issue: 'panne', message: refuse
          ? 'Le micro est refusé. Va dans Réglages > Apps > Safari > Micro, et choisis Autoriser.'
          : 'Le micro ne répond pas.' });
      }
    };

    ouvrier?.postMessage({ type: 'debut', id: courante.id });
    void demarrer();

    return {
      finir() {
        if (fini) return;
        if (etat.etat !== 'pret' || !courante.sonRecu) { courante.clore({ issue: 'rien' }); return; }
        clearTimeout(garde);
        ouvrier?.postMessage({ type: 'fin', id: courante.id });
        garde = setTimeout(() => courante.clore(courante.texte ? { issue: 'ok', texte: courante.texte } : { issue: 'rien' }), REPONSE_MAX);
      },
      abandonner() { courante.clore({ issue: 'abandon' }); },
    };
  }

  return {
    ecouter,
    favoriser(prenoms) {
      const cle = [...prenoms].sort().join('\n');
      if (ouvrier && cle === favoris) return;
      favoris = cle;
      lancerMoteur(prenoms);
    },
  };
}
