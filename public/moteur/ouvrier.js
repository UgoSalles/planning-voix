// Reconnaissance vocale en français, entièrement sur le téléphone (sherpa-onnx + modèle Kroko).
// Reçoit : charger{prenoms}, debut{id}, son{id, echantillons, frequence}, fin{id}.
// Envoie : progression{part}, pret, texte{id, texte}, termine{id, texte, cause}, panne{message}.
/* global importScripts, createOnlineRecognizer */

const CACHE = 'moteur-vocal-v1'; // à changer si un des fichiers ci-dessous change
const FICHIERS = { // tailles en octets, pour la progression
  'encoder.onnx': 70092800, 'sherpa-onnx-wasm-main-asr.wasm': 12000000, 'decoder.onnx': 620000,
  'joiner.onnx': 340000, 'tokens.txt': 5400,
};
const SILENCE_FIN = 2.2; // secondes de silence après la parole : on a le droit de respirer et de réfléchir
const SILENCE_EN_SUSPENS = 4.5; // la parole s'arrête sur « et », « euh », « donc »… : la suite arrive
const EN_SUSPENS = /(?:^|[ ,'’])(?:et(?: \p{L}{1,4}| heures)?|euh|heu|hum|donc|alors|mais|ou|où|puis|ensuite|sinon|enfin|bon|ben|bah|que|qu|qui|quand|parce|pour|avec|chez|à|a|au|de|du|des|d|le|la|les|l|il|elle|on|je|c'est|est|entre|vers|jusqu|jusqu'à)[ .,…]*$/iu;
const RIEN_ENTENDU = 7; // secondes sans aucune parole
const DUREE_MAX = 120;

let reconnaisseur = null;
let ecoute = null; // { id, flux, texte, frequence, depuis: secondes sans mot nouveau, duree }
const journal = []; // derniers messages du moteur, joints à une panne
const attente = []; // messages reçus avant la fin du chargement : aucune parole n'est perdue

async function lire(nom, avancer) {
  const url = new URL(nom, self.location.href).href;
  let cache = null;
  try { cache = await caches.open(CACHE); } catch { /* navigation privée */ }
  const garde = await cache?.match(url);
  if (garde) {
    const octets = new Uint8Array(await garde.arrayBuffer());
    avancer(octets.length);
    return octets;
  }
  const reponse = await fetch(url);
  if (!reponse.ok) throw new Error(`Téléchargement impossible (${nom}, ${reponse.status})`);
  const morceaux = [];
  let total = 0;
  const lecteur = reponse.body.getReader();
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    morceaux.push(value);
    total += value.length;
    avancer(value.length);
  }
  const octets = new Uint8Array(total);
  let position = 0;
  for (const m of morceaux) { octets.set(m, position); position += m.length; }
  try { await cache?.put(url, new Response(octets, { headers: { 'Content-Type': 'application/octet-stream' } })); } catch { /* plus de place */ }
  return octets;
}

// Le moteur compilé pour le web ne sait pas découper les prénoms à favoriser (il lui faudrait des
// fils d'exécution). On fait donc la découpe ici : chaque morceau de mot du modèle est représenté
// par un caractère unique, et le texte obtenu est retraduit à la sortie.
const BASE = 0x4e00;
let morceaux = []; // numéro -> morceau de mot, « ▁ » marque un début de mot

const enCodes = (numeros) => String.fromCodePoint(...numeros.map((n) => BASE + n));
const enClair = (codes) => Array.from(codes, (c) => morceaux[c.codePointAt(0) - BASE] ?? '')
  .join('').replace(/▁/g, ' ').trim();

function preparerMorceaux(octets) {
  const table = [];
  for (const ligne of new TextDecoder().decode(octets).split('\n')) {
    const coupe = ligne.lastIndexOf(' ');
    if (coupe > 0) morceaux[Number(ligne.slice(coupe + 1))] = ligne.slice(0, coupe);
  }
  morceaux.forEach((m, n) => table.push(`${m.startsWith('<') ? m : enCodes([n])} ${n}`));
  return new TextEncoder().encode(`${table.join('\n')}\n`);
}

/**
 * Les découpes les plus probables d'un prénom : le moins de morceaux possible, comme le fait le
 * modèle. Une découpe en petits morceaux ne correspondrait à rien et le prénom ne serait pas favorisé.
 */
function decouper(mot) {
  const texte = `▁${mot}`;
  const numeros = new Map(morceaux.map((m, n) => [m, n]));
  const pistes = Array.from({ length: texte.length + 1 }, () => []);
  pistes[0].push({ cout: 0, suite: [] });
  for (let i = 0; i < texte.length; i++) {
    for (const { cout, suite } of pistes[i]) {
      for (let j = i + 1; j <= texte.length; j++) {
        const n = numeros.get(texte.slice(i, j));
        if (n === undefined) continue;
        pistes[j].push({ cout: cout + 1 + n / 2000, suite: [...suite, n] });
        pistes[j].sort((a, b) => a.cout - b.cout).splice(3);
      }
    }
  }
  return pistes[texte.length].map((p) => p.suite);
}

// Le vocabulaire du planning. Sans lui, « enlève Léo demain » est entendu « enlève les hauts de mains ».
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const ORDRES = [
  'annule', 'annuler', 'enlève', 'enlever', 'supprime', 'supprimer', 'retire', 'retirer', 'efface', 'ajoute', 'rajoute',
];
const FORCE_PRENOM = 2.5; // mesuré : au-delà de 3, il entend des prénoms partout
const FORCE_MOT = 1.5; // mesuré : à 2, les heures sont moins bien entendues

/** Une ligne par découpe : « code :force ». La première force donnée à une découpe est gardée. */
function motsFavoris(prenoms) {
  const lignes = new Map();
  const ajouter = (mot, force, garder = 3) => {
    for (const suite of decouper(mot).slice(0, garder)) {
      const code = enCodes(suite);
      if (!lignes.has(code)) lignes.set(code, force);
    }
  };
  const noms = [...new Set(prenoms.flatMap((p) => p.split(/[ -]/)).filter(Boolean))];
  const avecMajuscule = (mot) => [mot, mot[0].toUpperCase() + mot.slice(1)];
  for (const n of noms) { ajouter(n, FORCE_PRENOM); ajouter(n.toLowerCase(), FORCE_PRENOM); }
  for (const mot of [...ORDRES, 'demain'].flatMap(avecMajuscule).concat(JOURS, 'heures')) ajouter(mot, FORCE_MOT, 2);
  return [...lignes].map(([code, force]) => `${code} :${force}`).join('\n');
}

async function charger(prenoms) {
  const attendu = Object.values(FICHIERS).reduce((a, b) => a + b, 0);
  let recu = 0;
  const avancer = (n) => { recu += n; postMessage({ type: 'progression', part: Math.min(0.99, recu / attendu) }); };
  const noms = Object.keys(FICHIERS);
  const contenus = await Promise.all(noms.map((n) => lire(n, avancer)));
  const fichiers = Object.fromEntries(noms.map((n, i) => [n, contenus[i]]));
  fichiers['tokens.txt'] = preparerMorceaux(fichiers['tokens.txt']);

  await new Promise((resolve, reject) => {
    self.Module = {
      ENVIRONMENT_IS_PTHREAD: true, // saute le paquet de données d'origine : on fournit nos propres fichiers
      wasmBinary: fichiers['sherpa-onnx-wasm-main-asr.wasm'],
      locateFile: (f) => new URL(f, self.location.href).href,
      print: () => {}, printErr: (t) => { journal.push(t); journal.splice(0, journal.length - 5); },
      onAbort: (raison) => reject(new Error(String(raison))),
      preRun: [() => {
        for (const n of noms) {
          if (!n.endsWith('.wasm')) self.Module.FS_createDataFile('/', n, fichiers[n], true, true, true);
        }
      }],
      onRuntimeInitialized: resolve,
    };
    importScripts('sherpa-onnx-asr.js', 'sherpa-onnx-wasm-main-asr.js');
  });

  const rien = { encoder: '', decoder: '', model: '' };
  const favoris = motsFavoris(prenoms);
  reconnaisseur = createOnlineRecognizer(self.Module, {
    featConfig: { sampleRate: 16000, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: './encoder.onnx', decoder: './decoder.onnx', joiner: './joiner.onnx' },
      paraformer: rien, zipformer2Ctc: rien, nemoCtc: rien, toneCtc: rien,
      tokens: './tokens.txt', numThreads: 1, provider: 'cpu', debug: 0, modelType: '',
      modelingUnit: 'cjkchar', bpeVocab: '',
    },
    decodingMethod: 'modified_beam_search',
    maxActivePaths: 12,
    enableEndpoint: 1,
    rule1MinTrailingSilence: RIEN_ENTENDU,
    rule2MinTrailingSilence: SILENCE_FIN,
    rule3MinUtteranceLength: DUREE_MAX,
    hotwordsFile: '', hotwordsScore: FORCE_PRENOM,
    hotwordsBuf: favoris, hotwordsBufSize: new TextEncoder().encode(favoris).length,
    ctcFstDecoderConfig: { graph: '', maxActive: 3000 },
    ruleFsts: '', ruleFars: '',
  });
}

function decoder() {
  while (reconnaisseur.isReady(ecoute.flux)) reconnaisseur.decode(ecoute.flux);
  const texte = enClair(reconnaisseur.getResult(ecoute.flux).text);
  if (texte !== ecoute.texte) {
    ecoute.texte = texte;
    ecoute.depuis = 0;
    postMessage({ type: 'texte', id: ecoute.id, texte });
  }
}

function terminer(cause) {
  // Un peu de silence pour faire sortir les derniers mots. Même fréquence que le micro : le moteur
  // s'arrête net si elle change pendant une écoute.
  ecoute.flux.acceptWaveform(ecoute.frequence, new Float32Array(Math.round(ecoute.frequence * 1.2)));
  ecoute.flux.inputFinished();
  decoder();
  ecoute.flux.free();
  postMessage({ type: 'termine', id: ecoute.id, texte: ecoute.texte, cause });
  ecoute = null;
}

function traiter(m) {
  if (m.type === 'debut') {
    ecoute?.flux.free();
    ecoute = { id: m.id, flux: reconnaisseur.createStream(), texte: '', frequence: 16000, depuis: 0, duree: 0 };
  } else if (!ecoute || ecoute.id !== m.id) {
    // son ou fin d'une écoute déjà terminée
  } else if (m.type === 'son') {
    ecoute.frequence = m.frequence;
    const secondes = m.echantillons.length / m.frequence;
    ecoute.depuis += secondes;
    ecoute.duree += secondes;
    ecoute.flux.acceptWaveform(m.frequence, m.echantillons);
    decoder();
    const attendre = EN_SUSPENS.test(ecoute.texte) && ecoute.depuis < SILENCE_EN_SUSPENS && ecoute.duree < DUREE_MAX;
    if (!attendre && reconnaisseur.isEndpoint(ecoute.flux)) terminer('silence');
  } else if (m.type === 'fin') {
    terminer('appui');
  }
}

onmessage = async ({ data }) => {
  try {
    if (data.type === 'charger') {
      await charger(data.prenoms);
      postMessage({ type: 'pret' });
      while (attente.length) traiter(attente.shift());
    } else if (reconnaisseur) traiter(data);
    else attente.push(data);
  } catch (e) {
    postMessage({ type: 'panne', message: [e?.message ?? String(e), ...journal].join(' / ') });
  }
};
