import { flushPromises, mount } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import AppShell from "../src/layout/AppShell.vue";
const mocks = vi.hoisted(() => ({ logout: vi.fn(), push: vi.fn() }));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => ({ user: { displayName: "员工", roles: [] }, can: () => true, logout: mocks.logout }) }));
vi.mock("vue-router", () => ({ useRoute: () => ({ path: "/", meta: {} }), useRouter: () => ({ push: mocks.push }) }));
vi.mock("../src/composables/useInterfaceMotion", () => ({ useInterfaceMotion: () => ({ motionEnabled: true }) }));
/** 登出失败应卸载包含敏感数据的业务页面，并允许重试完成服务端会话撤销。 */
it("退出失败隐藏业务页面且重试成功后导航", async () => {
  mocks.logout.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
  const wrapper = mount(AppShell, { global: { stubs: { RouterView: { setup: () => ({ screen: { template: "<div>敏感业务资料</div>" } }), template: `<slot :Component="screen" :route="{path: '/'}" />` }, RouterLink: { template: "<a><slot /></a>" }, ElPopover: { template: "<div><slot /><slot name='reference' /></div>" }, ElDrawer: true } } });
  expect(wrapper.text()).toContain("敏感业务资料");
  await wrapper.findAll("button").find(b => b.text().includes("退出"))!.trigger("click"); await flushPromises();
  expect(wrapper.text()).not.toContain("敏感业务资料"); expect(wrapper.get('[role="alert"]').text()).toContain("退出尚未完成"); expect(mocks.push).not.toHaveBeenCalled();
  await wrapper.get("button").trigger("click"); await flushPromises();
  expect(mocks.logout).toHaveBeenCalledTimes(2); expect(mocks.push).toHaveBeenCalledWith({ name: "login" });
  wrapper.unmount();
});
