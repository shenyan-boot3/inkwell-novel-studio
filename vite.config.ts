import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const API_TARGET = process.env.INKWELL_API || 'http://127.0.0.1:8788'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5178,
    strictPort: false,
    proxy: {
      '/api': { target: API_TARGET, changeOrigin: true },
    },
  },
  build: {
    outDir: 'dist',
    chunkSizeWarningLimit: 1200,
  },
})
