import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import PasswordStrength from "../src/components/PasswordStrength.vue";
import { passwordStrength } from "../src/utils/passwordStrength";

// 验证长度边界、字符组合及可访问提示，避免短密码或汉字被误判为含特殊符号的强密码。
describe("password strength", () => {
  it.each([
    ["Ab1!xyz", "weak"], ["12345678", "weak"], ["Abcdefgh", "weak"],
    ["Abcdef12", "medium"], ["Abcdef1!", "strong"], ["Abcde12中", "medium"],
  ])("classifies a password without changing its value", (password, level) => {
    expect(passwordStrength(password)).toBe(level);
  });

  it("shows strength in text as well as color and hides an empty value", async () => {
    const wrapper = mount(PasswordStrength, { props: { password: "" } });
    expect(wrapper.find('[role="status"]').exists()).toBe(false);
    await wrapper.setProps({ password: "Abcdef1!" });
    expect(wrapper.get('[role="status"]').text()).toBe("强度：强");
    expect(wrapper.get('[role="status"]').classes()).toContain("strong");
    expect(wrapper.findAll(".filled")).toHaveLength(3);
  });
});
