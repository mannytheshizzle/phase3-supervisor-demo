import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export const pagesBase = '/phase3-supervisor-demo/'
export default defineConfig({
  base: pagesBase,
  define: { __DEMO_RELEASE__: JSON.stringify(process.env.PHASE3_RELEASE_ID ?? 'local-preview') },
  plugins: [react()],
  build: { rollupOptions: { output: { manualChunks: { react: ['react', 'react-dom'], validation: ['zod'] } } } },
  test: { include: ['tests/**/*.test.ts'] },
})
