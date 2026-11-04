<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed, onBeforeUnmount, ref, watch } from "vue";
import { raceApi, type RacePlaybackStatus } from "../../api/races";

/** 播放端状态独立于成绩写入结果；诊断失败只提示未知，不将后台保存成功误报为实体屏已更新。 */
const props=defineProps<{id:string;revision:number}>();
const data=ref<RacePlaybackStatus>(),error=ref("");
let timer:ReturnType<typeof setTimeout>,generation=0,stopped=false;
watch(()=>props.id,()=>{
  const current=++generation;clearTimeout(timer);data.value=undefined;
  async function poll() {
    try { const result=await raceApi.playbackStatus(props.id);if(!stopped && generation===current){data.value=result;error.value="";} }
    catch { if(!stopped && generation===current){data.value=undefined;error.value="播放端状态暂不可查询，不能确认现场画面已更新。";} }
    finally { if(!stopped && generation===current)timer=setTimeout(poll,2000); }
  }
  void poll();
},{immediate:true});
onBeforeUnmount(()=>{stopped=true;generation++;clearTimeout(timer);});
const players=computed(()=>data.value?.players || []);
function label(player:RacePlaybackStatus["players"][number]) {
  if(!player.online)return "已离线";
  if(!player.playback.visible)return "页面在后台，请切回前台";
  if(player.playback.state==='ERROR')return "播放异常，需要检查";
  if(player.playback.state==='CALIBRATION')return "正在校准屏幕";
  if(player.playback.state==='STATIC')return "静态备用画面";
  if(player.playback.state==='EMPTY')return "等待设置参赛队伍";
  if(player.playback.state!=='READY')return "正在准备影片和画面";
  if(player.playback.appliedRevision<props.revision)return `等待应用最新成绩（已应用 v${player.playback.appliedRevision}）`;
  return "已应用最新快照";
}
</script>
<template><section class="race-playback-status" :aria-label="$t('播放电脑状态')"><div class="race-section-heading"><h2>{{ $t("播放电脑状态") }}</h2><span>{{ $t("服务端 v") }}{{ revision }}</span></div><p v-if="error" role="status">{{ $t(error) }}</p><p v-else-if="!players.length" class="race-help">{{ $t("尚未收到播放电脑报告，请在播放电脑登录并打开本场播放地址。") }}</p><ul v-else><li v-for="(player,index) in players" :key="index"><strong>{{ player.employeeName }}</strong><span>{{ label(player) }}</span><small>{{ player.playback.screen==='both'?$t("左右组合"):player.playback.screen==='left'?$t("1号屏"):$t("3号屏") }} · {{ player.playback.fullscreen?$t("已全屏"):$t("未全屏") }}{{ $t(" · 最近报告 ") }}{{ new Date(player.reportedAt).toLocaleTimeString(dateLocale(),{hour12:false}) }}</small><small v-if="player.playback.metrics">{{ $t("页面视口") }} {{ player.playback.metrics.viewportWidth }} × {{ player.playback.metrics.viewportHeight }} CSS px · {{ $t("设备像素比") }} {{ player.playback.metrics.pixelRatio }}</small></li></ul><p class="race-help">{{ $t("仅统计独立播放页，控制台预览不算播放电脑。15 秒无报告标为离线；网页状态仍需配合现场实屏检查。") }}</p></section></template>
<style scoped>
/* 状态区靠近控制动作，信息换行展示，避免窄屏表格挤压计分按钮。 */
.race-playback-status{padding:18px;border:1px solid var(--rs-border);border-radius:9px;background:var(--rs-surface);margin:18px 0}.race-playback-status ul{list-style:none;padding:0;margin:0}.race-playback-status li{display:flex;gap:14px;align-items:center;flex-wrap:wrap;padding:12px 0;border-bottom:1px solid var(--rs-border);font-size:var(--rs-font-size-body)}.race-playback-status small{color:var(--rs-text-secondary)}
</style>
