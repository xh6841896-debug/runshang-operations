import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 本地开发服务只监听回环地址，并把 /api 原样代理到 Spring Boot。
export default defineConfig(({ mode }) => ({
  // 子目录使用明确的绝对基路径；资源和 history 路由必须一致，不能用 ./ 掩盖深层刷新问题。
  base: mode === "hwpx" ? "/hwpx/" : "/",
  plugins: [vue()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8080",
        changeOrigin: false,
      },
    },
  },
  // 构建产物预览同样不对局域网或公网暴露。
  preview: { host: "127.0.0.1", port: 4173, strictPort: true },
}));
