import { customRef, onScopeDispose, type Ref } from "vue";

/** 成功反馈在 3.5 秒后收起；重复保存会重新计时，错误和安全确认消息不使用此状态。 */
export function useTransientMessage(): Ref<string> {
  let message = "", timer: ReturnType<typeof setTimeout> | undefined;
  const clearTimer = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; };
  const state = customRef<string>((track, trigger) => ({
    get() { track(); return message; },
    set(value) {
      clearTimer(); message = value; trigger();
      if (value) timer = setTimeout(() => { timer = undefined; message = ""; trigger(); }, 3500);
    },
  }));
  onScopeDispose(clearTimer);
  return state;
}
