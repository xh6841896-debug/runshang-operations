import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { reactive } from "vue";
import { createMemoryHistory, createRouter } from "vue-router";
import App from "../src/App.vue";
import SettingsView from "../src/views/SettingsView.vue";

const state = vi.hoisted(() => ({ auth: undefined as any }));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => state.auth }));
vi.mock("../src/views/PersonalSecurityView.vue", () => ({ default: { props: ["embedded"], template: '<form aria-label="修改密码"><input aria-label="当前密码" type="password" /></form>' } }));

/** 设置回归使用隔离员工与内存路由，确认真实导航出口和账号偏好，不修改任何业务接口。 */
describe("设置中心", () => {
  let account = 0;
  beforeEach(() => {
    account++;
    state.auth = reactive({ user: { id: `settings-test-${account}`, displayName: "设置测试", roles: ["PROJECT_MEMBER"] }, authenticated: true, can: (permission: string) => ["workspace:view", "project:read"].includes(permission) });
  });
  async function render(path = "/settings") {
    const router = createRouter({ history: createMemoryHistory(), routes: [
      { path: "/settings", name: "settings", component: SettingsView },
      { path: "/settings/security", name: "settings-security", component: SettingsView },
      { path: "/admin/identity", component: { template: "<div>身份管理</div>" } },
      { path: "/login", name: "login", meta: { public: true }, component: { template: "<div>登录</div>" } },
      { path: "/registration/:token", meta: { public: true }, component: { template: "<div>报名</div>" } },
      { path: "/race-display/:id", name: "race-display", component: { template: "<div>赛事舞台</div>" } },
      { path: "/:all(.*)*", component: { template: "<div />" } },
    ] });
    await router.push(path); await router.isReady();
    const wrapper = mount(App, { global: { plugins: [router] }, attachTo: document.body });
    await flushPromises();
    return { wrapper, router };
  }

  it("账号与密码保留设置分类并有明确的上级出口，浏览器返回恢复外观页", async () => {
    const { wrapper, router } = await render();
    await wrapper.get('nav[aria-label="设置分类"] a[href="/settings/security"]').trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.path).toBe("/settings/security");
    expect(wrapper.get('nav[aria-label="设置分类"] a[aria-current="page"]').text()).toBe("账号与密码");
    expect(wrapper.find('form[aria-label="修改密码"]').exists()).toBe(true);
    expect(wrapper.get('a.settings-inline-back').attributes("href")).toBe("/settings");
    await wrapper.get('a.settings-inline-back').trigger("click"); await flushPromises();
    expect(wrapper.get('h2').text()).toBe("外观");
    router.back(); await flushPromises();
    expect(wrapper.get('h2').text()).toBe("账号与密码");
    wrapper.unmount();
  });

  // 恢复用户原有 classic 偏好，切换只更新当前员工的本地样式，不改变管理权限。
  it("原系统与黑白外观可即时切换，并保存当前员工的选择", async () => {
    localStorage.setItem(`runshang.appearance.v1:${state.auth.user.id}`, "classic");
    const { wrapper } = await render();
    expect(document.documentElement.dataset.appearance).toBe("classic");
    expect(wrapper.findAll('input[name="appearance"]')).toHaveLength(2);
    expect((wrapper.get('input[value="classic"]').element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.find('.appearance-preview[data-preview="vercel"] .preview-project').exists()).toBe(true);
    expect(wrapper.find('.appearance-preview[data-preview="classic"] .preview-card').exists()).toBe(true);
    await wrapper.get('input[value="linear"]').setValue();
    expect(wrapper.find('.settings-document').exists()).toBe(true);
    expect(document.documentElement.dataset.appearance).toBe("vercel");
    expect(localStorage.getItem(`runshang.appearance.v1:${state.auth.user.id}`)).toBe("linear");
    expect(wrapper.get('[role="status"]').text()).toBe("已自动保存");
    expect(wrapper.find('.settings-management').exists()).toBe(false);
    wrapper.unmount();
  });

  it("账号切换及退出不串用外观，未知旧值默认黑白主题", async () => {
    const first = { ...state.auth.user };
    localStorage.setItem(`runshang.appearance.v1:${first.id}`, "unknown-theme");
    const { wrapper } = await render();
    expect(document.documentElement.dataset.appearance).toBe("vercel");
    await wrapper.get('input[value="classic"]').setValue();
    state.auth.user = { ...first, id: first.id + "-other" }; await flushPromises();
    expect(document.documentElement.dataset.appearance).toBe("vercel");
    expect(localStorage.getItem(`runshang.appearance.v1:${state.auth.user.id}`)).toBeNull();
    state.auth.user = first; await flushPromises();
    expect(document.documentElement.dataset.appearance).toBe("classic");
    state.auth.user = null; state.auth.authenticated = false; await flushPromises();
    expect(document.documentElement.dataset.appearance).toBe("vercel");
    wrapper.unmount();
  });

  it("登录和公众页面保持新设计，赛事舞台与员工外观互不影响", async () => {
    localStorage.setItem(`runshang.appearance.v1:${state.auth.user.id}`, "classic");
    const { wrapper, router } = await render();
    for (const path of ["/login", "/registration/example"]) {
      await router.push(path); await flushPromises();
      expect(document.documentElement.dataset.appearance).toBe("vercel");
    }
    await router.push("/settings"); await flushPromises();
    await wrapper.get('input[value="linear"]').setValue();
    await router.push("/race-display/example"); await flushPromises();
    expect(document.documentElement.dataset.appearance).toBe("classic");
    await router.push("/settings"); await flushPromises();
    expect(document.documentElement.dataset.appearance).toBe("vercel");
    wrapper.unmount();
  });

  it("普通员工不能从设置获得管理入口，手填分类地址也不显示管理链接", async () => {
    const { wrapper } = await render("/settings?section=management");
    expect(wrapper.find('.settings-management').exists()).toBe(false);
    expect(wrapper.text()).toContain("当前账号没有可管理的系统配置");
    expect(wrapper.find('a[href*="fromSettings"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it("有权限的管理入口携带固定设置上下文，工作台偏好复用当前账号开关", async () => {
    state.auth.user.roles = ["SYSTEM_ADMIN"];
    state.auth.can = (permission: string) => ["identity:manage", "template:manage"].includes(permission);
    const { wrapper, router } = await render("/settings?section=management");
    expect(wrapper.get('a[href="/admin/identity?fromSettings=1"]').text()).toContain("组织与权限");
    expect(wrapper.find('a[href*="/templates"]').exists()).toBe(false);
    await router.push("/settings?section=workspace"); await flushPromises();
    await wrapper.get('input[aria-label="天气"]').setValue(false);
    expect(JSON.parse(localStorage.getItem(`runshang.workspace-widgets.v1:${state.auth.user.id}`) || "{}").weather).toBe(false);
    expect(wrapper.get('a[href="/"]').text()).toBe("返回工作空间");
    wrapper.unmount();
  });
});
