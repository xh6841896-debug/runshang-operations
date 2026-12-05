import { afterEach, expect, it, vi } from "vitest";
import { appBase, appPath } from "../src/app-path";
import { apiRequest, clearSecurityContext } from "../src/api/http";

/** 子目录构建的页面、API、CSRF 和授权使用同一前缀；不能因深层路由改用域名根目录。 */
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); clearSecurityContext(); });
it("root and prefixed deployments resolve paths consistently", () => {
  vi.stubEnv("BASE_URL", "/"); expect(appPath("/login")).toBe("/login");
  vi.stubEnv("BASE_URL", "/hwpx/");
  expect(appPath("/registration/token")).toBe("/hwpx/registration/token");
  expect(appPath("api/v1/public/wechat/start")).toBe("/hwpx/api/v1/public/wechat/start");
  // 台阶播放器在 H5 子目录同样使用基路径。
  expect(appPath("race-engine/variants/index.html")).toBe("/hwpx/race-engine/variants/index.html");
});
it("writes obtain CSRF and send the request beneath the deployment directory", async () => {
  vi.stubEnv("BASE_URL", "/hwpx/");
  const fetch=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({data:{headerName:"X-XSRF-TOKEN",token:"test-csrf"}})))
    .mockResolvedValueOnce(new Response(JSON.stringify({data:{saved:true}})));
  vi.stubGlobal("fetch", fetch);
  await expect(apiRequest("/public/check-ins/token",{method:"POST",body:JSON.stringify({confirmed:true})})).resolves.toEqual({saved:true});
  expect(fetch.mock.calls[0]?.[0]).toBe("/hwpx/api/v1/auth/csrf");
  expect(fetch.mock.calls[1]?.[0]).toBe("/hwpx/api/v1/public/check-ins/token");
  expect(new Headers(fetch.mock.calls[1]?.[1].headers).get("X-XSRF-TOKEN")).toBe("test-csrf");
});
it("独立静态域名不改变扫码、授权与接口所属的 H5 目录", () => {
  // 共享域名只代理业务入口；公众号会话不能跟随静态资源基地址离开当前域名。
  vi.stubEnv("MODE", "hwpx"); vi.stubEnv("BASE_URL", "https://hwpx.vdian.cc/h5-assets/");
  expect(appBase()).toBe("/hwpx/");
  expect(appPath("registration/token")).toBe("/hwpx/registration/token");
  expect(appPath("api/v1/public/wechat/start")).toBe("/hwpx/api/v1/public/wechat/start");
  expect(appPath("api/v1/public/check-ins/token")).toBe("/hwpx/api/v1/public/check-ins/token");
});
