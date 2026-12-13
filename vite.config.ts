import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vitest/config'

// Auf GitHub Pages liegt das Spiel unter /kellerkinder/
export default defineConfig({
  base: '/kellerkinder/',
  plugins: [react(), tailwindcss()],
  server: { host: true },
  // Die Simulations-Tests spielen viele Matches: unter Last brauchen sie länger als die üblichen 5 Sekunden
  test: { include: ['src/**/*.test.ts'], testTimeout: 20000 },
})
