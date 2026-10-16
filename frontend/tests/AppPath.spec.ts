import { afterEach, expect, it, vi } from "vitest";
import { appPath } from "../src/app-path";
import { apiRequest, clearSecurityContext } from "../src/api/http";

/** 子目录构建的页面、API、CSRF 和授权使用同一前缀；不能因深层路由改用域名根目录。 */
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); clearSecurityContext(); });
it("root and prefixed deployments resolve paths consistently", () => {
  vi.stubEnv("BASE_URL", "/"); expect(appPath("/login")).toBe("/login");
  vi.stubEnv("BASE_URL", "/hwpx/");
  expect(appPath("/registration/token")).toBe("/hwpx/registration/token");
  expect(appPath("api/v1/public/wechat/start")).toBe("/hwpx/api/v1/public/wechat/start");
  expect(appPath("race-engine/index.html")).toBe("/hwpx/race-engine/index.html");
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
