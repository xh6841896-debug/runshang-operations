import { defineConfig, devices } from "@playwright/test";

/** 用真实生产包验证子目录，不让开发服务器的路由回退掩盖打包地址错误。 */
export default defineConfig({
  testDir:"./tests/e2e", testMatch:"subpath.spec.ts", reporter:"list",
  use:{baseURL:"http://127.0.0.1:4174",...devices["Desktop Chrome"]},
  webServer:{
    command:"pnpm exec vite build --mode hwpx --outDir dist-hwpx && pnpm exec vite preview --mode hwpx --outDir dist-hwpx --port 4174",
    url:"http://127.0.0.1:4174/hwpx/",reuseExistingServer:!process.env.CI,timeout:120000,
  },
});
