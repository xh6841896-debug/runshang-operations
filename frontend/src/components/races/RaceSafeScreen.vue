<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
import { defaultRaceLayout, isRaceFinal, racePhaseNames, raceTeams, type RaceState } from "../../api/races";
import RaceStage from './RaceStage.vue';
/** 校准与静态备用画面直接读取当前已授权快照，不执行计分或借浏览器存储恢复业务成绩。 */
const props=defineProps<{state:RaceState;name:string;mode:'static'|'calibration';screen:'both'|'left'|'right'}>();
const sides=computed<('left'|'right')[]>(()=>props.screen==='both'?['left','right']:[props.screen]);
const teams=computed(()=>raceTeams(props.state));
const layout=(side:'left'|'right')=>(side==='left'?props.state.leftLayout:props.state.rightLayout)||defaultRaceLayout();
</script>
<template><div class="race-safe-screen" :data-screen="screen" :class="{'calibration':mode==='calibration'}" :aria-label="mode==='calibration'?$t('屏幕校准画面'):$t('静态成绩备用画面')"><template v-if="mode==='static' && state.rulesVersion===2"><RaceStage v-for="side in sides" :key="side" :state="state" :name="name" :screen="side" :layout="layout(side)" still /></template><section v-for="side in mode==='static' && state.rulesVersion===2?[]:sides" :key="side" class="safe-side"><template v-if="mode==='calibration'"><strong>{{ side==='left'?$t("1 号屏 · 左侧"):$t("3 号屏 · 右侧") }}</strong><span>{{ layout(side).width }} × {{ layout(side).height }}</span><div class="calibration-center">＋</div><p>{{ $t("检查四边完整、圆形比例、文字清晰度") }}</p><small>{{ $t("上 ↑　　下 ↓　　左 ←　　右 →") }}</small></template><template v-else><h1>{{ name }}</h1><p>{{ $t(racePhaseNames[state.phase]) }}{{ $t(" · 静态备用") }}</p><ol><li v-for="team in teams" :key="team.no"><span>{{ team.no }} · {{ team.name }}</span><strong>{{ isRaceFinal(state)?team.round3Score:team.round2Score }}</strong></li></ol><p v-if="!teams.length">{{ $t("等待设置参赛队伍") }}</p></template></section></div></template>
<style scoped>
/* 两侧固定相同比例；校准边框、中心圆和方向标识用于现场核对，不能替代处理器实际像素配置。 */
.race-safe-screen{width:100%;aspect-ratio:20/9;display:flex;background:#092744;color:#fff;overflow:hidden}.race-safe-screen[data-screen="left"],.race-safe-screen[data-screen="right"]{aspect-ratio:10/9}.race-safe-screen>:deep(.race-native-stage){flex:1;min-width:0}.safe-side{flex:1;min-width:0;padding:3%;border:2px solid #6ab8da;font-size:clamp(12px,1.5vw,32px);overflow:auto}.safe-side h1{font-size:1.2em;margin:0;overflow-wrap:anywhere}.safe-side>p{font-size:.85em}.safe-side ol{padding:0;list-style:none;display:grid;gap:.7em}.safe-side li{display:flex;justify-content:space-between;gap:1em;border-bottom:1px solid #ffffff30;padding-bottom:.4em}.safe-side li span{overflow-wrap:anywhere}.calibration .safe-side{display:flex;align-items:center;justify-content:center;flex-direction:column;gap:1em;position:relative;border:6px solid #f5d144;background:repeating-linear-gradient(0deg,transparent 0 39px,#ffffff18 39px 40px),repeating-linear-gradient(90deg,transparent 0 39px,#ffffff18 39px 40px),#092744;overflow:hidden;text-align:center}.calibration .safe-side:nth-child(2){border-color:#69e5cc}.calibration-center{display:grid;place-items:center;border:3px solid #fff;border-radius:50%;width:3em;height:3em;font-size:1.5em}.calibration small{font-size:.7em}
</style>
