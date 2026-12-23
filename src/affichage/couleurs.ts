export const NOMBRE = 10;
/** Couleur d'un enfant, adaptée au thème clair ou sombre (style.css). Le prénom l'accompagne toujours. */
export const couleur = (n: number) => `var(--enfant-${n % NOMBRE})`;
