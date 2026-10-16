import { createPinia, setActivePinia } from "pinia";
import { ElSelect } from "element-plus";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { resourceApi } from "../src/api/resources";
import ResourcePicker from "../src/components/projects/ResourcePicker.vue";

vi.mock("../src/api/resources", async original => ({ ...await original<typeof import("../src/api/resources")>(), resourceApi: { list: vi.fn(), projectOptions: vi.fn() } }));

/** 项目负责人只查询项目授权的最小资源目录，不通过全局主档接口获取联系人或修改权限。 */
describe("项目资源选择的授权边界", () => {
  beforeEach(() => { vi.clearAllMocks(); setActivePinia(createPinia()); vi.mocked(resourceApi.projectOptions).mockResolvedValue({ items: [{ id: "enterprise-a", kind: "ENTERPRISE", name: "甲企业", region: "福建", status: "ACTIVE" }], page: 0, total: 1 }); vi.mocked(resourceApi.list).mockResolvedValue({ items: [], page: 0, total: 0 }); });
  it("项目内搜索使用当前项目范围，最小目录结果可以正常选中", async () => {
    const wrapper = mount(ResourcePicker, { props: { projectId: "project-a", kind: "ENTERPRISE", label: "目标企业", modelValue: null } });
    await wrapper.getComponent(ElSelect).props("remoteMethod")!("甲"); await flushPromises();
    expect(resourceApi.projectOptions).toHaveBeenCalledWith("project-a", "ENTERPRISE", "甲", 0, 25); expect(resourceApi.list).not.toHaveBeenCalled();
    wrapper.getComponent(ElSelect).vm.$emit("change", "enterprise-a"); expect(wrapper.emitted("update:modelValue")).toEqual([["enterprise-a"]]); wrapper.unmount();
  });
  it("共享主档管理未提供项目范围时继续使用原来的授权接口", async () => {
    const wrapper = mount(ResourcePicker, { props: { kind: "ENTERPRISE", label: "目标企业", modelValue: null } });
    wrapper.getComponent(ElSelect).vm.$emit("visible-change", true); await flushPromises();
    expect(resourceApi.list).toHaveBeenCalledWith("ENTERPRISE", "", 0, 25); expect(resourceApi.projectOptions).not.toHaveBeenCalled(); wrapper.unmount();
  });
});
