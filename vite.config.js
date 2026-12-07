import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const apiProxy = {
  '/api': {
    target: 'http://127.0.0.1:4000',
    changeOrigin: true,
  },
}

export default defineConfig({
  plugins: [react()],
  // Relative asset URLs keep the static build working at a domain root as well
  // as under a deployment sub-path (for example /student-assessment/).
  base: './',
  server: { port: 5173, open: false, proxy: apiProxy },
  preview: { port: 4173, proxy: apiProxy },
})
