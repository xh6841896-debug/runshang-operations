import { onBeforeUnmount, ref, watch, type Ref } from "vue";
import { raceApi, type RaceSession } from "../api/races";

/** 背景只在内存中使用短时签名地址；更新和换场立即清旧图，失败可重连且不会把另一块屏的背景套用过来。 */
export function useRaceBackgrounds(session: Ref<RaceSession | undefined>) {
  const backgrounds = ref({ left: "", right: "" }), backgroundError = ref("");
  let generation = 0, stopped = false, timer: ReturnType<typeof setTimeout>;
  watch([() => session.value?.id, () => session.value?.state.leftBackground, () => session.value?.state.rightBackground], async () => {
    const current = ++generation; clearTimeout(timer); backgrounds.value = { left: "", right: "" }; backgroundError.value = "";
    async function load() {
      const race = session.value; if (!race || stopped || current !== generation) return;
      let lifetime = 60, failed = false;
      // 预览写请求共享 CSRF 上下文，按顺序签发；每个文件仍分别复核所属场次权限。
      for (const screen of ["left", "right"] as const) {
        const file = screen === "left" ? race.state.leftBackground : race.state.rightBackground;
        if (!file) continue;
        try {
          const preview = await raceApi.preview(race.id, file);
          if (stopped || current !== generation) return;
          backgrounds.value[screen] = preview.url; lifetime = Math.min(lifetime, preview.expiresIn);
        } catch { failed = true; }
      }
      if (!stopped && current === generation) {
        backgroundError.value = failed ? "背景暂时无法加载，正在重试" : "";
        timer = setTimeout(load, failed ? 3000 : Math.max(1000, (lifetime - 5) * 1000));
      }
    }
    await load();
  }, { immediate: true });
  onBeforeUnmount(() => { stopped = true; generation++; clearTimeout(timer); });
  return { backgrounds, backgroundError };
}
