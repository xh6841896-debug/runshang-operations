import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import RegionPicker from "../src/components/RegionPicker.vue";

// 通过真实按钮与搜索验证地区业务语义，不依赖浮层库内部编码或静默改写历史数据。
const mounted: ReturnType<typeof mount>[] = [];
const create = (modelValue = "", disabled = false) => {
  const wrapper = mount(RegionPicker, { props: { modelValue, disabled }, attachTo: document.body, global: { stubs: { teleport: true, transition: false } } });
  mounted.push(wrapper); return wrapper;
};
afterEach(() => { mounted.splice(0).forEach(wrapper => wrapper.unmount()); });
async function open(wrapper: ReturnType<typeof mount>) {
  await wrapper.get("input").trigger("click"); await flushPromises();
}
function button(wrapper: ReturnType<typeof mount>, name: string) {
  const found = wrapper.findAll("button").find(item => item.text() === name);
  if (!found) throw new Error("未找到地区按钮：" + name);
  return found;
}

describe("地区选择器", () => {
  it("回显历史自由文本和唯一旧城市名称时不会静默改写", async () => {
    const wrapper = create("自定义服务区域");
    expect(wrapper.get("input").element.value).toBe("自定义服务区域");
    await open(wrapper);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    await wrapper.setProps({ modelValue: "福州市" });
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });

  it("逐级选区县，清空时提交空字符串", async () => {
    const wrapper = create();
    await open(wrapper);
    await button(wrapper, "福建省").trigger("click");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    await button(wrapper, "福州市").trigger("click");
    await button(wrapper, "鼓楼区").trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([["福建省 / 福州市 / 鼓楼区"]]);
    await wrapper.setProps({ modelValue: "福建省 / 福州市 / 鼓楼区" });
    await wrapper.get('[aria-label="清空地区"]').trigger("click");
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([""]);
  });

  it("允许明确提交省级或市级地区，浏览层级时不立即覆盖原值", async () => {
    const wrapper = create();
    await open(wrapper); await button(wrapper, "福建省").trigger("click");
    await button(wrapper, "选择此地区").trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([["福建省"]]);
    await wrapper.setProps({ modelValue: "福建省" }); await open(wrapper);
    await button(wrapper, "福州市").trigger("click"); await button(wrapper, "选择此地区").trigger("click");
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["福建省 / 福州市"]);
  });

  it("重名区县搜索显示完整上级路径并仅在点选后提交", async () => {
    const wrapper = create();
    await wrapper.get("input").setValue("鼓楼区"); await flushPromises();
    const results = wrapper.findAll(".region-search-results button").map(row => row.text());
    expect(results).toContain("福建省 / 福州市 / 鼓楼区");
    expect(results).toContain("江苏省 / 南京市 / 鼓楼区");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
    await button(wrapper, "福建省 / 福州市 / 鼓楼区").trigger("click");
    expect(wrapper.emitted("update:modelValue")).toEqual([["福建省 / 福州市 / 鼓楼区"]]);
  });

  it("Escape 关闭搜索并恢复原始值，不把未点选文字保存", async () => {
    const wrapper = create("自定义服务区域");
    await wrapper.get("input").setValue("不存在地区"); await flushPromises();
    expect(wrapper.find(".region-empty").text()).toBe("没有匹配的地区");
    await wrapper.get("input").trigger("keydown", { key: "Escape" }); await flushPromises();
    expect(wrapper.get("input").element.value).toBe("自定义服务区域");
    expect(wrapper.get("input").attributes("aria-expanded")).toBe("false");
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });

  // 地区未展开时保留外层弹窗的 Escape 关闭路径。
  it("收起状态的 Escape 不拦截外层弹窗键盘事件", () => {
    const wrapper = create("福建省");
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    wrapper.get("input").element.dispatchEvent(event);
    expect(stop).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });
  it("禁用状态不允许修改或清空地区", async () => {
    const wrapper = create("福建省", true);
    expect(wrapper.get("input").attributes("disabled")).toBeDefined();
    expect(wrapper.find('[aria-label="清空地区"]').exists()).toBe(false);
    expect(wrapper.emitted("update:modelValue")).toBeUndefined();
  });
});
