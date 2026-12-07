import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.VITE_BACKEND_URL || 'http://127.0.0.1:8000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api/upload-resume': {
          target: backend,
          changeOrigin: true,
          rewrite: (path) => path.replace('/api/upload-resume', '/upload-resume'),
        },
        '/api': {
          target: backend,
          changeOrigin: true,
        },
        '/upload-resume': {
          target: backend,
          changeOrigin: true,
        },
        '/jobs': {
          target: backend,
          changeOrigin: true,
        },
        '/ai-write': {
          target: backend,
          changeOrigin: true,
        },
      },
    },
  }
})
