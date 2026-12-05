import { onBeforeUnmount, ref, watch, type Ref } from "vue";
import { raceApi, type RaceSession } from "../api/races";
import { appPath } from "../app-path";

/** 两块侧屏共用同一份 1280×1152 主视觉；场次自定义图仍独立签名、独立覆盖。 */
const sideVisual=appPath("race-engine/visuals/side-screen-trade.png");
export const defaultRaceBackgrounds=()=>({left:sideVisual,right:sideVisual});

/** 私有背景签名只留在内存；更新、换场或清除背景时先恢复两块屏自己的默认图。 */
export function useRaceBackgrounds(session: Ref<RaceSession | undefined>) {
  const backgrounds = ref(defaultRaceBackgrounds()), backgroundError = ref("");
  let generation = 0, stopped = false, timer: ReturnType<typeof setTimeout>;
  watch([() => session.value?.id, () => session.value?.state.leftBackground, () => session.value?.state.rightBackground], async () => {
    const current = ++generation; clearTimeout(timer); backgrounds.value = defaultRaceBackgrounds(); backgroundError.value = "";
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
