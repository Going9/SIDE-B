import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  // The Vercel function does not support CommonJS require() of htmlparser2's
  // ESM entry. Compile that specific CJS -> ESM boundary into the server chunk.
  ssr: { noExternal: ["sanitize-html", "htmlparser2", "is-plain-object"] },
  plugins: [tailwindcss(), reactRouter(), tsconfigPaths()],
});
