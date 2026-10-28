import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, expect, it, vi } from "vitest";
import AppShell from "../src/layout/AppShell.vue";
const mocks = vi.hoisted(() => ({ logout: vi.fn(), push: vi.fn() }));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => ({ user: { displayName: "员工", roles: [] }, can: () => true, logout: mocks.logout }) }));
// 导航生命周期钩子仅由外壳使用，隔离测试不启动真正路由或后端。
vi.mock("vue-router", () => ({ useRoute: () => ({ path: "/", fullPath: "/", query: {}, meta: {} }), useRouter: () => ({ push: mocks.push, beforeEach:()=>()=>{}, afterEach:()=>()=>{}, onError:()=>()=>{} }) }));
vi.mock("../src/composables/useInterfaceMotion", () => ({ useInterfaceMotion: () => ({ motionEnabled: true }) }));
beforeEach(() => { mocks.logout.mockReset(); mocks.push.mockReset(); });
/** 使用隔离身份与业务内容验证退出边界，不访问真实账号或后端。 */
function mountShell() {
  return mount(AppShell, { global: { stubs: { ArtWorkTabs:true, ArtSettingsPanel:true, ArtSidebar:true, ArtCommunications:true, RouterView: { setup: () => ({ screen: { template: "<div>敏感业务资料</div>" } }), template: `<slot :Component="screen" :route="{path: '/'}" />` }, RouterLink: { template: "<a><slot /></a>" }, ElPopover: { template: "<div><slot /><slot name='reference' /></div>" }, WorkspaceNotifications: true, WorkspaceSearch: true, ElDrawer: true, ElDialog: true } } });
}
/** 服务端退出尚未返回时也应卸载业务页面，并以明确的登录状态告知用户。 */
it("退出处理中显示退出登录状态且隐藏业务内容", async () => {
  let complete!: () => void;
  mocks.logout.mockReturnValueOnce(new Promise<void>(resolve => { complete = resolve; }));
  const wrapper = mountShell();
  await wrapper.findAll("button").find(b => b.text().includes("退出登录"))!.trigger("click");
  expect(wrapper.get('[role="status"]').text()).toContain("正在退出登录");
  expect(wrapper.get('[role="status"]').attributes("aria-busy")).toBe("true");
  expect(wrapper.text()).not.toContain("敏感业务资料");
  expect(wrapper.find(".workspace-shell").exists()).toBe(false);
  expect(mocks.push).not.toHaveBeenCalled();
  complete(); await flushPromises();
  expect(mocks.push).toHaveBeenCalledWith({ name: "login" });
  wrapper.unmount();
});
/** 登出失败应卸载包含敏感数据的业务页面，并允许重试完成服务端会话撤销。 */
it("退出失败隐藏业务页面且重试成功后导航", async () => {
  mocks.logout.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(undefined);
  const wrapper = mountShell();
  expect(wrapper.text()).toContain("敏感业务资料");
  await wrapper.findAll("button").find(b => b.text().includes("退出"))!.trigger("click"); await flushPromises();
  expect(wrapper.text()).not.toContain("敏感业务资料"); expect(wrapper.get('[role="alert"]').text()).toContain("退出尚未完成"); expect(mocks.push).not.toHaveBeenCalled();
  await wrapper.get("button").trigger("click"); await flushPromises();
  expect(mocks.logout).toHaveBeenCalledTimes(2); expect(mocks.push).toHaveBeenCalledWith({ name: "login" });
  wrapper.unmount();
});
