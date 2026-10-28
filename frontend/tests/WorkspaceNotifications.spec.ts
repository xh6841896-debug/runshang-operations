import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, expect, it, vi } from "vitest";
import { reactive } from "vue";
import WorkspaceNotifications from "../src/components/workspace/WorkspaceNotifications.vue";
import { useUserPreferences } from "../src/composables/useUserPreferences";

/** 消息入口应留在当前页，展示真实授权待办；已关闭面板不接收迟到的响应。 */
const mocks = vi.hoisted(() => ({ workspace: vi.fn(), request: vi.fn(), account:0, route: { fullPath: "/projects" } }));
vi.mock("../src/stores/auth",()=>({useAuthStore:()=>({user:{id:'notifications-'+mocks.account},can:()=>true})}));
vi.mock("../src/api/execution", () => ({ executionApi: { workspace: mocks.workspace }, workTab: () => "overview", riskLabels: { CONFIRMATION: "待立项确认" } }));
vi.mock("../src/api/http", async original => ({ ...await original<typeof import("../src/api/http")>(), apiRequest: mocks.request }));
vi.mock("vue-router", () => ({ useRoute: () => reactive(mocks.route) }));
const page = { counts: [], todos: { total: 1, page: 0, items: [{ id: "confirmation", projectId: "p1", projectName: "项目甲", name: "确认项目立项", kind: "CONFIRMATION", risk: "CONFIRMATION", read: false }] } };
// 模拟下拉 reference 插槽与 visible 事件；真实定位和正文滚动由浏览器回归验证。
const popover = { props: ["visible"], emits: ["update:visible"], template: `<div><div @click="$emit('update:visible', !visible)"><slot name="reference" /></div><div v-if="visible"><button aria-label="关闭" @click="$emit('update:visible', false)">关闭</button><slot /></div></div>` };
function create() { return mount(WorkspaceNotifications, { global: { stubs: { ElPopover: popover, RouterLink: { props: ["to"], template: '<a :href="to.path"><slot /></a>' } } } }); }
beforeEach(() => { vi.resetAllMocks(); mocks.account++; mocks.route.fullPath = "/projects"; mocks.workspace.mockResolvedValue(page); });
it("点击铃铛打开消息并可标为已读，不跳转工作台", async () => {
  const wrapper = create();
  expect(mocks.workspace).not.toHaveBeenCalled();
  await wrapper.get('[aria-label="消息通知"]').trigger("click"); await flushPromises();
  expect(wrapper.find('[role="dialog"]').exists()).toBe(true);
  expect(wrapper.text()).toContain("确认项目立项");
  expect(wrapper.get("a").attributes("href")).toBe("/projects/p1");
  mocks.request.mockResolvedValue(undefined);
  await wrapper.findAll("button").find(button => button.text() === "标为已读")!.trigger("click"); await flushPromises();
  expect(JSON.parse(mocks.request.mock.calls[0]![1].body)).toEqual(expect.objectContaining({ itemId: "confirmation", kind: "CONFIRMATION", read: true }));
  wrapper.unmount();
});
it("关闭后丢弃旧请求，下次打开重新读取且撤权不残留旧消息", async () => {
  let resolve!: (result: unknown) => void;
  mocks.workspace.mockReturnValueOnce(new Promise(done => { resolve = done; }));
  const wrapper = create();
  await wrapper.get('[aria-label="消息通知"]').trigger("click");
  await wrapper.get('[aria-label="关闭"]').trigger("click");
  resolve(page); await flushPromises();
  expect(wrapper.find('[role="dialog"]').exists()).toBe(false);
  mocks.workspace.mockRejectedValueOnce(new Error("revoked"));
  await wrapper.get('[aria-label="消息通知"]').trigger("click"); await flushPromises();
  expect(wrapper.text()).not.toContain("确认项目立项");
  expect(wrapper.get('[role="alert"]').text()).toContain("消息读取失败");
  wrapper.unmount();
});

/** 分类和未读偏好只改变显示，原授权总数及业务阅读状态不被偷偷修改。 */
it('通知偏好应用到铃铛，默认保留日常执行和指标事项',async()=>{
  const preferences=useUserPreferences();expect(preferences.value.noticeKinds).toEqual(expect.arrayContaining(['EXECUTION','INDICATOR']));
  mocks.workspace.mockResolvedValue({counts:[],todos:{total:2,page:0,items:[page.todos.items[0],{...page.todos.items[0],id:'activity',kind:'ACTIVITY',name:'活动提醒',read:true}]}});
  const wrapper=create();await wrapper.get('[aria-label="消息通知"]').trigger('click');await flushPromises();expect(wrapper.text()).toContain('活动提醒');
  preferences.value.unreadOnly=true;await flushPromises();expect(wrapper.text()).not.toContain('活动提醒');expect(wrapper.text()).toContain('确认项目立项');
  preferences.value.noticeKinds=[];await flushPromises();expect(wrapper.text()).toContain('本页没有符合通知偏好的事项');expect(mocks.request).not.toHaveBeenCalled();wrapper.unmount();
});
