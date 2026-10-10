import { effectScope } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { useTransientMessage } from "../src/composables/useTransientMessage";

// 成功提示既要自动消失，也不能让上次保存的计时器提前清除新一次反馈。
afterEach(() => vi.useRealTimers());
it("成功反馈自动收起，重复相同提示重新计时", () => {
  vi.useFakeTimers();
  const scope = effectScope(), notice = scope.run(useTransientMessage)!;
  notice.value = "已保存";
  vi.advanceTimersByTime(3000);
  notice.value = "已保存";
  vi.advanceTimersByTime(3000);
  expect(notice.value).toBe("已保存");
  vi.advanceTimersByTime(500);
  expect(notice.value).toBe("");
  scope.stop();
});
it("组件卸载后清理未结束的提示计时器", () => {
  vi.useFakeTimers();
  const scope = effectScope(), notice = scope.run(useTransientMessage)!;
  notice.value = "已创建";
  expect(vi.getTimerCount()).toBe(1);
  scope.stop();
  expect(vi.getTimerCount()).toBe(0);
});
