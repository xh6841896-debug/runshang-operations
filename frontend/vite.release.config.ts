import { defineConfig } from "vite";

// 发布验收只提供构建后的静态资源，不把任何未模拟的API请求转发到现有试用后端。
export default defineConfig({
  preview: { host: "127.0.0.1", port: 18474, strictPort: true, proxy: {} },
});
