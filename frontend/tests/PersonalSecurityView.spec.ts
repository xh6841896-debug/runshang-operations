import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiRequest } from "../src/api/http";
import PersonalSecurityView from "../src/views/PersonalSecurityView.vue";

const { clearSession, replace } = vi.hoisted(() => ({ clearSession: vi.fn(), replace: vi.fn() }));
vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: vi.fn() }));
vi.mock("vue-router", () => ({ useRouter: () => ({ replace }) }));
vi.mock("../src/stores/auth", () => ({
  useAuthStore: () => ({
    user: { displayName: "测试员工", username: "qa.employee", roles: ["PROJECT_MEMBER"], passwordChangeRequired: false },
    clearSession,
  }),
}));

/** 改密测试隔离身份、路由和网络，验证密码边界与会话撤销时机，不接触任何真实账号。 */
describe("本人账号改密", () => {
  let wrapper: ReturnType<typeof mount>;
  beforeEach(() => {
    clearSession.mockReset();
    replace.mockReset().mockResolvedValue(undefined);
    vi.mocked(apiRequest).mockReset().mockResolvedValue(undefined);
    wrapper = mount(PersonalSecurityView);
  });
  afterEach(() => wrapper.unmount());

  async function fillPasswords(nextPassword: string) {
    await wrapper.get("#current-password").setValue("current-test-password");
    await wrapper.get("#new-password").setValue(nextPassword);
    await wrapper.get("#confirm-password").setValue(nextPassword);
  }

  it("拒绝字符数合格但 UTF-8 超过 72 字节的密码，且不提交接口", async () => {
    // 25 个汉字仅占 25 字符，但 UTF-8 占 75 字节，不能用 HTML maxlength 替代字节校验。
    await fillPasswords("中".repeat(25));
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.get(".field-error-message").text()).toContain("新密码过长");
    expect(wrapper.get("#new-password").attributes("aria-invalid")).toBe("true");
    expect(wrapper.text()).not.toContain("UTF-8");
    expect(wrapper.text()).not.toContain("字节");
    expect(apiRequest).not.toHaveBeenCalled();
    expect(clearSession).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("允许 8 位纯小写弱密码，服务端成功后才清空输入并撤销会话、返回登录", async () => {
    // 请求未成功时不能提前清空密码或显示已退出；强度只提供反馈，不新增字符组合限制。
    let finishRequest!: () => void;
    vi.mocked(apiRequest).mockReturnValueOnce(new Promise<void>(resolve => { finishRequest = resolve; }));
    await fillPasswords("abcdefgh");
    expect(wrapper.get(".password-strength").text()).toContain("强度：弱");
    await wrapper.get("form").trigger("submit");
    expect(apiRequest).toHaveBeenCalledExactlyOnceWith("/auth/password", {
      method: "POST",
      body: JSON.stringify({ currentPassword: "current-test-password", newPassword: "abcdefgh" }),
    });
    expect(clearSession).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
    expect(wrapper.get<HTMLInputElement>("#new-password").element.value).toBe("abcdefgh");
    finishRequest();
    await flushPromises();
    expect(clearSession).toHaveBeenCalledOnce();
    expect(replace).toHaveBeenCalledExactlyOnceWith({ name: "login", query: { reason: "security-updated" } });
    for (const id of ["current-password", "new-password", "confirm-password"]) {
      expect(wrapper.get<HTMLInputElement>(`#${id}`).element.value).toBe("");
    }
  });

  it("接口失败时保留输入并允许重试，不清除会话或跳转登录", async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new ApiError(400, "CURRENT_PASSWORD_INVALID", "当前密码不正确"));
    await fillPasswords("abcdefgh");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe("当前密码不正确");
    expect(wrapper.get<HTMLInputElement>("#current-password").element.value).toBe("current-test-password");
    expect(wrapper.get<HTMLInputElement>("#new-password").element.value).toBe("abcdefgh");
    expect(wrapper.get<HTMLInputElement>("#confirm-password").element.value).toBe("abcdefgh");
    expect(wrapper.get<HTMLButtonElement>('button[type="submit"]').element.disabled).toBe(false);
    expect(clearSession).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });
});