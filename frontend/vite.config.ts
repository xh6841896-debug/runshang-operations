import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

// 本地开发服务只监听回环地址，并把 /api 原样代理到 Spring Boot。
export default defineConfig(({ mode }) => ({
  // H5 静态文件可由自有 HTTPS 网关提供，避免共享域名的静态规则截走请求；业务路径仍固定在 /hwpx/。
  base: mode === "hwpx" ? process.env.H5_ASSET_BASE || "/hwpx/" : "/",
  plugins: [vue()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // 子目录打包会重写大型影片；开发服务不监听该产物，避免 Windows 文件占用使监听器退出。
    watch: { ignored: ["**/dist-hwpx/**"] },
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
