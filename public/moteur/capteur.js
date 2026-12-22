// Transmet le son du micro par paquets d'environ 0,1 s.
registerProcessor('capteur', class extends AudioWorkletProcessor {
  constructor() {
    super();
    this.taille = Math.round(sampleRate / 10 / 128) * 128;
    this.paquet = new Float32Array(this.taille);
    this.rempli = 0;
  }

  process([entree]) {
    const voie = entree?.[0];
    if (!voie) return true;
    this.paquet.set(voie, this.rempli);
    this.rempli += voie.length;
    if (this.rempli >= this.taille) {
      this.port.postMessage(this.paquet, [this.paquet.buffer]);
      this.paquet = new Float32Array(this.taille);
      this.rempli = 0;
    }
    return true;
  }
});
