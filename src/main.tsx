import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App, Illisible } from './affichage/App';
import './affichage/style.css';
import { charger } from './planning/stockage';

const racine = createRoot(document.getElementById('root') as HTMLElement);
charger().then(
  (etat) => racine.render(<App initial={etat} />),
  (e: unknown) => { console.error(e); racine.render(<Illisible message={e instanceof Error ? e.message : ''} />); },
);

// Une mise à jour s'installe quand l'appli passe en arrière-plan, jamais pendant qu'on s'en sert.
const mettreAJour = registerSW({
  onNeedRefresh() {
    const installer = () => { if (document.hidden) { document.removeEventListener('visibilitychange', installer); void mettreAJour(true); } };
    document.addEventListener('visibilitychange', installer);
    installer();
  },
  onRegisteredSW(_url, inscription) {
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void inscription?.update().catch(() => {}); });
  },
});

// iOS agrandit la page au pincement malgré les réglages : le pincement sert à changer de vue.
document.addEventListener('gesturestart', (e) => e.preventDefault());
