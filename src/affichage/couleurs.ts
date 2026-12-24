export const NOMBRE = 10;
/** Couleur d'un enfant, adaptée au thème clair ou sombre (style.css). Le prénom l'accompagne toujours. */
export const couleur = (n: number) => (n < 0 ? 'var(--encre)' : `var(--enfant-${n % NOMBRE})`);
