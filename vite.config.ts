import { defineConfig } from "vite";

export default defineConfig({
  // GitHub Pages serves the site under /typediff/; everywhere else it lives at the root.
  base: process.env.BASE_PATH ?? "/",
  oxc: {
    jsx: {
      runtime: "automatic",
      importSource: "preact",
    },
  },
});
