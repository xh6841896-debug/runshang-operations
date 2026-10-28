import { translateUi } from "../locales";
import { customRef, onScopeDispose, type Ref } from "vue";
import { ElMessage } from "element-plus";

/** 操作反馈统一浮在页面上方并自动收起，不占正文高度；关闭表单或切换路由不会中断成功反馈。 */
export function useTransientMessage(): Ref<string> {
  let message = "", timer: ReturnType<typeof setTimeout> | undefined;
  const clearTimer = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; };
  const state = customRef<string>((track, trigger) => ({
    get() { track(); return message; },
    set(value) {
      clearTimer(); message = value; trigger();
      if (value) {
        ElMessage({ message: translateUi(value), type: "success", duration: 3500, showClose: true, grouping: true, customClass: "operation-toast", offset: 24 });
        timer = setTimeout(() => { timer = undefined; message = ""; trigger(); }, 3500);
      }
    },
  }));
  onScopeDispose(clearTimer);
  return state;
}
