/** Dix couleurs lisibles en blanc sur fond (contraste d'au moins 4,5). Le prénom les accompagne toujours. */
export const COULEURS = [
  '#c2321f', '#1f5fbf', '#1e7a3c', '#7a3db8', '#8a5a00', '#0b7285', '#b8256e', '#4a5878', '#5b6b00', '#7b4a2d',
] as const;
export const couleur = (n: number) => COULEURS[n % COULEURS.length] as string;
