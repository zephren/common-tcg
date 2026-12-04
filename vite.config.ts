import path from "path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Externalized dependencies and subpaths so consumer apps supply a single runtime instance
const EXTERNAL_DEPS = [
  "react",
  "react-dom",
  "react-dom/server",
  "react-router",
  "three",
  "lucide-react",
  "@zephren/common",
  "@zephren/tcg-engine",
  "bun",
  /^react\//,
  /^react-dom\//,
  /^react-router\//,
  /^three\//,
  /^lucide-react\//,
  /^@zephren\/common\//,
  /^@zephren\/tcg-engine\//,
  /^node:/,
];

// Library build configuration matching @zephren/common's multi-entry ES output
export default defineConfig({
  plugins: [react()],
  build: {
    lib: {
      entry: {
        index: path.resolve(import.meta.dirname, "src/index.ts"),
        api: path.resolve(import.meta.dirname, "src/api/index.ts"),
        shaders: path.resolve(import.meta.dirname, "src/shaders/index.ts"),
        ui: path.resolve(import.meta.dirname, "src/ui/index.ts"),
        scripts: path.resolve(import.meta.dirname, "src/scripts/index.ts"),
        "scripts/optimize-card-art": path.resolve(
          import.meta.dirname,
          "src/scripts/optimize-card-art.ts",
        ),
        "scripts/list-missing-art": path.resolve(
          import.meta.dirname,
          "src/scripts/list-missing-art.ts",
        ),
      },
      formats: ["es"],
      cssFileName: "styles",
    },
    sourcemap: true,
    rollupOptions: {
      external: EXTERNAL_DEPS,
    },
  },
});
