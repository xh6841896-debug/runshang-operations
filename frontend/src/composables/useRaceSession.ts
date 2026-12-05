import { onBeforeUnmount, ref, watch, type Ref } from "vue";
import { ApiError } from "../api/http";
import { raceApi, type RaceCommand, type RaceSession } from "../api/races";

/** 短轮询沿用每次请求的员工/项目授权；两个侧屏共用同一快照，旧响应不能覆盖新计分。 */
export function useRaceSession(id: Ref<string>) {
  const session = ref<RaceSession>(), error = ref(""), connected = ref(false), loading = ref(true), busy = ref(false);
  // 时间戳用于现场区分当前快照与最后确认画面，不把网络恢复当作计分指令自动重试。
  const lastSyncedAt = ref<number>();
  let stopped = false, generation = 0, timer: ReturnType<typeof setTimeout>, controller: AbortController | undefined;
  function acceptDetail(next: RaceSession) {
    if (next.id !== id.value || stopped) return;
    if (!session.value || next.revision > session.value.revision) session.value = next;
    else if (next.revision === session.value.revision) {
      // 成绩版本不变时也要刷新授权与撤权标记，保留已确认的成绩快照。
      session.value.canManage = next.canManage;
      session.value.canManageViewers = next.canManageViewers;
      session.value.awardPreview = next.awardPreview;
    }
  }
  function accept(next: RaceSession): boolean {
    const current=session.value;
    // 迟到的计分、校准或背景写回不能恢复已被轮询清除的场次，也不能恢复管理权限。
    if (!current || next.id!==id.value || stopped) return false;
    if (next.revision>current.revision) {
      const canManage=current.canManage && next.canManage;
      const canManageViewers=current.canManageViewers && next.canManageViewers;
      session.value={...next,canManage,canManageViewers,awardPreview:canManage?next.awardPreview:undefined};
    }
    return true;
  }
  async function refresh() {
    const current = generation, raceId = id.value;
    controller?.abort();
    const request = new AbortController(); controller = request;
    const isCurrent = () => current === generation && controller === request && !stopped;
    try {
      const next = await raceApi.detail(raceId, request.signal);
      if (!isCurrent()) return;
      acceptDetail(next); connected.value = true; lastSyncedAt.value = Date.now(); error.value = "";
    } catch (cause) {
      if (!isCurrent() || cause instanceof DOMException && cause.name === "AbortError") return;
      connected.value = false;
      error.value = cause instanceof ApiError ? cause.message : "连接中断，正在重连";
      // 权限撤销或场次不可访问时立即移除旧成绩；普通网络中断保留最后确认画面。
      if (cause instanceof ApiError && [401, 403, 404].includes(cause.status)) session.value = undefined;
    } finally { if (isCurrent()) loading.value = false; }
  }
  async function poll() {
    const current=generation;
    await refresh();
    if (!stopped && current===generation) timer = setTimeout(poll, connected.value ? 500 : 3000);
  }
  async function command(value: RaceCommand) {
    const race = session.value, current = generation;
    const isCurrent = () => current === generation && !stopped;
    if (!race?.canManage || busy.value || !connected.value) return false;
    busy.value = true;
    try {
      const next = await raceApi.command(race.id, race.revision, value);
      return isCurrent() && accept(next);
    } catch (cause) {
      if (!isCurrent()) return false;
      await refresh();
      if (!isCurrent()) return false;
      throw cause;
    } finally { if (isCurrent()) busy.value = false; }
  }
  watch(id, () => {
    generation++; clearTimeout(timer); controller?.abort(); session.value = undefined; connected.value = false; lastSyncedAt.value = undefined; loading.value = true; busy.value = false; void poll();
  }, { immediate: true });
  onBeforeUnmount(() => { stopped = true; generation++; clearTimeout(timer); controller?.abort(); });
  return { session, connected, loading, busy, error, lastSyncedAt, refresh, command, accept };
}
