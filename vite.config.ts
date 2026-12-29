import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[/\\](react|react-dom|react-router|scheduler)[/\\]/,
              priority: 30,
            },
            {
              name: 'firebase-vendor',
              test: /node_modules[/\\](firebase|@firebase)[/\\]/,
              priority: 20,
            },
            {
              name: 'recharts-vendor',
              test: /node_modules[/\\]recharts/,
              priority: 15,
            },
            {
              name: 'leaflet-vendor',
              test: /node_modules[/\\](leaflet|react-leaflet|@react-leaflet)[/\\]/,
              priority: 10,
            },
          ],
        },
      },
    },
  },
});
