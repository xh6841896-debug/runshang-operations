import { afterEach } from "vitest";

// 清除上一个组件挂载的 DOM，保证测试之间互不影响。
afterEach(() => {
  document.body.innerHTML = "";
});
