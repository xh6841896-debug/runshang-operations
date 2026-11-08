<script setup lang="ts">
import { computed, ref } from "vue";
import type { RacePhase, RaceState } from "../../api/races";
import { appPath } from "../../app-path";
import { defaultRaceBackgrounds } from "../../composables/useRaceBackgrounds";
import RaceWall from "./RaceWall.vue";

const versions = [["classic", "线上原版"], ["steps", "台阶动画版"], ["tiandu", "天都峰 3D 版"]] as const;
const screens = [["both", "双屏"], ["left", "1 号屏"], ["right", "3 号屏"]] as const;
const phases = [["ROUND2", "第二关榜单"], ["QUALIFIED", "五强晋级"], ["ROUND3", "第三关舞台"], ["AWARDS", "颁奖"]] as const;
const open = ref(false), version = ref<(typeof versions)[number][0]>("classic"), screen = ref<(typeof screens)[number][0]>("both");
const wall = ref<HTMLElement>(), revision = ref(0), backgrounds = defaultRaceBackgrounds();

// 演示用固定队伍和内存分数；不读取真实场次，也不会发出计分或换场请求。
const state = ref<RaceState>({
  rulesVersion: 2, phase: "ROUND2", finalists: [1, 2, 3, 4, 5], finishers: [], reducedMotion: false,
  leftBackground: null, rightBackground: null,
  teams: Array.from({length: 10}, (_, i) => ({
    no: i + 1, name: `演示队伍 ${String(i + 1).padStart(2, "0")}`, round2Score: 180 - i * 10, round3Score: 0,
  })),
});
const variantUrl = computed(() => appPath(`race-engine/variants/index.html?${new URLSearchParams({variant: version.value})}`));
function changePhase(phase: RacePhase) {
  if (phase === state.value.phase) return;
  state.value.phase = phase;
  if (phase === "ROUND3") state.value.teams.forEach(team => team.round3Score = 0);
  if (phase === "AWARDS") {
    state.value.finishers = [1, 2];
    state.value.teams.slice(0, 5).forEach((team, i) => team.round3Score = [100, 100, 80, 60, 40][i]!);
  } else state.value.finishers = [];
  revision.value++;
}
function demoScore() {
  const team = state.value.teams[2]!;
  if (state.value.phase === "ROUND2") team.round2Score += 30;
  else team.round3Score = Math.min(100, team.round3Score + 30);
  revision.value++;
}
</script>

<template>
  <section class="race-preview" aria-label="赛事大屏版本预览">
    <div class="race-preview-head">
      <div><h2>版本预览</h2><p>比较三种舞台效果，可用演示队伍试播和计分。</p></div>
      <button type="button" class="secondary-action" :aria-expanded="open" @click="open = !open">{{ open ? "收起预览" : "打开版本预览" }}</button>
    </div>
    <template v-if="open">
      <div class="race-preview-tools" role="group" aria-label="展示版本">
        <button v-for="[id, label] in versions" :key="id" type="button" class="secondary-action" :aria-pressed="version === id" @click="version = id">{{ label }}</button>
      </div>
      <template v-if="version === 'classic'">
        <div class="race-preview-tools">
          <button v-for="[id, label] in phases" :key="id" type="button" class="secondary-action" :aria-pressed="state.phase === id" @click="changePhase(id)">{{ label }}</button>
          <button v-if="state.phase === 'ROUND2' || state.phase === 'ROUND3'" type="button" class="secondary-action" @click="demoScore">演示 03 队 +30</button>
        </div>
        <div class="race-preview-tools" role="group" aria-label="预览屏幕">
          <button v-for="[id, label] in screens" :key="id" type="button" class="secondary-action" :aria-pressed="screen === id" @click="screen = id">{{ label }}</button>
          <button type="button" class="secondary-action" @click="wall?.requestFullscreen().catch(() => {})">全屏预览</button>
        </div>
        <div ref="wall" class="race-preview-wall" :data-preview-screen="screen">
          <RaceWall :state="state" :backgrounds="backgrounds" name="演示比赛" :screen="screen" :revision="revision" />
        </div>
      </template>
      <iframe v-else :key="version" class="race-preview-frame" :src="variantUrl" :title="version === 'steps' ? '台阶动画版' : '天都峰 3D 版'" allow="fullscreen" />
    </template>
  </section>
</template>

<style scoped>
/* 沿用管理端按钮与配色；独立预览只在展开时加载，避免影响正式场次列表。 */
.race-preview{padding:16px;border:1px solid var(--rs-border,#d9e1ec);border-radius:10px;margin-bottom:16px}
.race-preview-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.race-preview-head h2{font-size:16px;margin:0 0 5px}
.race-preview-head p{font-size:13px;margin:0;color:var(--rs-text-muted,#617184)}
.race-preview-tools{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.race-preview-tools [aria-pressed="true"]{border-color:#3777ce;color:#245aab;background:#dfeeff}
.race-preview-frame{display:block;width:100%;height:clamp(540px,78vh,950px);border:0;border-radius:6px;background:#0b1018}
.race-preview-wall:not([data-preview-screen="both"]){max-width:720px;margin:auto}
.race-preview-wall:fullscreen{display:grid;place-items:center;background:#000;max-width:none}
.race-preview-wall:fullscreen :deep(.race-wall){width:min(100vw,calc(100vh * 20 / 9))}
.race-preview-wall:fullscreen:not([data-preview-screen="both"]) :deep(.race-wall){width:min(100vw,calc(100vh * 10 / 9))}
</style>
