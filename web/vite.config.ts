import { defineConfig } from "vite";

export default defineConfig({
  root: ".",
  base: "./",
  build: {
    outDir: "dist",
    sourcemap: true,
    target: "es2022",
    // The hand-written manualChunks made `ui`, `game-core` and `story` import
    // each other. After the menu profile module reached onboarding ->
    // program_affordance -> programs.json, the cycle left `programs` in a
    // temporal dead zone at boot. Rollup's automatic chunking keeps the
    // dynamic story/audio imports split without forcing a cycle.
    chunkSizeWarningLimit: 1000,
  },
  server: {
    port: 5173,
    open: true,
  },
  test: {
    environment: "node",
    globals: true,
    include: ["tests/**/*.test.ts"],
    setupFiles: ["./vitest.setup.ts"],
  },
});
