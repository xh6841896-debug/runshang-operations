import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { ElCascader } from "element-plus";
import RegionPicker from "../src/components/RegionPicker.vue";

// 组件绑定必须保留旧值，并将省、市、县选择与清空操作转换成既有字符串接口。
describe("地区选择器", () => {
  it("回显旧自由文本且不会在加载表单时静默改写", () => {
    const wrapper = mount(RegionPicker, { props: { modelValue: "自定义服务区域" }, global: { stubs: { ElCascader: true } } });
    const cascader = wrapper.getComponent(ElCascader);
    expect(cascader.props("modelValue")).toEqual(["legacy-region"]);
    expect(cascader.props("options")?.[0]?.label).toBe("自定义服务区域");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    wrapper.unmount();
  });

  it("可以选省、市、区县，清空后提交空字符串", async () => {
    const wrapper = mount(RegionPicker, { props: { modelValue: "" }, global: { stubs: { ElCascader: true } } });
    const cascader = wrapper.getComponent(ElCascader);
    expect(cascader.props("props")).toMatchObject({ checkStrictly: true, emitPath: true });
    cascader.vm.$emit("update:modelValue", ["350000"]);
    cascader.vm.$emit("update:modelValue", ["350000", "350100"]);
    cascader.vm.$emit("update:modelValue", ["350000", "350100", "350102"]);
    cascader.vm.$emit("update:modelValue", null);
    expect(wrapper.emitted("update:modelValue")).toEqual([["福建省"], ["福建省 / 福州市"], ["福建省 / 福州市 / 鼓楼区"], [""]]);
    wrapper.unmount();
  });

  it("旧的唯一城市名称能够回显，仍待用户选定后才保存完整路径", () => {
    const wrapper = mount(RegionPicker, { props: { modelValue: "福州市" }, global: { stubs: { ElCascader: true } } });
    expect(wrapper.getComponent(ElCascader).props("modelValue")).toEqual(["350000", "350100"]);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    wrapper.unmount();
  });

  it("真实级联组件显示历史文字和完整区县路径", async () => {
    const wrapper = mount(RegionPicker, { props: { modelValue: "自定义服务区域" }, attachTo: document.body });
    await flushPromises();
    expect(wrapper.get("input").element.value).toBe("自定义服务区域");
    await wrapper.setProps({ modelValue: "福建省 / 福州市 / 鼓楼区" });
    await flushPromises();
    expect(wrapper.get("input").element.value).toBe("福建省 / 福州市 / 鼓楼区");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    wrapper.unmount();
  });
});
