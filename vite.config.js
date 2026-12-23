import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base "./" lets the built site run from any folder (GitHub Pages, Virtual Labs server, local file server)
export default defineConfig({
  plugins: [react()],
  base: "./",
});
