import { defineConfig } from 'vite'

// Para funcionar bem tanto em GitHub Pages quanto em Vercel:
// - base './' garante caminhos relativos em build estático.
export default defineConfig({
  base: './',
})
