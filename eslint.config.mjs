import { dirname } from "node:path"
import { fileURLToPath } from "node:url"
import { FlatCompat } from "@eslint/eslintrc"

const compat = new FlatCompat({ baseDirectory: dirname(fileURLToPath(import.meta.url)) })

export default [
  // existing inline disables stay as documentation even where a rule is now off globally
  { linterOptions: { reportUnusedDisableDirectives: "off" } },
  { ignores: [".next/**", "node_modules/**", "public/**", "test-results/**", "playwright-report/**", "next-env.d.ts"] },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // plain <img> is deliberate: covers and photos are pre-sized webp files served from /public
      "@next/next/no-img-element": "off",
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
    },
  },
  // Node build scripts are CommonJS on purpose
  { files: ["**/*.cjs"], rules: { "@typescript-eslint/no-require-imports": "off" } },
  // The browser tools wrap untyped libraries (pdf.js, ffmpeg, EXIF, audio APIs); keep `any` visible but non-blocking there
  { files: ["lib/kit/**", "components/kit/**"], rules: { "@typescript-eslint/no-explicit-any": "warn" } },
]
