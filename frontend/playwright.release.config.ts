import { defineConfig } from "@playwright/test";
import existing from "./playwright.config";

// 同一套桌面和移动用例复验正式静态产物；接口模拟用于页面行为，真实安全边界由完整栈验收另行验证。
export default defineConfig({
  ...existing,
  workers: 4,
  use: { ...existing.use, baseURL: "http://127.0.0.1:18474" },
  webServer: {
    command: `pnpm exec vite preview --config vite.release.config.ts --outDir ${process.env.RELEASE_DIST || "../.tools/release/frontend/dist"}`,
    url: "http://127.0.0.1:18474",
    reuseExistingServer: false,
  },
});
