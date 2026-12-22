# planning-voix

Planning de garde à la voix pour une assistante maternelle : appli web iPhone, en français.

`public/moteur/` contient la reconnaissance vocale. Elle tourne entièrement sur le téléphone : aucun son ni texte n'est envoyé.

- [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 1.12.33, version WebAssembly, licence Apache 2.0.
- Modèle français `sherpa-onnx-streaming-zipformer-fr-kroko-2025-08-06`, de [Kroko ASR / Banafo](https://huggingface.co/Banafo/Kroko-ASR), licence CC BY-SA.
- `ouvrier.js` et `capteur.js` : code du projet.
