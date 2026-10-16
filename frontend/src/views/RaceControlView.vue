<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { appPath } from "../app-path";
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import { raceApi, racePhaseNames, raceTeams, type RaceCommand, type RaceHistory } from "../api/races";
import { useRaceSession } from "../composables/useRaceSession";
import { useRaceBackgrounds } from "../composables/useRaceBackgrounds";
import PageState from "../components/PageState.vue";
import RaceEditor from "../components/races/RaceEditor.vue";
import RaceScorePanel from "../components/races/RaceScorePanel.vue";
import RaceBackgroundPanel from "../components/races/RaceBackgroundPanel.vue";
import RaceWall from "../components/races/RaceWall.vue";
import RaceViewersDialog from "../components/races/RaceViewersDialog.vue";
import ActionMenu from "../components/ActionMenu.vue";
import "../styles/identity.css";
import "../styles/races.css";

/** 控制台与独立播放页通过服务端快照同步；写失败先复核最新状态，不自动重放计分或覆盖他人操作。 */
const route=useRoute(), router=useRouter(), id=computed(()=>String(route.params.id));
// 计分、播放、背景和日志分区都保留同一比赛会话，地址可刷新和返回，不复制服务端状态。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const sections=[{id:'score',name:'现场计分'},{id:'display',name:'画面与播放'},{id:'assets',name:'背景素材'},{id:'history',name:'操作记录'}];
const section=computed(()=>sections.some(item=>item.id===route.query.section) ? String(route.query.section) : 'score');
const {session,connected,loading,busy,error,refresh,command,accept}=useRaceSession(id);
const {backgrounds,backgroundError}=useRaceBackgrounds(session);
const editing=ref<'settings'|'teams'|null>(null), uploading=ref(false), actionError=ref(""), notice=ref(""), history=ref<RaceHistory[]>([]), historyError=ref("");
const viewing=ref(false), removing=ref(false);
const disabled=computed(()=>busy.value || uploading.value || removing.value || !connected.value || !session.value?.canManage);
const displayUrl=computed(()=>new URL(appPath(`race-display/${id.value}`),window.location.origin).href);
const tie=computed(()=>{ if(!session.value || session.value.state.phase!=='ROUND2' || session.value.state.teams.length<6) return false; const order=raceTeams(session.value.state); return order[4]?.round2Score===order[5]?.round2Score; });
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
  if(disabled.value) return; actionError.value=""; notice.value="";
  try { await command(value); notice.value=value.action==='SCORE' ? `${String(value.teamNo).padStart(2,'0')}号队 · ${session.value?.state.teams.find(t=>t.no===value.teamNo)?.name} ${value.delta!>0?'+':''}${value.delta} 分，已同步到两侧大屏。` : '比赛状态已更新。'; }
  catch(cause) { actionError.value=cause instanceof Error ? cause.message : '操作失败，请核对最新成绩。'; }
}
function reset(finalOnly=false) {
  if(window.confirm(finalOnly ? '清空第三环节成绩并重新开始本轮？第二环节成绩和背景保留。' : '清空两轮成绩并返回第二环节？队名与背景保留。')) void run({action:finalOnly?'RESET_FINAL':'RESET',confirmed:true});
}
async function saved() { editing.value=null; await refresh(); notice.value='比赛设置已保存。'; }
async function copyAddress() { try { await navigator.clipboard.writeText(displayUrl.value); notice.value='播放地址已复制，可在显示电脑打开。'; } catch { notice.value='请选中播放地址复制，再在显示电脑打开。'; } }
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
const actionName=(item:RaceHistory)=>item.action==='SCORE' ? `${item.teamName} ${item.delta!>0?'+':''}${item.delta} 分` : ({QUALIFY:'确认晋级',START_FINAL:'进入第三环节',RESET:'重置整场',RESET_FINAL:'重播第三环节',MOTION:'调整动态效果'}[item.action] || item.action);
</script>
<template><div class="race-page">
  <PageState v-if="loading && !session" kind="loading" title="正在连接比赛" />
  <PageState v-else-if="!session" kind="error" title="比赛暂不可访问" :description="error"><button class="secondary-action" @click="refresh">重试连接</button><RouterLink class="secondary-action" to="/races">返回场次列表</RouterLink></PageState>
  <template v-else>
    <RouterLink class="race-back" to="/races">← 返回赛事大屏</RouterLink><header class="race-page-heading"><div><h1>{{ session.name }}</h1><p>{{ session.projectName || '独立比赛场次' }} · {{ racePhaseNames[session.state.phase] }}<span class="race-connection" :class="{online:connected}">{{ connected ? '已连接比赛服务' : '连接中断，正在重连' }}</span></p></div><ActionMenu label="比赛场次的更多操作" :has-more="session.canManage"><template #primary><RouterLink class="primary-action" :to="`/race-display/${id}`" target="_blank" rel="noopener">打开大屏</RouterLink></template><button v-if="session.canManageViewers" class="secondary-action" :disabled="disabled" @click="viewing=true">指定查看员工</button><button v-if="session.canManage" class="secondary-action" :disabled="disabled" @click="editing='settings'">场次设置</button><button v-if="session.canManage" class="secondary-action" :disabled="disabled" @click="remove">{{ removing ? '正在删除…' : '删除比赛场次' }}</button></ActionMenu></header>
    <p v-if="!session.canManage" role="status" class="race-help">当前为只读查看，计分与设置由场次负责人或授权管理人员操作。</p><p v-if="actionError" role="alert" class="identity-error">{{ actionError }}</p><p v-if="notice" role="status" class="race-notice">{{ notice }}</p>

    <nav v-if="linear" class="race-console-tabs" aria-label="比赛控制分区"><RouterLink v-for="item in sections" :key="item.id" :to="{query:{section:item.id}}" :aria-current="section===item.id ? 'page' : undefined">{{ item.name }}</RouterLink></nav>
    <section v-if="!linear || section==='score'" class="race-round-controls"><div><strong>{{ racePhaseNames[session.state.phase] }}</strong><p v-if="tie">第五、第六名同分，请先处理同分，再确认晋级。</p><p v-else-if="session.state.phase==='QUALIFIED'">前五名已确认；进入第三环节后，本轮从 0 分开始。</p><p v-else-if="session.state.phase==='AWARDS'">比赛结束，前两队一等奖，其余三队二等奖。</p><p v-else>队伍与成绩统一保存，1、3 号屏显示相同比赛内容。</p></div><div class="identity-actions">
      <button v-if="session.state.phase==='ROUND2'" class="primary-action" :disabled="disabled || tie || session.state.teams.length<6" @click="run({action:'QUALIFY'})">确认前五名 · 展示晋级</button><button v-if="session.state.phase==='QUALIFIED'" class="primary-action" :disabled="disabled" @click="run({action:'START_FINAL'})">进入第三环节</button><button v-if="['ROUND3','AWARDS'].includes(session.state.phase)" class="secondary-action" :disabled="disabled" @click="reset(true)">重播第三环节</button><button class="secondary-action" :disabled="disabled" @click="reset()">重置整场</button>
    </div></section>
    <RaceScorePanel v-if="!linear || section==='score'" :session="session" :disabled="disabled" @command="run" @setup="editing='teams'" />
    <section v-if="!linear || section==='display'" class="race-preview-panel"><div class="race-section-heading"><h2>现场画面预览</h2><span>左侧 1 号屏 · 右侧 3 号屏</span></div><RaceWall :state="session.state" :name="session.name" :backgrounds="backgrounds" /><p v-if="backgroundError" role="status" class="race-help">{{ backgroundError }}</p><div class="race-display-address"><label>显示电脑播放地址<input readonly :value="displayUrl" @focus="($event.target as HTMLInputElement).select()" /></label><button class="secondary-action" @click="copyAddress">复制地址</button></div></section>
    <p v-if="!linear || section==='display'" class="race-help">显示电脑需登录具有本场次查看权限的员工账号，并使用同一系统网址。跨部门播放可由管理员指定查看员工。</p>
    <RaceBackgroundPanel v-if="!linear || section==='assets'" :session="session" :backgrounds="backgrounds" :disabled="disabled" @busy="uploading=$event" @saved="accept" />
    <section v-if="!linear || section==='history'" class="race-history"><div class="race-section-heading"><h2>最近操作</h2><span>保留最近 20 笔，完整操作记录写入审计</span></div><p v-if="historyError" role="status">{{ historyError }}</p><p v-else-if="!history.length" class="race-help">尚无计分或环节操作。</p><ol v-else><li v-for="(item,index) in history" :key="index"><strong>{{ actionName(item) }}</strong><span>{{ racePhaseNames[item.phase] }} · {{ item.actorName }} · {{ new Date(item.occurredAt).toLocaleString('zh-CN') }}</span><p v-if="item.reason">{{ item.reason }}</p></li></ol></section>
    <RaceEditor v-if="editing" :session="session" :mode="editing" @close="editing=null" @saved="saved" />
    <RaceViewersDialog v-if="viewing" :session="session" @close="viewing=false" @saved="next=>{accept(next);viewing=false;notice='查看权限已保存，员工可刷新场次列表后打开大屏。';}" />
  </template>
</div></template>
