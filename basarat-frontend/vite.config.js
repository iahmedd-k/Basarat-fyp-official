import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss()],
  define: mode === 'production' ? {
    'import.meta.env.VITE_API_URL': JSON.stringify('/api/v1'),
  } : {},
}))

