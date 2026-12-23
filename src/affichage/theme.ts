export type Theme = 'auto' | 'clair' | 'sombre';
export const THEMES: [Theme, string][] = [['auto', 'Auto'], ['clair', 'Clair'], ['sombre', 'Sombre']];
const CLE = 'theme'; // lue aussi dans index.html, avant le premier affichage

export function lireTheme(): Theme {
  try { const t = localStorage.getItem(CLE); return t === 'clair' || t === 'sombre' ? t : 'auto'; } catch { return 'auto'; }
}

const sombreAuto = matchMedia('(prefers-color-scheme: dark)');
export function appliquerTheme(theme: Theme) {
  try { localStorage.setItem(CLE, theme); } catch { /* le thème vaudra pour cette fois */ }
  const sombre = theme === 'sombre' || (theme === 'auto' && sombreAuto.matches);
  document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', sombre ? '#1f2129' : '#ffffff');
}
sombreAuto.addEventListener('change', () => { if (lireTheme() === 'auto') appliquerTheme('auto'); });
