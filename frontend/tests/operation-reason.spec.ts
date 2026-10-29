import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import OperationReason from "../src/components/OperationReason.vue";

// 异常操作原因可直接点选，选择不填写后不能把旧补充文字继续发送给审计。
describe("optional exception reasons", () => {
  it("combines a selected reason and optional detail, and clears explicitly", async () => {
    const wrapper = mount(OperationReason, { props: { modelValue: "", options: ["重复档案"] } });
    await wrapper.get("select").setValue("重复档案");
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["重复档案"]);
    await wrapper.findAll("label").find(label=>label.text().startsWith("补充说明"))!.get("input").setValue("人工核对");
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["重复档案；人工核对"]);
    await wrapper.get("select").setValue("");
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([""]);
  });
});
