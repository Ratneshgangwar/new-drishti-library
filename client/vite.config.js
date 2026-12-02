import { fileURLToPath } from "node:url";
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  optimizeDeps: { include: ["drishti-language/localize"] },
  resolve: { alias: { "drishti-language": fileURLToPath(new URL("./src/language", import.meta.url)) } },
  plugins: [react({ jsxImportSource: "drishti-language" })],
})
