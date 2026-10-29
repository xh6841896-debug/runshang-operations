import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, expect, it, vi } from "vitest";
import RecycleBinView from "../src/views/RecycleBinView.vue";
import RecycleActionDialog from "../src/components/RecycleActionDialog.vue";
const mocks = vi.hoisted(() => ({ list: vi.fn(), trash: vi.fn(), restore: vi.fn(), message: vi.fn(), permissions: new Set<string>() }));
vi.mock("element-plus", () => ({ ElMessage: mocks.message }));
vi.mock("../src/api/recycle-bin", () => ({ recycleApi: mocks }));
vi.mock("../src/stores/auth", () => ({ useAuthStore: () => ({ user: { roles: ["PROJECT_MANAGER"] }, can: (permission: string) => mocks.permissions.has(permission) }) }));
const item = { id: "test-project", name: "已取消项目", status: "CANCELLED", revision: 2, deletedAt: "2026-10-12T01:00:00Z", deletedBy: "测试主管" };
beforeEach(() => {
  vi.clearAllMocks(); mocks.permissions = new Set(["project:read", "project:manage"]);
  mocks.list.mockResolvedValue({ items: [item], total: 12, page: 0 }); mocks.restore.mockResolvedValue(undefined); mocks.trash.mockResolvedValue(undefined);
});
// 测试真实分页控件和恢复动作；按钮不能仅改变页面文案而不提交记录版本。
it("pages through server results and restores the selected revision", async () => {
  const wrapper = mount(RecycleBinView); await flushPromises();
  expect(mocks.list).toHaveBeenLastCalledWith("PROJECT", 0, 10);
  await wrapper.findAll("button").find(button => button.text() === "下一页")!.trigger("click"); await flushPromises();
  expect(mocks.list).toHaveBeenLastCalledWith("PROJECT", 1, 10);
  await wrapper.get('.pagination-size .art-select-constraint').setValue("20"); await flushPromises();
  expect(mocks.list).toHaveBeenLastCalledWith("PROJECT", 0, 20);
  await wrapper.get('button[aria-label="恢复已取消项目"]').trigger("click"); await flushPromises();
  expect(mocks.restore).toHaveBeenCalledWith("PROJECT", item.id, 2);
  // 恢复结果浮在页面上层，正文不再插入会挤动列表的矩形消息框。
  expect(mocks.message).toHaveBeenCalledWith(expect.objectContaining({ message: "“已取消项目”已恢复。", type: "success" }));
  expect(wrapper.find(".identity-notice").exists()).toBe(false); wrapper.unmount();
});
it("shows only record categories matching existing management permissions", async () => {
  mocks.permissions = new Set(["resource:read", "resource:manage"]);
  const wrapper = mount(RecycleBinView); await flushPromises();
  expect(mocks.list).toHaveBeenCalledWith("RESOURCE", 0, 10);
  expect(wrapper.get('nav[aria-label="回收站分类"]').text()).toBe("共享资源"); wrapper.unmount();
});
it("requires explicit confirmation before moving an item", async () => {
  const wrapper = mount(RecycleActionDialog, { props: { kind: "PROJECT", id: item.id, name: item.name, revision: 2 }, global: { stubs: { ElDialog: { template: '<section><slot/><slot name="footer"/></section>' } } } });
  expect(mocks.trash).not.toHaveBeenCalled();
  await wrapper.findAll("button").find(button => button.text() === "确认移入")!.trigger("click"); await flushPromises();
  expect(mocks.trash).toHaveBeenCalledWith("PROJECT", item.id, 2); expect(wrapper.emitted("saved")).toHaveLength(1); wrapper.unmount();
});
