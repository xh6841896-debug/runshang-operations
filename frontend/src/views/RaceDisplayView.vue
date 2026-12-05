<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { defaultRaceLayout, raceApi, racePresentationNames, type RacePlaybackState, type RaceScreenLayout, type RaceOutputMetrics } from "../api/races";
import { useRaceSession } from "../composables/useRaceSession";
import { useRaceBackgrounds } from "../composables/useRaceBackgrounds";
import RaceWall from "../components/races/RaceWall.vue";
import RaceOutput from "../components/races/RaceOutput.vue";
import RaceSafeScreen from "../components/races/RaceSafeScreen.vue";
import RaceElementEditor from '../components/races/RaceElementEditor.vue';
import RaceOutputDiagnostics from '../components/races/RaceOutputDiagnostics.vue';
import { copyRaceLayout } from '../utils/raceLayout';
import PageState from "../components/PageState.vue";
import "../styles/races.css";

/** 播放电脑报告收到/应用版本及就绪状态；员工鉴权照常执行，断网保留最后画面，撤权立即清除。 */
const route=useRoute(),router=useRouter(),id=computed(()=>String(route.params.id)),host=ref<HTMLElement>(),wall=ref<InstanceType<typeof RaceWall>>();
const {session,connected,loading,error,lastSyncedAt,refresh,accept}=useRaceSession(id);
const {backgrounds,backgroundError}=useRaceBackgrounds(session);
const fullError=ref(""),reportError=ref(""),engineState=ref<RacePlaybackState>('STARTING'),appliedRevision=ref(-1),resume=ref(0),visible=ref(!document.hidden),isFullscreen=ref(false);
const screen=computed<'both'|'left'|'right'>(()=>route.query.screen==='left'?'left':route.query.screen==='right'?'right':'both');
// 两块屏持续读取该场次的投屏模式，同一个地址可以在正式画面和演示之间切换。
const presentation=computed(()=>session.value?.state.screenPresentation??'LIVE');
// 窗口微调只覆盖渲染参数，其他参数持续读取后台快照。该状态不会通过布局接口保存或同步到另一块屏。
const fitNames={CONTAIN:'完整显示',COVER:'铺满裁切',STRETCH:'拉伸铺满'} as const;
const savedLayout=computed(()=>(screen.value==='left'?session.value?.state.leftLayout:session.value?.state.rightLayout)??defaultRaceLayout());
const windowFit=ref<RaceScreenLayout['fit']|''>('');
const windowAdjustment=ref<Partial<Pick<RaceScreenLayout,'offsetX'|'offsetY'|'zoom'>>>({});
const playbackLayout=computed(()=>({...savedLayout.value,...windowAdjustment.value,fit:windowFit.value||savedLayout.value.fit}));
function resetWindowLayout(){windowFit.value='';windowAdjustment.value={};}
// 播放端校准与现场成绩分开：草稿可在本机预览，发布必须有管理权限并提交打开时的修订号。
const elementEditing=ref(false),layoutDraft=ref<RaceScreenLayout>(),layoutRevision=ref(0),layoutBusy=ref(false),layoutMessage=ref(''),outputMetrics=ref<RaceOutputMetrics>();
function editElements(){
  if(!session.value || screen.value==='both' || session.value.state.rulesVersion!==2)return;
  layoutDraft.value=copyRaceLayout(screen.value==='left'?session.value.state.leftLayout:session.value.state.rightLayout);
  layoutRevision.value=session.value.revision;elementEditing.value=true;layoutMessage.value='';
}
function adaptOutput(width:number,height:number){editElements();if(layoutDraft.value)layoutDraft.value={...layoutDraft.value,width,height};}
async function saveElements(){
  const race=session.value;if(!race?.canManage || !connected.value || !layoutDraft.value || layoutBusy.value || screen.value==='both')return;
  layoutBusy.value=true;layoutMessage.value='';
  try{
    const next=await raceApi.layouts(race.id,layoutRevision.value,screen.value==='left'?layoutDraft.value:copyRaceLayout(race.state.leftLayout),screen.value==='right'?layoutDraft.value:copyRaceLayout(race.state.rightLayout));
    if(!accept(next))return;
    elementEditing.value=false;layoutMessage.value='画面元素位置已保存，正式播放将读取对应屏幕配置。';
  }catch(cause){layoutMessage.value=cause instanceof Error?cause.message:'保存失败，草稿仍保留，请核对当前场次版本。';}
  finally{layoutBusy.value=false;}
}
// 模式写入站内地址，静态备用刷新后仍保留；结束校准会移除标记，避免刷新又回到校准画面。
const mode=computed<'live'|'static'|'calibration'>({
  get:()=>route.query.calibrate==='1'?'calibration':route.query.mode==='static'?'static':'live',
  set:value=>{const query={...route.query};delete query.calibrate;delete query.mode;if(value==='calibration')query.calibrate='1';if(value==='static')query.mode='static';void router.replace({query});},
});
function toggleCalibration(){mode.value=mode.value==='calibration'?'live':'calibration';}

/** 全屏可以切到校准画面，普通播放及表单输入不会响应位置快捷键。 */
function calibrateWithKeyboard(event:KeyboardEvent){
  if(!session.value||screen.value==='both'||elementEditing.value||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey)return;
  if(event.target instanceof HTMLElement && event.target.closest('input,select,textarea,[contenteditable]'))return;
  if(event.key.toLowerCase()==='c' && host.value && document.fullscreenElement===host.value && !event.repeat){
    event.preventDefault();toggleCalibration();return;
  }
  if(mode.value!=='calibration')return;
  const step=event.shiftKey?2:.5;
  const {offsetX,offsetY,zoom}=playbackLayout.value;
  const limitOffset=(value:number)=>Math.max(-50,Math.min(50,value));
  switch(event.key){
    case 'ArrowLeft':windowAdjustment.value.offsetX=limitOffset(offsetX-step);break;
    case 'ArrowRight':windowAdjustment.value.offsetX=limitOffset(offsetX+step);break;
    case 'ArrowUp':windowAdjustment.value.offsetY=limitOffset(offsetY-step);break;
    case 'ArrowDown':windowAdjustment.value.offsetY=limitOffset(offsetY+step);break;
    case '+':case '=':case '-':windowAdjustment.value.zoom=Math.max(50,Math.min(200,zoom+(event.key==='-'?-2:2)));break;
    case '0':resetWindowLayout();break;
    default:return;
  }
  event.preventDefault();
}

let stopped=false,timer:ReturnType<typeof setTimeout>,recover=false;
watch(connected,(value,old)=>{if(!value&&old)recover=true;if(value&&recover){resume.value++;recover=false;}});
watch([id,screen],()=>{appliedRevision.value=-1;engineState.value='STARTING';elementEditing.value=false;layoutDraft.value=undefined;resetWindowLayout();});
watch(()=>[mode.value,session.value?.revision],()=>{if(mode.value!=='live'&&session.value)appliedRevision.value=session.value.revision;});
const playbackState=computed<RacePlaybackState>(()=>!session.value||presentation.value==='LIVE'&&!session.value.state.teams.length?'EMPTY':!connected.value||presentation.value==='LIVE'&&backgroundError.value?'ERROR':elementEditing.value?'CALIBRATION':mode.value==='static'?'STATIC':mode.value==='calibration'?'CALIBRATION':engineState.value);
async function fullscreen() { fullError.value='';try { await host.value?.requestFullscreen(); } catch { fullError.value='浏览器未允许网页全屏，请点击重试或使用 F11，并由现场确认输出。'; } }
function fullscreenChanged(){isFullscreen.value=!!document.fullscreenElement;}
function visibilityChanged(){visible.value=!document.hidden;}
function restore(){resume.value++;void refresh();}
// 心跳只在当前已授权场次有快照时发送；不自动重放计分，不把签名图片地址写入报告。
async function report() {
  const race=session.value;
  if(race)try { await raceApi.reportPlayback(race.id,{receivedRevision:race.revision,appliedRevision:appliedRevision.value,state:playbackState.value,visible:visible.value,fullscreen:isFullscreen.value,screen:screen.value,metrics:outputMetrics.value});reportError.value=""; }
  catch { reportError.value="状态报告失败，控制台暂时无法确认本机播放状态。"; }
  if(!stopped)timer=setTimeout(report,2000);
}
onMounted(()=>{document.addEventListener('visibilitychange',visibilityChanged);document.addEventListener('fullscreenchange',fullscreenChanged);window.addEventListener('keydown',calibrateWithKeyboard);void report();});
onBeforeUnmount(()=>{stopped=true;clearTimeout(timer);document.removeEventListener('visibilitychange',visibilityChanged);document.removeEventListener('fullscreenchange',fullscreenChanged);window.removeEventListener('keydown',calibrateWithKeyboard);});
const syncedTime=computed(()=>lastSyncedAt.value?new Date(lastSyncedAt.value).toLocaleTimeString(dateLocale(),{hour12:false}):'尚未同步');
</script>
<template><main ref="host" class="race-display-page"><header class="race-display-toolbar"><strong>{{ session?.name || $t("赛事大屏") }}</strong><div><RouterLink :to="`/races/${id}?section=display`">{{ $t("返回屏幕管理") }}</RouterLink><button type="button" @click="fullscreen">{{ $t("全屏播放") }}</button></div></header>
  <section v-if="session" class="race-display-checks" :aria-label="$t('播放端检查')"><p v-if="mode==='live' && presentation!=='LIVE'" role="status">{{ $t('投屏演示中') }} · {{ $t(racePresentationNames[presentation]) }}</p><div class="identity-actions"><strong>{{ screen==='left'?$t("1号屏"):screen==='right'?$t("3号屏"):$t("组合输出（兼容模式）") }}</strong><button class="secondary-action" @click="toggleCalibration">{{ mode==='calibration'?$t("结束校准"):$t("屏幕校准") }}</button><button class="secondary-action" @click="mode=mode==='static'?'live':'static'">{{ mode==='static'?$t("返回动效画面"):$t("静态成绩备用") }}</button><button class="secondary-action" @click="restore">{{ $t("恢复最新成绩") }}</button><button v-if="mode==='live' && !elementEditing" class="secondary-action" @click="wall?.checkMedia()">{{ $t("重新检查素材") }}</button><button v-if="session.state.rulesVersion===2 && screen!=='both' && !elementEditing" class="secondary-action" @click="editElements">{{ $t('调整画面元素') }}</button><template v-if="elementEditing"><button v-if="session.canManage" class="primary-action" :disabled="!connected||layoutBusy" @click="saveElements">{{ $t('保存当前屏幕布局') }}</button><button class="secondary-action" :disabled="layoutBusy" @click="elementEditing=false">{{ $t('取消校准草稿') }}</button></template></div><p>{{ $t("服务端 v") }}{{ session.revision }}{{ $t(" · 已应用 ") }}{{ appliedRevision<0?$t("等待画面"):`v${appliedRevision}` }} · {{ playbackState==='READY'?$t("素材与渲染器就绪"):playbackState==='STARTING'?$t("正在准备素材"):playbackState==='STATIC'?$t("静态备用"):playbackState==='CALIBRATION'?$t("校准中"):playbackState==='EMPTY'?$t("等待队伍"):$t("需要检查") }}{{ $t(" · 最后同步 ") }}{{ syncedTime }}</p><p v-if="fullError || reportError || backgroundError" role="status">{{ fullError || reportError || backgroundError }}</p><p v-if="layoutMessage" role="status">{{ $t(layoutMessage) }}</p><p v-if="elementEditing">{{ session.canManage?$t('全屏时可直接拖动元素，Esc 退出全屏后保存。'):$t('当前账号只读，校准仅供本机预览，保存请使用场次管理账号。') }}</p><RaceOutputDiagnostics :can-adapt="session.canManage && session.state.rulesVersion===2 && screen!=='both'" @adapt="adaptOutput" @metrics="outputMetrics=$event" /></section>
  <section v-if="session && screen!=='both' && !elementEditing" class="race-display-checks race-display-fit" :aria-label="$t('本窗口画面适配')">
    <div class="identity-actions">
      <label for="race-window-fit">{{ $t('本窗口画面适配') }}</label>
      <select id="race-window-fit" v-model="windowFit">
        <option value="">{{ $t('使用后台设置') }} · {{ $t(fitNames[savedLayout.fit]) }}</option>
        <option v-for="(name,fit) in fitNames" :key="fit" :value="fit">{{ $t(name) }}</option>
      </select>
      <button type="button" class="secondary-action" @click="resetWindowLayout">{{ $t('重置本窗口调整') }}</button>
    </div>
    <p>{{ $t('完整显示可能留边。铺满裁切可能遮住成绩。拉伸铺满保留四边，画面比例会变化。') }}</p>
    <p>{{ $t('网页全屏按 C 切换校准与正常画面。校准时用方向键移动，+ / − 缩放，0 恢复后台设置。') }}</p>
  </section>
  <p v-if="isFullscreen && session && mode==='calibration' && screen!=='both' && !elementEditing" class="race-calibration-keys">
    {{ $t(fitNames[playbackLayout.fit]) }} · {{ playbackLayout.zoom }}% · X {{ playbackLayout.offsetX }}% / Y {{ playbackLayout.offsetY }}%<br />
    {{ $t('方向键移动，+ / − 缩放，0 重置，C 返回正常画面') }}
  </p>
  <div class="race-display-stage"><template v-if="session"><RaceElementEditor v-if="elementEditing && layoutDraft && screen!=='both'" :state="session.state" :name="session.name" :screen="screen" :background="backgrounds[screen]" v-model:layout="layoutDraft" /><RaceOutput v-else :screen="screen" :layout="playbackLayout" fill-viewport><RaceWall v-if="mode==='live'" ref="wall" :presentation="presentation" :state="session.state" :name="session.name" :backgrounds="backgrounds" :revision="session.revision" :resume="resume" :screen="screen" preflight @status="engineState=$event" @applied="appliedRevision=$event" /><RaceSafeScreen v-else :state="session.state" :name="session.name" :mode="mode" :screen="screen" /></RaceOutput></template><PageState v-else :kind="loading?'loading':'error'" :title="loading?$t('正在连接比赛'):$t('比赛暂不可访问')" :description="$t(error)"><button v-if="!loading" @click="refresh">{{ $t("重试连接") }}</button></PageState></div><p v-if="!connected && session" class="race-display-status" role="status">{{ $t("连接中断，当前为最后确认画面（") }}{{ syncedTime }}{{ $t("），正在重连…") }}</p></main></template>
<style scoped>
/* 独立播放使用窗口剩余面积。播放 iframe 不接收点击，确保全屏校准快捷键由外层窗口处理。 */
.race-display-checks{padding:14px 24px;background:var(--rs-surface);color:var(--rs-text);font-size:12px}.race-display-checks>p{line-height:1.7}.race-display-checks select{max-width:100%;padding:8px;border:1px solid var(--rs-border);border-radius:6px}.race-display-page:fullscreen .race-display-checks{display:none}.race-display-checks .identity-actions{flex-wrap:wrap}
.race-display-page{min-height:100dvh}.race-display-page:fullscreen{height:100%;min-height:0}
.race-display-stage{position:relative;min-height:min(50dvh,360px);width:100%}.race-display-fit{padding-top:0}
.race-calibration-keys{position:absolute;z-index:2;bottom:16px;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);margin:0;padding:8px 14px;background:#04172feb;color:#fff;text-align:center;font-size:14px;line-height:1.5;pointer-events:none}
.race-display-stage :deep(.race-output-viewport .race-engine){pointer-events:none}
.race-display-page:fullscreen :deep(.race-element-tools){display:none}.race-display-page:fullscreen :deep(.race-element-editor>.race-output){max-width:none;width:min(100vw,calc(100vh * var(--output-ratio)))}
@media(max-width:520px){.race-display-checks{padding:14px}.race-display-checks .identity-actions{align-items:flex-start;flex-direction:column}}
</style>
