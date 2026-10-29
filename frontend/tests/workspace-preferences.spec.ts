import { mount } from "@vue/test-utils";
import { reactive } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkspacePreferences } from "../src/composables/useWorkspacePreferences";

const session = reactive({ user: { id: "" } });
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => session }));
const Harness = { setup() { return { widgets: useWorkspacePreferences() }; }, template: '<div><input v-model="widgets.weather" data-weather type="checkbox"/><input v-model="widgets.calendar" data-calendar type="checkbox"/><input v-model="widgets.updates" data-updates type="checkbox"/></div>' };
const key = (id: string) => "runshang.workspace-widgets.v1:" + id;
let sequence = 0;

/** 路由组件可销毁重建，三个显示偏好仍按账号保留；存储只接受布尔值且不含业务或定位数据。 */
describe("工作台显示偏好持久化", () => {
  beforeEach(() => { localStorage.clear(); session.user.id = "preference-test-" + ++sequence; });
  afterEach(() => vi.restoreAllMocks());
  it("保存开关后重新挂载仍显示原设置，并同步另一个使用者", async () => {
    const first = mount(Harness), second = mount(Harness);
    await first.get("[data-calendar]").setValue(true); await first.get("[data-calendar]").setValue(false); await first.get("[data-weather]").setValue(false);
    expect(second.get("[data-calendar]").element).toHaveProperty("checked", false);
    expect(JSON.parse(localStorage.getItem(key(session.user.id))!)).toEqual({ weather: false, calendar: false, updates: false });
    first.unmount(); second.unmount();
    const reopened = mount(Harness); expect(reopened.get("[data-weather]").element).toHaveProperty("checked", false); reopened.unmount();
  });
  it("切换账号不沿用其他账号的设置，返回原账号仍保留偏好", async () => {
    const firstId = session.user.id, wrapper = mount(Harness); await wrapper.get("[data-weather]").setValue(false);
    session.user.id = firstId + "-other"; await wrapper.vm.$nextTick(); expect(wrapper.get("[data-weather]").element).toHaveProperty("checked", false);
    await wrapper.get("[data-updates]").setValue(false); session.user.id = firstId; await wrapper.vm.$nextTick();
    expect(wrapper.get("[data-weather]").element).toHaveProperty("checked", false); expect(wrapper.get("[data-updates]").element).toHaveProperty("checked", false); wrapper.unmount();
  });
  it("只读取合法布尔值，保存时剔除未知字段", async () => {
    localStorage.setItem(key(session.user.id), JSON.stringify({ weather: false, calendar: "false", latitude: 26.123456, arbitrary: "ignored" }));
    const wrapper = mount(Harness); expect(wrapper.get("[data-weather]").element).toHaveProperty("checked", false); expect(wrapper.get("[data-calendar]").element).toHaveProperty("checked", true);
    await wrapper.get("[data-updates]").setValue(true); await wrapper.get("[data-updates]").setValue(false); expect(JSON.parse(localStorage.getItem(key(session.user.id))!)).toEqual({ weather: false, calendar: true, updates: false }); wrapper.unmount();
  });
  it("浏览器存储不可用时仍允许本次显示切换", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("disabled"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("disabled"); });
    const wrapper = mount(Harness); await wrapper.get("[data-weather]").setValue(false); expect(wrapper.get("[data-weather]").element).toHaveProperty("checked", false); wrapper.unmount();
  });
});
