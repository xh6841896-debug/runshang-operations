import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import LoginView from "../src/views/LoginView.vue";
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: mocks.request }));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => ({ login: vi.fn() }) }));
vi.mock("vue-router", () => ({ useRoute: () => ({ query: {} }), useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("../src/composables/useInterfaceMotion", () => ({ useInterfaceMotion: () => ({ motionEnabled: ref(true) }) }));
const puzzle = (id: string) => ({ id, background: "data:image/png;base64," + id, piece: "data:image/png;base64,piece-" + id, top: 40 });
let decode = vi.fn<() => Promise<void>>();
beforeEach(() => {
  mocks.request.mockReset(); decode.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal("Image", class { src = ""; decode() { return decode(); } });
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
