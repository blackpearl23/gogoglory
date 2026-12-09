import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  // GitHub Pages proyek: https://blackpearl23.github.io/gogoglory/
  base: mode === 'pages' ? '/gogoglory/' : '/',
  plugins: [react(), tailwindcss()],
}))
