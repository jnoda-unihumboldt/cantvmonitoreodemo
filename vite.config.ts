import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import backendPlugin from "./vite-plugin-backend.js";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), backendPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
