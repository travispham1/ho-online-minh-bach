import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

async function serveApi(server) {
  const { localApi } = await import('./server/local.js');
  server.middlewares.use('/api/so', localApi());
}

export default defineConfig(({ mode }) => ({
  base: './',
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**', '**/.vercel/**', '**/.openai/**'] } },
  plugins: [mode !== 'vercel' && viteSingleFile(), { name: 'local-shared-rooms', configureServer: serveApi, configurePreviewServer: serveApi }],
}));
