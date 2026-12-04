// Vitest config for the game package. Kept separate from vite.config.ts, whose root points at src/.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
  },
});
