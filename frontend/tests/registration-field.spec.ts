import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import Field from "../src/components/projects/RegistrationFieldInput.vue";
import { defaultRegistration, type RegistrationField } from "../src/api/registration-pages";

/** 同一渲染器覆盖预览和真实填写；多选按数组提交，文案始终转义。 */
describe("registration configured fields",()=> {
  it("retains phone semantics and emits an accessible value",async()=> { const field=defaultRegistration().fields.find(f=>f.id==="phone")!; const wrapper=mount(Field,{props:{field}}); expect(wrapper.get("input").attributes("type")).toBe("tel"); expect(wrapper.get("input").attributes("pattern")).toBe("1[3-9][0-9]{9}"); await wrapper.get("input").setValue("13800004001"); expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["13800004001"]); });
  it("renders untrusted labels as text and emits checkbox selections",async()=> { const field:RegistrationField={id:"custom_test1234",scope:"PERSON",label:"<script>alert(1)</script>",type:"CHECKBOX",required:true,placeholder:"",options:["午餐","晚餐"]}; const wrapper=mount(Field,{props:{field,modelValue:[]}}); expect(wrapper.find("script").exists()).toBe(false); await wrapper.findAll("input")[0]!.setValue(true); expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([["午餐"]]); });
});
