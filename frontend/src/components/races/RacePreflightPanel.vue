<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, ref, watch } from 'vue';
import { appPath } from '../../app-path';
import { defaultRaceDemo, defaultRaceLayout, raceApi, raceDemoPhases, racePresentationNames, type RaceDemoAction, type RaceSession, type RaceScreen, type RaceScreenPresentation } from '../../api/races';
import RaceWall from './RaceWall.vue';
import RaceOutput from './RaceOutput.vue';
import RaceElementEditor from './RaceElementEditor.vue';
import { copyRaceLayout } from '../../utils/raceLayout';
import type { RaceScreenLayout } from '../../api/races';
/** 两个固定地址分别绑定屏幕；配置通过服务端发布，编辑期间不随计分轮询覆盖草稿。 */
const props=defineProps<{session:RaceSession;backgrounds:{left:string;right:string};disabled:boolean}>();
const emit=defineEmits<{busy:[value:boolean];saved:[session:RaceSession]}>();
const screens=[{key:'left' as const,name:'1号屏'},{key:'right' as const,name:'3号屏'}];
const layouts=ref({left:{...props.session.state.leftLayout||defaultRaceLayout()},right:{...props.session.state.rightLayout||defaultRaceLayout()}});
const revision=ref(props.session.revision),dirty=ref(false),busy=ref(false),message=ref(''),error=ref('');
const editingSide=ref<RaceScreen>();
const previewState=computed(()=>({...props.session.state,leftLayout:layouts.value.left,rightLayout:layouts.value.right}));
const presentation=computed(()=>props.session.state.screenPresentation??'LIVE');
const versions=['CLASSIC','STEPS','MOUNTAIN'] as const;
const demo=computed(()=>props.session.state.screenDemo??defaultRaceDemo());
const demoFinal=computed(()=>demo.value.phase==='ROUND3');
const scoreTeams=computed(()=>demoFinal.value?demo.value.teams.filter(team=>demo.value.finalists.includes(team.no)):demo.value.teams);
const selectedTeam=ref(1);
const team=computed(()=>scoreTeams.value.find(candidate=>candidate.no===selectedTeam.value)??scoreTeams.value[0]);
const scoreDeltas=[-30,-10,10,30];
// 切换即时发布到两屏，草稿继续留在表单内，由独立的布局按钮保存。
async function switchPresentation(next:RaceScreenPresentation,action?:RaceDemoAction){
  if(props.disabled||busy.value||(!action&&next===presentation.value))return;
  const current=props.session.revision;
  busy.value=true;emit('busy',true);error.value='';message.value='';
  try{
    const saved=await raceApi.presentation(props.session.id,current,next,action);
    // 本次写入只改变演示模式，可推进同一基线的布局草稿修订号。
    if(revision.value===current)revision.value=saved.revision;
    emit('saved',saved);
  }catch(cause){
    error.value=cause instanceof Error?cause.message:'切换投屏失败';
  }finally{
    busy.value=false;emit('busy',false);
  }
}
function scoreDemo(delta:number){
  if(team.value)void switchPresentation(presentation.value,{demoAction:'SCORE',teamNo:team.value.no,delta});
}
function editElements(layout:RaceScreenLayout){if(editingSide.value){layouts.value[editingSide.value]=copyRaceLayout(layout);dirty.value=true;}}
watch(()=>props.session.revision,()=>{if(!dirty.value){layouts.value={left:{...props.session.state.leftLayout||defaultRaceLayout()},right:{...props.session.state.rightLayout||defaultRaceLayout()}};revision.value=props.session.revision;}});
function address(screen:RaceScreen,calibrate=false){const url=new URL(appPath(`race-display/${props.session.id}`),location.origin);url.searchParams.set('screen',screen);if(calibrate)url.searchParams.set('calibrate','1');return url.href;}
async function copy(screen:RaceScreen){try{await navigator.clipboard.writeText(address(screen));message.value='地址已复制，请在播放电脑新窗口打开。';}catch{message.value='自动复制不可用，请选中地址手动复制。';}}
async function save(){if(props.disabled||busy.value)return;busy.value=true;emit('busy',true);message.value='';error.value='';try{const next=await raceApi.layouts(props.session.id,revision.value,layouts.value.left,layouts.value.right);dirty.value=false;revision.value=next.revision;emit('saved',next);message.value='屏幕布局已保存，两个播放窗口会自动读取。';}catch(cause){error.value=cause instanceof Error?cause.message:'保存失败';}finally{busy.value=false;emit('busy',false);}}
function reload(){error.value='';layouts.value={left:{...props.session.state.leftLayout||defaultRaceLayout()},right:{...props.session.state.rightLayout||defaultRaceLayout()}};revision.value=props.session.revision;dirty.value=false;message.value='已读取当前布局。';}
</script>
<template><section class="race-screen-manager" :aria-label="$t('独立屏幕管理')"><div class="race-section-heading"><div><h2>{{ $t("屏幕管理") }}</h2><p class="race-help">{{ $t("同一播放电脑分别用两个窗口打开，拖到对应屏幕后全屏。两屏共用成绩，布局各自保存。") }}</p><p class="race-help">{{ $t("宽高用于布局预览和校准标识，独立播放按实际窗口应用画面适配。") }}</p></div></div><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><p v-if="message" role="status" class="race-notice">{{ $t(message) }}</p><p v-if="session.state.rulesVersion!==2" class="race-help">{{ $t("历史场次保留旧规则和原演出；新建场次使用 2026 赛制与可调整元素的新画面。") }}</p>
  <div class="race-presentation">
    <div>
      <strong>{{ presentation==='LIVE'?$t('当前播放正式画面'):$t('投屏演示中')+' · '+$t(racePresentationNames[presentation]) }}</strong>
      <p class="race-help">{{ $t('切换会同步到两个播放窗口，演示使用示例成绩。') }}</p>
      <p v-if="presentation==='MOUNTAIN'&&demoFinal" class="race-help">{{ $t('卡片显示山体舞台参考，当前分数及动效请查看独立播放窗口。') }}</p>
    </div>
    <div v-if="session.canManage" class="identity-actions" role="group" :aria-label="$t('投屏演示')">
      <button v-for="version in versions" :key="version" type="button" class="secondary-action" :aria-pressed="presentation===version" :disabled="disabled||busy" @click="switchPresentation(version)">{{ $t(racePresentationNames[version]) }}</button>
      <button v-if="presentation!=='LIVE'" type="button" class="primary-action" :disabled="disabled||busy" @click="switchPresentation('LIVE')">{{ $t('恢复正式画面') }}</button>
    </div>
  </div>
  <div v-if="presentation!=='LIVE' && session.canManage" class="race-demo-controls">
    <div class="identity-actions" role="group" :aria-label="$t('演示环节')">
      <strong>{{ $t('演示环节') }}</strong>
      <button v-for="item in raceDemoPhases" :key="item.phase" class="secondary-action" type="button"
        :aria-pressed="demo.phase===item.phase" :disabled="disabled||busy"
        @click="switchPresentation(presentation,{demoAction:item.phase})">{{ $t(item.label) }}</button>
      <button class="secondary-action" type="button" :disabled="disabled||busy"
        @click="switchPresentation(presentation,{demoAction:'RESET'})">{{ $t('重置演示') }}</button>
    </div>
    <div v-if="demo.phase==='ROUND2'||demoFinal" class="identity-actions">
      <label>{{ $t('演示队伍') }}
        <select :value="team?.no" :disabled="disabled||busy" @change="selectedTeam=Number(($event.target as HTMLSelectElement).value)">
          <option v-for="candidate in scoreTeams" :key="candidate.no" :value="candidate.no">{{ candidate.name }}</option>
        </select>
      </label>
      <output v-if="team" :aria-label="$t('当前演示分数')">{{ demoFinal?team.round3Score:team.round2Score }} {{ $t('分') }}</output>
      <button v-for="delta in scoreDeltas" :key="delta" class="secondary-action" type="button"
        :aria-label="delta>0?$t('演示加 {0} 分',[delta]):$t('演示减 {0} 分',[-delta])"
        :disabled="disabled||busy" @click="scoreDemo(delta)">{{ delta>0?'+':'' }}{{ delta }}</button>
    </div>
  </div>
  <ArtForm @submit.prevent="save" @input="dirty=true" @change="dirty=true"><div class="race-output-grid"><article v-for="item in screens" :key="item.key" class="race-output-card"><header><h3>{{ item.name }}</h3><span>{{ layouts[item.key].width }} × {{ layouts[item.key].height }}</span></header><RaceOutput :screen="item.key" :layout="layouts[item.key]"><RaceWall :screen="item.key" :state="previewState" :presentation="presentation" :name="session.name" :backgrounds="backgrounds" :revision="session.revision" /></RaceOutput><label class="screen-address">{{ $t("独立播放地址") }}<input readonly :value="address(item.key)" @focus="($event.target as HTMLInputElement).select()" /></label><div class="identity-actions"><button type="button" class="secondary-action" @click="copy(item.key)">{{ $t("复制地址") }}</button><a class="primary-action" :href="address(item.key)" target="_blank" rel="noopener">{{ $t("打开") }}{{ item.name }}</a><a class="identity-link" :href="address(item.key,true)" target="_blank" rel="noopener">{{ $t("校准") }}</a><button v-if="session.canManage && session.state.rulesVersion===2" type="button" class="secondary-action" :disabled="disabled||busy" @click="editingSide=item.key">{{ $t("调整画面元素") }}</button></div><fieldset :disabled="disabled||busy"><legend>{{ item.name }}{{ $t("布局") }}</legend><label>{{ $t("宽度（像素）") }}<input v-model.number="layouts[item.key].width" type="number" min="320" max="16384" required /></label><label>{{ $t("高度（像素）") }}<input v-model.number="layouts[item.key].height" type="number" min="240" max="16384" required /></label><label>{{ $t("画面适配") }}<ArtSelect v-model="layouts[item.key].fit"><option value="CONTAIN">{{ $t("完整显示") }}</option><option value="COVER">{{ $t("铺满裁切") }}</option><option value="STRETCH">{{ $t("拉伸铺满") }}</option></ArtSelect></label><label>{{ $t("缩放（%）") }}<input v-model.number="layouts[item.key].zoom" type="number" min="50" max="200" required /></label><label>{{ $t("水平偏移（%）") }}<input v-model.number="layouts[item.key].offsetX" type="number" min="-50" max="50" required /></label><label>{{ $t("垂直偏移（%）") }}<input v-model.number="layouts[item.key].offsetY" type="number" min="-50" max="50" required /></label></fieldset></article></div><footer v-if="session.canManage" class="identity-actions"><span v-if="dirty&&revision!==session.revision" role="status">{{ $t("比赛已更新，请读取当前布局后重新调整。") }}</span><button type="button" class="secondary-action" :disabled="busy" @click="reload">{{ $t("读取当前布局") }}</button><button class="primary-action" :disabled="disabled||busy||!dirty">{{ $t("保存两屏布局") }}</button></footer></ArtForm><el-dialog v-if="editingSide" :model-value="true" :title="$t('画面元素校准')+' · '+(editingSide==='left'?$t('1号屏'):$t('3号屏'))" width="min(1060px, calc(100vw - 24px))" :close-on-click-modal="false" @close="editingSide=undefined"><p class="race-help">{{ $t("拖动只更新布局草稿；完成后请点击屏幕管理中的保存两屏布局。") }}</p><RaceElementEditor :state="session.state" :name="session.name" :screen="editingSide" :background="backgrounds[editingSide]" :layout="layouts[editingSide]" @update:layout="editElements" /><template #footer><button type="button" class="primary-action" @click="editingSide=undefined">{{ $t("完成调整") }}</button></template></el-dialog></section></template>
<style scoped>
.race-presentation{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin:0 0 18px;padding:12px 14px;border:1px solid var(--rs-border);border-radius:8px}
.race-presentation p{margin:4px 0 0}
.race-presentation [aria-pressed=true],.race-demo-controls [aria-pressed=true]{border-color:var(--rs-primary);color:var(--rs-primary);background:var(--rs-primary-soft)}
.race-demo-controls{display:grid;gap:12px;margin:0 0 18px}
.race-demo-controls label{display:flex;align-items:center;gap:8px}
.race-demo-controls select{min-height:36px;padding:4px 8px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);color:var(--rs-text)}
/* 地址、预览和尺寸放在对应屏幕卡片内；窄屏纵向排列。 */
.race-screen-manager{padding:22px;border:1px solid var(--rs-border);border-radius:12px;background:var(--rs-surface)}.race-output-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:22px}.race-output-card{min-width:0;border:1px solid var(--rs-border);border-radius:10px;padding:16px}.race-output-card :deep(.race-output){width:min(100%,calc(260px * var(--output-ratio)));margin:0 auto}.race-output-card header{display:flex;align-items:center;justify-content:space-between}.race-output-card h3{margin:0 0 12px}.race-output-card header span{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}.race-output-card label{display:grid;gap:6px;font-size:var(--rs-font-size-body)}.race-output-card input,.race-output-card select{width:100%;box-sizing:border-box;min-width:0;padding:9px;border:1px solid var(--rs-border);border-radius:6px;background:var(--rs-surface);color:var(--rs-text)}.screen-address{margin:16px 0}.race-output-card fieldset{border:0;padding:18px 0 0;margin:16px 0 0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;border-top:1px solid var(--rs-border)}.race-output-card legend{font-size:var(--rs-font-size-body);font-weight:600}.race-screen-manager footer{justify-content:flex-end;margin-top:20px}.race-output-card a{text-decoration:none;display:inline-flex;align-items:center}@media(max-width:900px){.race-output-grid{grid-template-columns:1fr}}@media(max-width:520px){.race-screen-manager{padding:12px}}
</style>
