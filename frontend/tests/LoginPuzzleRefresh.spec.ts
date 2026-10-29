import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import LoginView from "../src/views/LoginView.vue";
const mocks = vi.hoisted(() => ({ request: vi.fn(), login: vi.fn() }));
vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: mocks.request }));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => ({ login: mocks.login }) }));
vi.mock("vue-router", () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("../src/composables/useInterfaceMotion", () => ({ useInterfaceMotion: () => ({ motionEnabled: ref(true) }) }));
const puzzle = (id: string) => ({ id, background: "data:image/png;base64," + id, piece: "data:image/png;base64,piece-" + id, top: 40 });
let decode = vi.fn<() => Promise<void>>();
beforeEach(() => {
  mocks.request.mockReset(); mocks.login.mockReset().mockResolvedValue(undefined); decode.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("Image", class { src = ""; decode() { return decode(); } });
});

// DOM 模拟原生窗口的开关，让单测能精确检查成功反馈停留时间与卸载清理，而不依赖 CSS 动画计时。
async function openPuzzleWindow(wrapper: ReturnType<typeof mount>) {
  const dialog = wrapper.get("#puzzle-dialog").element as HTMLDialogElement;
  const close = vi.fn(() => { dialog.open = false; dialog.dispatchEvent(new Event("close")); });
  Object.defineProperties(dialog, {
    showModal: { configurable:true, value:() => { dialog.open = true; } },
    close: { configurable:true, value:close },
  });
  await wrapper.get("#verification-trigger").trigger("click");
  return { dialog, close };
}

describe("login puzzle success feedback", () => {
  it("keeps the check visible for 1400 ms while making the server ticket available immediately", async () => {
    vi.useFakeTimers();
    mocks.request.mockResolvedValueOnce(puzzle("success")).mockResolvedValueOnce({ ticket:"server-ticket" });
    const wrapper = mount(LoginView); await flushPromises();
    const { dialog, close } = await openPuzzleWindow(wrapper);
    await wrapper.get("#login-slide").setValue(120);
    await wrapper.get(".business-puzzle-confirm").trigger("click"); await flushPromises();
    expect(wrapper.get(".business-puzzle-success").text()).toBe("验证通过");
    expect(wrapper.find(".business-success-mark path").exists()).toBe(true);
    expect(wrapper.get(".business-submit").attributes("disabled")).toBeUndefined();
    expect(mocks.request).toHaveBeenLastCalledWith("/auth/slide", { method:"POST", body:JSON.stringify({ id:"success", position:120 }) });
    await wrapper.get("#login-slide").trigger("keydown", { key:"Enter" }); await flushPromises();
    expect(mocks.request).toHaveBeenCalledTimes(2);
    // 动画延迟只属于窗口反馈，反馈仍显示时登录已经可以使用后端原始票据。
    await wrapper.get(".business-form").trigger("submit"); await flushPromises();
    expect(mocks.login).toHaveBeenCalledWith(expect.objectContaining({ verificationTicket:"server-ticket" }));
    await vi.advanceTimersByTimeAsync(1399);
    expect(dialog.open).toBe(true); expect(close).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(dialog.open).toBe(false); expect(close).toHaveBeenCalledTimes(1);
    await wrapper.get("#verification-trigger").trigger("click");
    expect(dialog.open).toBe(false);
    wrapper.unmount();
  });

  it("cancels the pending automatic close when the user closes the success window", async () => {
    vi.useFakeTimers();
    mocks.request.mockResolvedValueOnce(puzzle("success")).mockResolvedValueOnce({ ticket:"server-ticket" });
    const wrapper = mount(LoginView); await flushPromises();
    const { close } = await openPuzzleWindow(wrapper);
    await wrapper.get(".business-puzzle-confirm").trigger("click"); await flushPromises();
    await wrapper.get('[aria-label="关闭验证窗口"]').trigger("click");
    expect(close).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(close).toHaveBeenCalledTimes(1); wrapper.unmount();
  });

  it("does not close a detached dialog after leaving the login page", async () => {
    vi.useFakeTimers();
    mocks.request.mockResolvedValueOnce(puzzle("success")).mockResolvedValueOnce({ ticket:"server-ticket" });
    const wrapper = mount(LoginView); await flushPromises();
    const { close } = await openPuzzleWindow(wrapper);
    await wrapper.get(".business-puzzle-confirm").trigger("click"); await flushPromises();
    wrapper.unmount(); await vi.advanceTimersByTimeAsync(2000);
    expect(close).not.toHaveBeenCalled();
  });

  it("refreshes a rejected challenge and keeps login blocked", async () => {
    mocks.request.mockResolvedValueOnce(puzzle("rejected")).mockRejectedValueOnce(new Error("rejected")).mockResolvedValueOnce(puzzle("retry"));
    const wrapper = mount(LoginView); await flushPromises();
    await openPuzzleWindow(wrapper);
    await wrapper.get(".business-puzzle-confirm").trigger("click"); await flushPromises();
    expect(wrapper.find(".business-puzzle-success").exists()).toBe(false);
    expect(wrapper.get(".business-submit").attributes("disabled")).toBeDefined();
    expect(wrapper.get(".business-puzzle-background").attributes("src")).toBe(puzzle("retry").background);
    expect(wrapper.get(".business-puzzle-control .business-error").text()).toContain("验证失败");
    wrapper.unmount();
  });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
// 换图必须替换真实图片并归零滑块；图片解码卡住时也必须重新开放换图入口。
describe("login puzzle refresh", () => {
  it("replaces images and resets the slider on repeated refresh", async () => {
    mocks.request.mockResolvedValueOnce(puzzle("first")).mockResolvedValueOnce(puzzle("second")).mockResolvedValueOnce(puzzle("third"));
    const wrapper = mount(LoginView); await flushPromises();
    await wrapper.get("#login-slide").setValue(120);
    await wrapper.get(".business-puzzle-actions .business-text-button").trigger("click"); await flushPromises();
    expect(wrapper.get(".business-puzzle-background").attributes("src")).toBe(puzzle("second").background);
    expect((wrapper.get("#login-slide").element as HTMLInputElement).value).toBe("0");
    await wrapper.get(".business-puzzle-actions .business-text-button").trigger("click"); await flushPromises();
    expect(wrapper.get(".business-puzzle-background").attributes("src")).toBe(puzzle("third").background);
    expect(mocks.request).toHaveBeenCalledTimes(3); wrapper.unmount();
  });
  it("allows another refresh after an image decode stalls", async () => {
    vi.useFakeTimers(); decode.mockImplementation(() => new Promise(() => {}));
    mocks.request.mockResolvedValueOnce(puzzle("stalled")).mockResolvedValueOnce(puzzle("retry"));
    const wrapper = mount(LoginView); await flushPromises();
    expect(wrapper.get(".business-puzzle-actions .business-text-button").attributes("disabled")).toBeDefined();
    await vi.advanceTimersByTimeAsync(8500); await flushPromises();
    expect(wrapper.get(".business-puzzle-actions .business-text-button").attributes("disabled")).toBeUndefined();
    expect(wrapper.get(".business-error").text()).toContain("重试");
    decode.mockResolvedValue(undefined);
    await wrapper.get(".business-puzzle-actions .business-text-button").trigger("click"); await flushPromises();
    expect(wrapper.get(".business-puzzle-background").attributes("src")).toBe(puzzle("retry").background);
    wrapper.unmount();
  });
});
