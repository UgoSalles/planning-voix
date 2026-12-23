# planning-voix

Planning de garde à la voix pour une assistante maternelle : appli web iPhone, en français.

Adresse : https://ugosalles.github.io/planning-voix/

- Ce que fait l'appli : [SPEC.md](SPEC.md). Règles de travail : [CLAUDE.md](CLAUDE.md).
- En local : `npm install`, `npm run dev`. Tests : `npm test`.

## Installer sur l'iPhone
1. Réglages > Apps > Safari > Micro > **Autoriser**.
2. Ouvrir l'adresse dans Safari, puis Partager > **Sur l'écran d'accueil**.
3. Ouvrir l'appli depuis l'icône, en Wi-Fi, et la laisser ouverte jusqu'à ce que l'anneau jaune autour du micro disparaisse (83 Mo, une seule fois).

## Reconnaissance vocale
`public/moteur/` contient la reconnaissance vocale. Elle tourne entièrement sur le téléphone : aucun son ni texte n'est envoyé.

- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 1.12.33, version WebAssembly, licence Apache 2.0.
- Modèle français `sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06`, de [Kroko ASR / Banafo](https://huggingface.co/Banafo/Kroko-ASR), licence CC BY-SA.
- `ouvrier.js` et `capteur.js` : code du projet.
