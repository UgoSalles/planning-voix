import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// Sous-chemin d'hébergement : « /planning-voix/ » sur GitHub Pages, « / » en développement.
const base = process.env.VITE_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // Une nouvelle version attend que l'appli passe en arrière-plan (src/main.tsx) : jamais de coupure pendant une phrase.
      registerType: 'prompt',
      manifest: {
        id: base,
        name: 'Planning',
        short_name: 'Planning',
        description: 'Le planning de garde, à la voix.',
        lang: 'fr',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        background_color: '#ffffff',
        theme_color: '#ffffff',
        icons: [
          { src: 'icones/icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icones/icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Les gros fichiers du moteur vocal (83 Mo) ont leur propre cache, dans ouvrier.js.
        maximumFileSizeToCacheInBytes: 3_000_000,
        navigateFallback: `${base}index.html`,
      },
    }),
  ],
});
