/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // .env hiện dùng tên NEXT_PUBLIC_* (copy từ Supabase) — chấp nhận cả VITE_* lẫn NEXT_PUBLIC_*.
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  server: { host: true, port: 5173 }, // host: true để mở bằng điện thoại cùng Wi-Fi
  // Mức hỗ trợ tối thiểu: iOS/Safari 15, Chrome/Android WebView 90 (Zalo, Messenger dùng WebView này),
  // Samsung Internet 15, Firefox 90. esbuild hạ cú pháp JS mới xuống mức này.
  build: { target: ["es2020", "safari15", "chrome90", "firefox90", "edge90"], sourcemap: true },
  test: {
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
