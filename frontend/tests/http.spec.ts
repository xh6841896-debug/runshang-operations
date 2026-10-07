import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest } from "../src/api/http";

// 从实际请求入口验证网关非 JSON 错误与业务错误，确保页面得到准确状态且无 HTML 泄漏。
describe("HTTP error responses", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [404, "请求的页面或接口不存在"],
    [405, "该接口不支持此请求方式"],
    [502, "暂时无法连接服务，请稍后重试"],
    [503, "服务暂时不可用，请稍后重试"],
    [504, "服务响应超时，请稍后重试"],
  ])("reports non-JSON HTTP %i safely", async (status, message) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>proxy error</html>", { status: Number(status) })));
    await expect(apiRequest("/projects")).rejects.toMatchObject({ status, code: "HTTP_ERROR", message });
  });

  it("preserves the business code and request identifier", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      code: "PROJECT_REVISION_CONFLICT", message: "项目已更新，请刷新后重试", requestId: "request-123", data: null,
    }), { status: 409 })));
    await expect(apiRequest("/projects")).rejects.toMatchObject({ status: 409, code: "PROJECT_REVISION_CONFLICT", message: "项目已更新，请刷新后重试", requestId: "request-123" });
  });

  it("still rejects an invalid successful response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("invalid JSON", { status: 200 })));
    await expect(apiRequest("/projects")).rejects.toMatchObject({ status: 200, code: "INVALID_RESPONSE" });
  });

  // 网关即使返回合法的空 JSON，仍应报告 HTTP 故障，不能变成前端 TypeError。
  it("handles a null JSON error without losing its status", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("null", { status: 503 })));
    await expect(apiRequest("/projects")).rejects.toMatchObject({ status: 503, message: "服务暂时不可用，请稍后重试" });
  });
});
