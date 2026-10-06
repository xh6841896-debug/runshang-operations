import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearSecurityContext } from "../src/api/http";
import { useAuthStore } from "../src/stores/auth";

// 固定的最小员工视图，用于隔离测试前端状态转换而不是后端数据。
const user = {
  id: "9c50a1aa-e94e-4bd8-9965-0c67a745f269",
  departmentId: "0c9e66c7-eb72-4f4f-a16c-d2e2fab1112f",
  username: "linjingli",
  displayName: "林经理",
  roles: ["PROJECT_MANAGER"],
  permissions: ["workspace:view", "project:read"],
  passwordChangeRequired: false,
};

// 构造与真实后端一致的统一响应外壳。
function response<T>(data: T) {
  return Promise.resolve(new Response(JSON.stringify({
    code: "OK",
    message: "操作成功",
    data,
    timestamp: new Date().toISOString(),
    requestId: "request-test-001",
  }), { status: 200, headers: { "Content-Type": "application/json" } }));
}

// 验证登录后的会话恢复、CSRF 刷新和权限查询。
describe("auth store", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    clearSecurityContext();
    vi.restoreAllMocks();
  });

  // 第一次响应是登录结果，第二次响应是紧接着刷新的 CSRF 令牌。
  it("uses the backend session response and exposes permissions", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockImplementationOnce(() => response(user))
      .mockImplementationOnce(() => response({
        headerName: "X-XSRF-TOKEN",
        parameterName: "_csrf",
        token: "csrf-token",
      }));
    const auth = useAuthStore();

    await auth.login({ username: "linjingli", password: "correct-password", rememberMe: false, verificationTicket: "one-time-slide-ticket" });

    expect(auth.authenticated).toBe(true);
    expect(auth.can("project:read")).toBe(true);
    expect(auth.can("identity:manage")).toBe(false);
    expect(fetchMock).toHaveBeenNthCalledWith(1, "/api/v1/auth/login", expect.objectContaining({
      method: "POST",
      credentials: "include",
    }));
  });

  // 滑动凭证无效时不能建立前端登录状态，也不能残留加载状态。
  it("keeps the user unauthenticated when slide verification fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify({ code: "SLIDE_INVALID", message: "请重新滑动" }), { status: 400 }));
    const auth = useAuthStore();
    await expect(auth.login({ username: "internal-user", password: "correct-password", rememberMe: false, verificationTicket: "expired-ticket" })).rejects.toMatchObject({ code: "SLIDE_INVALID" });
    expect(auth.authenticated).toBe(false); expect(auth.user).toBeNull(); expect(auth.loading).toBe(false);
  });
});
