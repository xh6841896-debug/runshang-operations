import { effectScope } from "vue";
import { afterEach, expect, it, vi } from "vitest";
import { useTransientMessage } from "../src/composables/useTransientMessage";
const popup = vi.hoisted(() => vi.fn());
vi.mock("element-plus", () => ({ ElMessage: popup }));

// 成功提示既要自动消失，也不能让上次保存的计时器提前清除新一次反馈。
afterEach(() => { vi.useRealTimers(); popup.mockClear(); });
it("成功反馈自动收起，重复相同提示重新计时", () => {
  vi.useFakeTimers();
  const scope = effectScope(), notice = scope.run(useTransientMessage)!;
  notice.value = "已保存";
  expect(popup).toHaveBeenLastCalledWith(expect.objectContaining({ message: "已保存", type: "success", duration: 3500, showClose: true, customClass: "operation-toast" }));
  vi.advanceTimersByTime(3000);
  notice.value = "已保存";
  expect(popup).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(3000);
  expect(notice.value).toBe("已保存");
  vi.advanceTimersByTime(500);
  expect(notice.value).toBe("");
  scope.stop();
});
// 保存后立即关闭表单仍显示浮层；清空旧状态不能产生空提示。
it("关闭表单不会撤回成功浮层，空值不弹出提示", () => {
  const scope = effectScope(), notice = scope.run(useTransientMessage)!;
  notice.value = ""; expect(popup).not.toHaveBeenCalled();
  notice.value = "已创建"; scope.stop();
  expect(popup).toHaveBeenCalledTimes(1);
});
it("组件卸载后清理未结束的提示计时器", () => {
  vi.useFakeTimers();
  const scope = effectScope(), notice = scope.run(useTransientMessage)!;
  notice.value = "已创建";
  expect(vi.getTimerCount()).toBe(1);
  scope.stop();
  expect(vi.getTimerCount()).toBe(0);
});
