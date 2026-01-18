
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    // This makes process.env.API_KEY available in the client-side code.
    // Vite usually exposes env vars via import.meta.env for VITE_ prefixed variables,
    // but the @google/genai guidelines explicitly require process.env.API_KEY.
    // We define it here, so it picks up Netlify's 'API_KEY' env var during build.
    // The `getApiKey` function in services/geminiLiveService.ts then handles the fallback
    // to VITE_GEMINI_API_KEY from import.meta.env if 'API_KEY' is not set.
    'process.env.API_KEY': JSON.stringify(process.env.API_KEY || ""),
  },
});