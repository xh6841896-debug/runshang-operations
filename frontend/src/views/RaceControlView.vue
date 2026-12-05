<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale, translateUi } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { useWorkspaceTrail } from "../composables/useWorkspaceNavigation";
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { raceApi, racePhaseNames, raceTeams, isRaceFinal, round2Complete, type RaceCommand, type RaceHistory } from "../api/races";
import { useRaceSession } from "../composables/useRaceSession";
import { useRaceBackgrounds } from "../composables/useRaceBackgrounds";
import PageState from "../components/PageState.vue";
import RaceEditor from "../components/races/RaceEditor.vue";
import RaceScorePanel from "../components/races/RaceScorePanel.vue";
import RacePreflightPanel from "../components/races/RacePreflightPanel.vue";
import RacePlaybackStatus from "../components/races/RacePlaybackStatus.vue";
import RaceBackgroundPanel from "../components/races/RaceBackgroundPanel.vue";
import RaceViewersDialog from "../components/races/RaceViewersDialog.vue";
import ActionMenu from "../components/ActionMenu.vue";
import "../styles/identity.css";
import "../styles/races.css";

/** 控制台与独立播放页通过服务端快照同步；写失败先复核最新状态，不自动重放计分或覆盖他人操作。 */
const route=useRoute(), router=useRouter(), id=computed(()=>String(route.params.id));
// 旧演示书签也进入屏幕管理，演示和独立播放共用同一选择。
const sections=[{id:'score',name:'比赛控制'},{id:'display',name:'屏幕管理'},{id:'preflight',name:'赛前配置'},{id:'history',name:'操作记录'}];
const section=computed(()=>route.query.section==='preview' ? 'display' : route.query.section==='assets' ? 'preflight' : sections.some(item=>item.id===route.query.section) ? String(route.query.section) : 'score');
const {session,connected,loading,busy,error,lastSyncedAt,refresh,command,accept}=useRaceSession(id);
const {backgrounds,backgroundError}=useRaceBackgrounds(session);
// 控制台只补充模块层级，独立屏幕参数与数据同步逻辑保持本机实现。
useWorkspaceTrail(() => [{label:"赛事大屏",to:"/races"},{label:session.value?.name || "比赛控制台"}]);
const editing=ref<'settings'|'teams'|null>(null), uploading=ref(false), actionError=ref(""), notice=ref(""), history=ref<RaceHistory[]>([]), historyError=ref("");
const viewing=ref(false), removing=ref(false);
const disabled=computed(()=>busy.value || uploading.value || removing.value || !connected.value || !session.value?.canManage);
const latestRules=computed(()=>session.value?.state.rulesVersion===2);
const canFinishRound2=computed(()=>session.value!=null && round2Complete(session.value.state));
// 分界是否待加时由后台快照决定，裁判只能在对应步骤发出开赛或发布指令。
const finalTiebreakPending=computed(()=>session.value?.state.phase==='FINAL_REVIEW' && !!session.value.state.tiebreakTeams?.length);
const finalTiebreakNames=computed(()=>session.value?.state.teams.filter(team=>session.value?.state.tiebreakTeams?.includes(team.no)).map(team=>team.name).join('、'));
// 排名分界比较常规分与加赛分；队号稳定排序不能消除业务同分。
const tie=computed(()=>{if(!session.value || !canFinishRound2.value || !['ROUND2','ROUND2_TIEBREAK'].includes(session.value.state.phase) || session.value.state.teams.length<6)return false;const state=session.value.state,order=raceTeams(state),a=order[4]!,b=order[5]!;return a.round2Score===b.round2Score && (state.tiebreakScores?.[a.no]||0)===(state.tiebreakScores?.[b.no]||0);});
let historyRequest=0;
onBeforeUnmount(()=>{ historyRequest++; });
watch(()=>[session.value?.id,session.value?.revision],async()=>{
  const request=++historyRequest, current=id.value;
  if(!session.value) { history.value=[]; return; }
  try { const result=await raceApi.history(current); if(request===historyRequest && current===id.value) { history.value=result; historyError.value=""; } }
  catch { if(request===historyRequest) historyError.value="计分记录暂时无法读取。"; }
},{immediate:true});
watch(id,()=>{ editing.value=null; notice.value=""; actionError.value=""; history.value=[]; });
async function run(value:RaceCommand) {
  if(disabled.value || !session.value) return;
  // 晋级和换轮会改变现场画面，提交前明确列出队伍和成绩影响；正常计分仍一次点击。
  if(value.action==='QUALIFY' && !window.confirm(`确认晋级前五名？\n${raceTeams(session.value.state).slice(0,5).map(t=>`${t.no}号 ${t.name}：${t.round2Score}分`).join('\n')}\n确认后第二环节计分锁定。`))return;
  if(value.action==='START_FINAL' && !window.confirm('进入第三环节？晋级队伍本轮从 0 分开始，第二环节成绩保留。'))return;
  const confirmations:Partial<Record<RaceCommand['action'],string>>={START_TIEBREAK:finalTiebreakPending.value?'确认开始决赛加时？仅名单内的同分队伍可计分。':'结束第二轮常规计分，进入晋级分界同分队伍的加赛？',START_BUZZER:'五队必答已完成，进入 20 分多选抢答？'};
  const confirmation=confirmations[value.action];
  if(confirmation && !window.confirm(translateUi(confirmation)))return;
  if(value.action==='CONFIRM_AWARDS') {
    const {awardPreview,state}=session.value;
    if(!awardPreview)return;
    const names=(teams:number[])=>teams.map(no=>state.teams.find(team=>team.no===no)?.name).join('、');
    const groups=[['团体一等奖',awardPreview.firstPrize],['团体二等奖',awardPreview.secondPrize],['团体三等奖',awardPreview.thirdPrize]] as const;
    const result=groups.filter(([,teams])=>teams.length).map(([label,teams])=>`${translateUi(label)}：${names(teams)}`).join('\n');
    if(!window.confirm(`${translateUi('确认公布以下奖项并切换两块屏幕？')}\n\n${result}`))return;
  }
  if(value.action==='CONFIRM_AWARDS' || latestRules.value && ['QUALIFY','START_FINAL','START_TIEBREAK'].includes(value.action))value={...value,confirmed:true};
  const before=session.value.state.teams.find(t=>t.no===value.teamNo),final=isRaceFinal(session.value.state);
  const tiebreak=session.value.state.phase.endsWith('_TIEBREAK'),extraBefore=session.value.state.tiebreakScores?.[value.teamNo || 0] || 0;
  const scoreBefore=tiebreak?extraBefore:before?(final?before.round3Score:before.round2Score):0;
  actionError.value=""; notice.value="";
  try {
    if(!await command(value))return;
    const team=session.value?.state.teams.find(t=>t.no===value.teamNo),scoreAfter=tiebreak?(session.value?.state.tiebreakScores?.[value.teamNo || 0] || 0):team?(final?team.round3Score:team.round2Score):0,delta=scoreAfter-scoreBefore;
    notice.value=(value.action==='SCORE' || value.action==='JUDGE_QUESTION') && team
      ? `${String(team.no).padStart(2,'0')}号队 · ${team.name} ${delta>0?'+':''}${delta} 分，当前 ${scoreAfter} 分。服务端已保存，播放端状态请看下方确认。`
      : '比赛状态已保存，请核对播放电脑状态。';
  } catch(cause) { actionError.value=cause instanceof Error ? cause.message : '操作未确认，请核对最新成绩后再决定，系统不会自动重复计分。'; }
}
function reset(finalOnly=false) {
  if(window.confirm(finalOnly ? '清空第三环节成绩并重新开始本轮？第二环节成绩和背景保留。' : '清空两轮成绩并返回第二环节？队名与背景保留。')) void run({action:finalOnly?'RESET_FINAL':'RESET',confirmed:true});
}
async function saved() { editing.value=null; await refresh(); notice.value='比赛设置已保存。'; }
/** 删除使用弹出确认时的版本，期间有计分则提示冲突；成功后退出控制台，停止旧场次轮询。 */
async function remove() {
  if(disabled.value || !session.value) return;
  const current=session.value;
  if(!window.confirm(`删除比赛「${current.name}」？删除后场次列表和旧播放地址均不可访问，成绩及审计记录保留。`)) return;
  removing.value=true; actionError.value="";
  try { await raceApi.remove(current.id,current.revision); await router.replace('/races'); }
  catch(cause) { actionError.value=cause instanceof Error ? cause.message : '删除失败，请核对场次后重试。'; await refresh(); }
  finally { removing.value=false; }
}
const actionName=(item:RaceHistory)=>['SCORE','JUDGE_QUESTION'].includes(item.action) && item.teamName
  ? `${item.teamName} ${item.delta!>0?'+':''}${item.delta} 分`
  : (({JUDGE_QUESTION:'跳过本题',UNDO_JUDGMENT:'撤销最近一题',QUALIFY:'确认晋级',START_FINAL:'进入第三环节',RESET:'重置整场',RESET_FINAL:'重播第三环节',MOTION:'调整动态效果',START_TIEBREAK:item.phase==='FINAL_REVIEW'?'开始决赛加时':'开始晋级加赛',START_BUZZER:'进入常规抢答',NEXT_QUESTION:'完成本题',CONFIRM_AWARDS:'发布奖项'} as Record<string,string>)[item.action] || item.action);
</script>
<template><div class="race-page race-console">
  <PageState v-if="loading && !session" kind="loading" :title="$t('正在连接比赛')" />
  <PageState v-else-if="!session" kind="error" :title="$t('比赛暂不可访问')" :description="$t(error)"><button class="secondary-action" @click="refresh">{{ $t("重试连接") }}</button><RouterLink class="secondary-action" to="/races">{{ $t("返回场次列表") }}</RouterLink></PageState>
  <template v-else>
    <RouterLink class="race-back" to="/races">{{ $t("← 比赛场次") }}</RouterLink>
    <header class="race-page-heading"><div><span class="console-eyebrow">{{ $t("赛事控制台") }}</span><h1>{{ session.name }}</h1><p><span class="race-connection" :class="{online:connected}">{{ connected?$t("实时连接"):$t("连接中断") }}</span> · {{ session.state.teams.length }}{{ $t(" 支队伍 · v") }}{{ session.revision }}<span v-if="session.name.startsWith('【彩排】')">{{ $t(" · 彩排场次") }}</span></p></div><ActionMenu v-if="session.canManage" :label="$t('比赛维护')"><template #primary><span class="module-status">{{ $t(racePhaseNames[session.state.phase]) }}</span></template><button v-if="isRaceFinal(session.state)" class="secondary-action" :disabled="disabled" @click="reset(true)">{{ $t("重置第三环节") }}</button><button class="secondary-action" :disabled="disabled" @click="reset()">{{ $t("重置整场") }}</button><button class="secondary-action" :disabled="disabled" @click="remove">{{ $t("删除比赛场次") }}</button></ActionMenu></header>
    <p v-if="!session.canManage" class="race-help">{{ $t("当前账号只读，计分与配置由场次管理人员操作。") }}</p><p v-if="actionError" role="alert" class="identity-error">{{ $t(actionError) }}</p><p v-if="notice" role="status" class="race-notice">{{ $t(notice) }}</p><p v-if="!connected" role="status" class="identity-error">{{ $t("连接中断，已暂停计分。最后同步：") }}{{ lastSyncedAt?new Date(lastSyncedAt).toLocaleTimeString(dateLocale(),{hour12:false}):$t("尚未同步") }}。</p>
    <nav class="race-console-tabs" :aria-label="$t('比赛控制分区')"><RouterLink v-for="item in sections" :key="item.id" :to="{query:{section:item.id}}" :aria-current="section===item.id?'page':undefined">{{ $t(item.name) }}</RouterLink></nav>
    <template v-if="section==='score'">
      <section class="race-round-controls">
        <div>
          <span class="console-eyebrow">{{ $t("当前环节") }}</span>
          <strong>{{ $t(racePhaseNames[session.state.phase]) }}</strong>
          <p v-if="tie">{{ $t("第五、第六名同分，请处理同分后再确认晋级。") }}</p>
          <p v-else-if="session.state.phase==='QUALIFIED'">{{ $t("前五名已确认，第三环节从 0 分开始。") }}</p>
          <p v-else-if="finalTiebreakPending">{{ $t('常规赛已锁分，等待裁判开始加时。参赛队伍为 {0}。',[finalTiebreakNames]) }}</p>
          <p v-else-if="session.awardPreview">{{ $t('成绩已锁定，请核对名单并确认发布。两块屏幕继续显示比赛成绩。') }}</p>
          <p v-else-if="session.state.phase==='ROUND3_TIEBREAK'">{{ $t('决赛加时进行中。参赛队伍为 {0}。',[finalTiebreakNames]) }}</p>
          <p v-else-if="session.state.phase==='AWARDS'">{{ latestRules ? $t("比赛结束，团体一、二、三等奖已确认。") : $t("比赛结束：前两队一等奖，其余三队二等奖。") }}</p>
          <p v-else>{{ $t("按固定队号计分，两块屏幕同步读取比赛数据。") }}</p>
        </div>
        <button v-if="['ROUND2','ROUND2_TIEBREAK'].includes(session.state.phase)" class="primary-action" :disabled="disabled||!canFinishRound2||tie||session.state.teams.length<6" @click="run({action:'QUALIFY'})">{{ $t("确认前五名 → 晋级展示") }}</button>
        <button v-if="session.state.phase==='QUALIFIED'" class="primary-action" :disabled="disabled" @click="run({action:'START_FINAL'})">{{ $t("开始第三环节") }}</button>
        <template v-if="latestRules">
          <button v-if="session.state.phase==='ROUND2' && tie" class="primary-action" :disabled="disabled" @click="run({action:'START_TIEBREAK'})">{{ $t('开始晋级加赛') }}</button>
          <button v-if="finalTiebreakPending" class="primary-action" :disabled="disabled" @click="run({action:'START_TIEBREAK'})">{{ $t('开始决赛加时') }}</button>
          <button v-if="session.state.phase==='ROUND3' && session.state.finalSection==='REQUIRED'" class="primary-action" :disabled="disabled||session.state.requiredAnswered?.length!==5" @click="run({action:'START_BUZZER'})">{{ $t('必答结束 → 多选抢答') }}</button>
          <button v-if="session.state.phase==='ROUND3' && session.state.finalSection==='BUZZER' && !session.state.scenarioQuestionTypes" class="primary-action" :disabled="disabled" @click="run({action:'NEXT_QUESTION'})">{{ $t('完成本题') }} · {{ session.state.finalQuestions || 0 }} / 25</button>
        </template>
        <button v-if="session.awardPreview" class="primary-action" :disabled="disabled" @click="run({action:'CONFIRM_AWARDS'})">{{ $t('核对并发布奖项') }}</button>
      </section>
      <div class="race-control-workspace"><RaceScorePanel :session="session" :disabled="disabled" @command="run" @setup="editing='teams'" /><aside class="race-control-sidebar"><RacePlaybackStatus v-if="session.canManage" :id="id" :revision="session.revision" /><section class="race-standing-card"><h2>{{ $t("实时排名") }}</h2><ol><li v-for="(team,index) in raceTeams(session.state)" :key="team.no"><b>{{ index+1 }}</b><span>{{ team.name }}</span><strong>{{ isRaceFinal(session.state)?team.round3Score:team.round2Score }}</strong></li></ol></section></aside></div>
    </template>
    <template v-if="section==='display'"><RacePreflightPanel :session="session" :backgrounds="backgrounds" :disabled="disabled" @busy="uploading=$event" @saved="accept" /><p v-if="backgroundError" class="identity-error">{{ $t(backgroundError) }}</p><RacePlaybackStatus v-if="session.canManage" :id="id" :revision="session.revision" /></template>
    <section v-if="section==='preflight'" class="race-setup-panel"><div class="race-section-heading"><div><h2>{{ $t("赛前配置") }}</h2><p class="race-help">{{ session.state.teams.length }}{{ $t(" 支队伍 · ") }}{{ session.name.startsWith($t("【彩排】"))?$t("彩排场次，正式比赛请新建独立场次"):$t("正式场次") }}</p></div></div><div class="race-setup-actions"><button v-if="session.canManage" :disabled="disabled" @click="editing='teams'"><strong>{{ $t("参赛队伍") }}</strong><span>{{ $t("设置队名、数量和固定队号") }}</span></button><button v-if="session.canManage" :disabled="disabled" @click="editing='settings'"><strong>{{ $t("场次资料") }}</strong><span>{{ $t("修改比赛名称") }}</span></button><button v-if="session.canManageViewers" :disabled="disabled" @click="viewing=true"><strong>{{ $t("播放权限") }}</strong><span>{{ $t("指定可以打开播放页的员工") }}</span></button></div><RaceBackgroundPanel :session="session" :backgrounds="backgrounds" :disabled="disabled" @busy="uploading=$event" @saved="accept" /></section>
    <section v-if="section==='history'" class="race-history"><div class="race-section-heading"><h2>{{ $t("最近操作") }}</h2><span>{{ $t("最近 20 笔") }}</span></div><p v-if="historyError" role="status">{{ $t(historyError) }}</p><p v-else-if="!history.length" class="race-help">{{ $t("尚无计分或环节操作。") }}</p><ol v-else><li v-for="(item,index) in history" :key="index"><strong>{{ actionName(item) }}</strong><span>{{ $t(racePhaseNames[item.phase]) }} · {{ item.actorName }} · {{ new Date(item.occurredAt).toLocaleString(dateLocale()) }}</span><p v-if="item.reason">{{ item.reason }}</p></li></ol></section>
    <RaceEditor v-if="editing" :session="session" :mode="editing" @close="editing=null" @saved="saved" /><RaceViewersDialog v-if="viewing" :session="session" @close="viewing=false" @saved="next=>{accept(next);viewing=false;notice='播放权限已保存。';}" />
  </template>
</div></template>
<style scoped>
/* 主操作、固定计分行、实时排名构成工作区，维护操作收进菜单，不占用现场计分空间。 */
.race-console-tabs{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid var(--rs-border);margin:20px 0 24px}.race-console-tabs a{display:inline-flex;padding:13px 18px;white-space:nowrap;text-decoration:none;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);border-bottom:2px solid transparent}.race-console-tabs a[aria-current=page]{color:var(--rs-primary);border-bottom-color:var(--rs-primary);background:var(--rs-primary-soft)}.race-round-controls{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:20px 24px;background:var(--rs-surface);border:1px solid var(--rs-border);border-radius:12px;margin-bottom:20px}.race-round-controls p{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin:8px 0 0}.race-control-sidebar :deep(.race-playback-status){margin:0 0 16px}.race-control-sidebar :deep(.race-section-heading h2){font-size:14px}.race-control-sidebar :deep(.race-playback-status li){gap:6px;padding:9px 0}.race-control-sidebar :deep(.race-help){font-size:var(--rs-font-size-body);line-height:1.7}.console-eyebrow{display:block;font-size:var(--rs-font-size-body);letter-spacing:.08em;color:var(--rs-text-secondary);margin-bottom:8px}.race-round-controls strong{display:block;font-size:22px}.race-control-workspace{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:20px;align-items:start}.race-control-sidebar{min-width:0}.race-standing-card,.race-setup-panel{padding:22px;border:1px solid var(--rs-border);border-radius:12px;background:var(--rs-surface)}.race-standing-card h2{font-size:15px;margin:0 0 16px}.race-standing-card ol{list-style:none;padding:0;margin:0}.race-standing-card li{display:flex;align-items:center;gap:12px;padding:8px 0;border-bottom:1px solid var(--rs-border);font-size:var(--rs-font-size-body)}.race-standing-card li span{flex:1;overflow-wrap:anywhere}.race-standing-card li b{color:var(--rs-text-secondary);width:18px}.race-standing-card li strong{font-size:20px;font-variant-numeric:tabular-nums}.race-setup-actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-bottom:28px}.race-setup-actions button{text-align:left;padding:20px;border:1px solid var(--rs-border);background:var(--rs-surface);border-radius:9px;cursor:pointer;color:var(--rs-text)}.race-setup-actions strong,.race-setup-actions span{display:block}.race-setup-actions strong{font-size:15px;margin-bottom:8px}.race-setup-actions span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}@media(max-width:1100px){.race-control-workspace{grid-template-columns:minmax(0,1fr)}.race-control-sidebar{display:grid;grid-template-columns:1fr 1fr;gap:16px}.race-control-sidebar :deep(.race-playback-status){margin:0}}@media(max-width:650px){.race-round-controls{align-items:stretch;flex-direction:column;padding:16px}.race-console-tabs a{padding:12px;}.race-control-sidebar,.race-setup-actions{grid-template-columns:1fr}}
</style>
