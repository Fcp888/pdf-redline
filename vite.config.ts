import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { cpSync } from "node:fs";
import { join } from "node:path";

export default defineConfig({
  base: "./",
  plugins: [
    react(),
    {
      name: "dev-csp",
      apply: "serve",
      transformIndexHtml: {
        order: "pre",
        handler: (html) =>
          html.replace(
            "script-src 'self'",
            "script-src 'self' 'unsafe-inline'",
          ),
      },
    },
    {
      name: "pdfjs-local-resources",
      buildStart() {
        for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
          cpSync(
            join("node_modules/pdfjs-dist", dir),
            join("tmp/resources", dir),
            { recursive: true },
          );
        }
      },
    },
  ],
  publicDir: "tmp/resources",
  test: { pool: "threads", include: ["tests/**/*.test.ts"] },
  build: {
    target: "es2022",
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "pdfjs", test: /node_modules[\\/]pdfjs-dist/ },
            {
              name: "pdf-lib",
              test: /node_modules[\\/](pdf-lib|@pdf-lib|pako)/,
            },
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
});
