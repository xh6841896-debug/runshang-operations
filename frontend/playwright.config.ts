import { defineConfig, devices } from "@playwright/test";

// 在桌面和移动 Chromium 上验证关键登录旅程；CI 失败时重试并保留追踪。
export default defineConfig({
  testDir: "./tests/e2e",
  // 子目录测试使用真实生产包和独立预览端口，由专用配置启动。
  testIgnore: "subpath.spec.ts",
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: "http://127.0.0.1:5173",
    trace: "on-first-retry",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile-chromium", use: { ...devices["Pixel 7"] } },
  ],
  // 测试前自动启动 Vite；本地已有服务时复用，CI 始终使用全新进程。
  webServer: {
    command: "pnpm dev",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: !process.env.CI,
  },
});
