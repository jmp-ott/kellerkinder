import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

// Auf GitHub Pages liegt das Spiel unter /kellerkinder/
export default defineConfig({
  base: '/kellerkinder/',
  plugins: [react(), tailwindcss()],
  server: { host: true },
  test: { include: ['src/**/*.test.ts'] },
})
