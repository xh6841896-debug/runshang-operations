import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import PageState from "../src/components/PageState.vue";

// 验证通用状态组件的无障碍语义和恢复操作插槽。
describe("PageState", () => {
  // 错误状态必须被读屏器主动播报，同时保留调用方提供的操作。
  it("announces errors and keeps the recovery action available", () => {
    const wrapper = mount(PageState, {
      props: {
        kind: "error",
        title: "加载失败",
        description: "请检查网络后重试。",
      },
      slots: {
        default: "<button>重新加载</button>",
      },
    });

    expect(wrapper.attributes("role")).toBe("alert");
    expect(wrapper.get("h2").text()).toBe("加载失败");
    expect(wrapper.get("button").text()).toBe("重新加载");
  });

  // 加载状态通过 aria-busy 告知辅助技术内容尚未完成。
  it("marks loading content as busy", () => {
    const wrapper = mount(PageState, {
      props: {
        kind: "loading",
        title: "正在加载",
        description: "请稍候。",
      },
    });

    expect(wrapper.attributes("aria-busy")).toBe("true");
  });
});
