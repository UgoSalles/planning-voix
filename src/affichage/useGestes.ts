import { useRef, type TouchEvent } from 'react';

type Gestes = { gauche: () => void; droite: () => void; pincer: () => void; ecarter: () => void };
const DEPLACEMENT = 50;

const ecartement = (e: TouchEvent) => {
  const [a, b] = [e.touches[0], e.touches[1]];
  return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0;
};

/** Glisser à gauche ou à droite, pincer ou écarter deux doigts. */
export function useGestes(gestes: Gestes) {
  const depart = useRef<{ x: number; y: number } | null>(null);
  const pince = useRef(0);
  return {
    onTouchStart(e: TouchEvent) {
      if (e.touches.length === 2) { pince.current = ecartement(e); depart.current = null; return; }
      const t = e.touches[0];
      depart.current = t ? { x: t.clientX, y: t.clientY } : null;
    },
    onTouchMove(e: TouchEvent) {
      if (!pince.current || e.touches.length !== 2) return;
      const rapport = ecartement(e) / pince.current;
      if (rapport < 0.75) { pince.current = 0; gestes.pincer(); }
      if (rapport > 1.35) { pince.current = 0; gestes.ecarter(); }
    },
    onTouchEnd(e: TouchEvent) {
      if (e.touches.length === 0) pince.current = 0;
      const t = e.changedTouches[0];
      const d = depart.current;
      depart.current = null;
      if (!t || !d) return;
      const dx = t.clientX - d.x;
      if (Math.abs(dx) < DEPLACEMENT || Math.abs(dx) < 1.5 * Math.abs(t.clientY - d.y)) return;
      if (dx < 0) gestes.gauche(); else gestes.droite();
    },
  };
}
