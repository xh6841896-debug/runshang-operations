import { createPinia, setActivePinia } from "pinia";
import { ElSelect } from "element-plus";
import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { emptyProfile, resourceApi } from "../src/api/resources";
import ResourcePicker from "../src/components/projects/ResourcePicker.vue";
import ResourceFields from "../src/components/projects/ResourceFields.vue";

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

/** 主档和流程内新增共享字段：简化显示时不丢弃未展开资料，也不隐藏必须填写的类型约束。 */
describe("资源字段的常用资料与补充资料", () => {
  it("企业联系方式直接可填，未展开的旧资料在编辑常用字段时保持原值", async () => {
    const draft = { name:"历史企业", region:"福建省", profile:{ ...emptyProfile(), contact:"原联系人", address:"旧地址", businessStatus:"正常经营", notes:"历史备注", resourceType:"旧分类" }, status:"DISABLED", duplicateReviewed:false };
    const wrapper = mount(ResourceFields, { props:{ kind:"ENTERPRISE", modelValue:draft }, global:{ stubs:{RegionPicker:true} } });
    expect(wrapper.findAll("details")).toHaveLength(1);
    expect(wrapper.get("summary").text()).toBe("更多资料（选填）");
    expect(wrapper.get("details").attributes("open")).toBeUndefined();
    const contact = wrapper.get('input[name="profile.contact"]');
    expect(contact.element.closest("details")).toBeNull();
    expect(wrapper.get('input[name="profile.phone"]').element.closest("details")).toBeNull();
    await contact.setValue("新联系人");
    expect(draft).toMatchObject({ status:"DISABLED", duplicateReviewed:false, profile:{contact:"新联系人",address:"旧地址",businessStatus:"正常经营",notes:"历史备注",resourceType:"旧分类"} });
    wrapper.unmount();
  });
  it("场地地址与类型、讲师类型始终可见并保留必填约束", () => {
    for (const kind of ["VENUE", "LECTURER"] as const) {
      const wrapper = mount(ResourceFields, { props:{ kind, modelValue:{name:"",region:"",profile:emptyProfile(),status:"ACTIVE",duplicateReviewed:false} }, global:{stubs:{RegionPicker:true,VenueSketch:true}} });
      const required = kind === "VENUE" ? wrapper.findAll('input[name="profile.address"],input[name="profile.resourceType"]') : wrapper.findAll('input[name="profile.resourceType"]');
      expect(required).toHaveLength(2);
      for (const input of required) { expect((input.element as HTMLInputElement).required).toBe(true); expect(input.element.closest("details")).toBeNull(); }
      expect(wrapper.findAll("details")).toHaveLength(1);
      wrapper.unmount();
    }
  });
});
