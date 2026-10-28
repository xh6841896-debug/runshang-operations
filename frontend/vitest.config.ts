import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";

// 组件和状态单元测试使用轻量 DOM；端到端浏览器测试由 Playwright 单独负责。
export default defineConfig({
  plugins: [vue()],
  test: {
    environment: "happy-dom",
    globals: true,
    include: ["tests/*.spec.ts"],
    setupFiles: ["./tests/setup.ts"],
    // Element 样式入口必须经 Vite 转换，不能让 Node 直接加载其内部 CSS；仍测试真实组件。
    server: { deps: { inline: [/element-plus/] } },
    // 覆盖率统计只关注正式前端源码，不把配置和测试自身计入分母。
    coverage: {
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,vue}"],
    },
  },
});
