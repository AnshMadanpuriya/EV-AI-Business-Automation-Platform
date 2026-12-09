import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', globals: true, setupFiles: ['./src/testSetup.js'], env: { REACT_APP_RAG_API_URL: 'http://127.0.0.1:8000', REACT_APP_WHATSAPP_NUMBER:'12025550123', REACT_APP_ELEVENLABS_AGENT_ID:'agent_fixture' } },
  envPrefix: ['VITE_', 'REACT_APP_'],
  server: { host: true, port: 3000, strictPort: true, proxy: { '/api': 'http://127.0.0.1:5000' } },
  build: { outDir: 'build', target: 'es2020', sourcemap: false },
});
