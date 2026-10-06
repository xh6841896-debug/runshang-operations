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
    // 覆盖率统计只关注正式前端源码，不把配置和测试自身计入分母。
    coverage: {
      reporter: ["text", "html"],
      include: ["src/**/*.{ts,vue}"],
    },
  },
});
