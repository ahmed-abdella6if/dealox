import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Injects env-driven tags into index.html (Search Console verification).
function htmlEnv(env) {
  return {
    name: 'dealox-html-env',
    transformIndexHtml(html) {
      const verification = env.VITE_GOOGLE_SITE_VERIFICATION
        ? `<meta name="google-site-verification" content="${env.VITE_GOOGLE_SITE_VERIFICATION}" />`
        : '';
      return html.replace('<!--SEARCH_CONSOLE-->', verification);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), htmlEnv(env)],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            supabase: ['@supabase/supabase-js'],
            charts: ['recharts'],
          },
        },
      },
    },
  };
});
