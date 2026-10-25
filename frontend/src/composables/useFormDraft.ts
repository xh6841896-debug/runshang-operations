import { onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { ApiError, apiRequest } from "../api/http";
import { useAuthStore } from "../stores/auth";

interface DraftView<T> { content: T | null; revision: number; updatedAt: string | null }
interface DraftOptions<T> { key: () => string; value: () => T; apply: (value: T) => void }

/** 长表单仅向本人草稿接口保存；串行提交、修订校验与账号检查共同防止窗口间覆盖和串号。 */
export function useFormDraft<T extends object>(options: DraftOptions<T>) {
  const auth = useAuthStore();
  const employeeId = auth.user?.id;
  const available = shallowRef<T | null>(null);
  const savedAt = ref<string | null>(null);
  const status = ref<"idle" | "loading" | "saving" | "saved" | "error" | "conflict">("idle");
  const error = ref("");
  let revision = 0, ready = false, stopped = false, generation = 0;
  let key = "", baseline = "", initial = "", timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Promise<void> = Promise.resolve();
  const snapshot = () => JSON.stringify(options.value());
  const path = () => `/form-drafts/${encodeURIComponent(key)}`;
  const sameEmployee = () => Boolean(employeeId && employeeId === auth.user?.id);
  function cancelTimer() { if (timer) clearTimeout(timer); timer = undefined; }
  function report(cause: unknown) {
    status.value = cause instanceof ApiError && cause.status === 409 ? "conflict" : "error";
    error.value = cause instanceof ApiError ? cause.message : "草稿暂未保存，请重试或保持页面打开。";
  }

  /** 初始数据就绪后显式读取，已存在的草稿由员工选择恢复，不悄悄替换正式记录。 */
  async function load() {
    ready = false; cancelTimer(); await pending;
    const token = ++generation;
    key = options.key(); baseline = initial = snapshot(); revision = 0; stopped = false;
    available.value = null; savedAt.value = null; error.value = ""; status.value = "loading";
    if (!sameEmployee()) { status.value = "idle"; return; }
    try {
      const result = await apiRequest<DraftView<T>>(path());
      if (token !== generation || !sameEmployee()) return;
      revision = result.revision; savedAt.value = result.updatedAt;
      available.value = result.content;
      ready = true; status.value = "idle";
      if (!available.value && snapshot() !== baseline) schedule();
    } catch (cause) { if (token === generation) report(cause); }
  }
  function schedule() {
    cancelTimer();
    if (!ready || stopped || available.value || !sameEmployee() || status.value === "conflict") return;
    if (snapshot() !== baseline) timer = setTimeout(() => void flush(), 650);
  }
  function flush(): Promise<void> {
    cancelTimer();
    const token = generation;
    pending = pending.then(async () => {
      if (!ready || stopped || available.value || !sameEmployee() || token !== generation || status.value === "conflict") return;
      const content = snapshot();
      if (content === baseline) return;
      status.value = "saving"; error.value = "";
      try {
        const result = await apiRequest<DraftView<T>>(path(), { method: "PUT", body: JSON.stringify({ content: JSON.parse(content), revision }) });
        if (token !== generation) return;
        revision = result.revision; baseline = content; savedAt.value = result.updatedAt; status.value = "saved";
      } catch (cause) { if (token === generation) report(cause); }
    });
    return pending;
  }
  function restore() {
    if (!available.value || !sameEmployee()) return;
    options.apply(JSON.parse(JSON.stringify(available.value)) as T);
    baseline = snapshot(); available.value = null; status.value = "saved";
  }
  async function discard() {
    cancelTimer(); await pending;
    try {
      if (!sameEmployee()) return;
      await apiRequest(path() + `?revision=${revision}`, { method: "DELETE" });
      revision = 0; available.value = null; savedAt.value = null; baseline = initial; status.value = "idle";
      if (!stopped) schedule();
    } catch (cause) { report(cause); }
  }
  /** 正式提交完成后停止自动存草稿，避免异步监听把刚清理的草稿重新写回。 */
  async function clear() {
    cancelTimer(); stopped = true; await pending; await discard(); ready = false;
  }
  function reset() { baseline = snapshot(); }
  function isSaved() { return sameEmployee() && snapshot() === baseline && status.value === "saved"; }
  async function retry() {
    if (ready) return flush();
    // 首次读取失败后用户可能继续输入，重试不能把这些输入误当作无需保存的初始值。
    const before = baseline;
    await load();
    if (ready && !available.value) { baseline = before; await flush(); }
  }
  function pause() { ready = false; cancelTimer(); }
  function beforeUnload(event: BeforeUnloadEvent) {
    if (ready && !stopped && !available.value && sameEmployee() && snapshot() !== baseline) {
      event.preventDefault(); event.returnValue = "";
    }
  }
  watch(options.value, schedule, { deep: true });
  window.addEventListener("beforeunload", beforeUnload);
  onBeforeUnmount(() => {
    window.removeEventListener("beforeunload", beforeUnload);
    cancelTimer(); if (ready && !stopped && !available.value) void flush();
  });
  return { available, savedAt, status, error, load, restore, discard, clear, reset, flush, isSaved, retry, pause };
}

export type FormDraft = ReturnType<typeof useFormDraft>;
