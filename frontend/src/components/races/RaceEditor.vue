<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, onMounted, ref } from "vue";
import { raceApi, round2SingleQuestions, type RaceScenarioType, type RaceSession } from "../../api/races";
import { projectApi } from "../../api/projects";
import { useAuthStore } from "../../stores/auth";

/** 创建只填写场次资料，队伍在创建后的控制台独立设置；两种保存都使用打开时的修订号。 */
const props = defineProps<{ session?: RaceSession; mode?: 'settings' | 'teams' }>();
const emit = defineEmits<{ close: []; saved: [id: string] }>();
// 设置表单使用打开时的修订号；编辑期间有人计分或改设置，保存需复核，不能借轮询悄悄覆盖。
const initialRevision = props.session?.revision || 0;
const auth=useAuthStore(), projectId=ref(props.session?.projectId || "");
const name = ref(props.session?.name || ""), busy = ref(false), error = ref("");
const names = ref(props.session?.state.teams.map(t=>t.name).join("\n") || ["海峡先锋","闽江竞锋","凌云报关","丝路领航","逐浪精英","远航通关","榕城奋进","同心致远","蓝海破浪","卓越同行"].join("\n"));
const teamMode = props.mode==='teams';
const latestRules=props.session?props.session.state.rulesVersion===2:true;
// 题型按最终题单顺序填写，旧场次已有成绩后仍可修改队名。
const editableQuestionPlan=teamMode && latestRules && props.session?.state.phase==='ROUND2'
  && !(props.session.state.round2Questions || 0) && props.session.state.teams.every(team=>team.round2Score===0);
const scenarioTypes=ref<(RaceScenarioType|'')[]>([...(props.session?.state.scenarioQuestionTypes || [])]);
function setScenarioCount(event:Event) {
  const count=(event.target as HTMLInputElement).valueAsNumber;
  scenarioTypes.value=Number.isInteger(count) && count>=1 && count<=40
    ? Array.from({length:count},(_,index)=>scenarioTypes.value[index] || '')
    : [];
}
// 彩排使用独立场次并在名称中明确标识，复用既有隔离与审计，不复制或清空正式比赛成绩。
const rehearsal=ref(false);
const search = ref(""), page = ref(0), total = ref(0), projects = ref<{id:string;name:string}[]>([]), projectError = ref(""), searching = ref(false);
const selectedProject = ref(props.session?.projectId ? {id:props.session.projectId,name:props.session.projectName || "已关联项目"} : undefined);
const choices = computed(()=>selectedProject.value && !projects.value.some(p=>p.id===selectedProject.value?.id) ? [selectedProject.value,...projects.value] : projects.value);
async function findProjects(next=0) {
  if (!auth.can("project:read")) return;
  searching.value=true; projectError.value="";
  try { const result=await projectApi.list(search.value,"",next); projects.value=result.items; total.value=result.total; page.value=next; }
  catch { projectError.value="关联项目暂时无法读取，可先独立创建比赛。"; }
  finally { searching.value=false; }
}
async function save() {
  if(busy.value) return; busy.value=true; error.value="";
  try {
    const teams=teamMode ? names.value.split(/\r?\n/).map(n=>n.trim()).filter(Boolean) : props.session?.state.teams.map(t=>t.name) || [];
    if(teamMode && (teams.length<6 || teams.length>20 || new Set(teams).size!==teams.length || teams.some(n=>n.length>32))) throw Error("请逐行填写 6 至 20 个不重复队名，每个不超过 32 个字符。");
    if(teamMode && latestRules && teams.length!==10)throw Error('新赛制请填写首轮晋级的 10 支队伍。');
    if(editableQuestionPlan && (!scenarioTypes.value.length || scenarioTypes.value.includes('')))
      throw Error('请按最终题单设置每道情景小题的题型。');
    const raceName=!props.session && rehearsal.value ? `【彩排】${name.value.trim()}` : name.value.trim();
    if(raceName.length>160)throw Error('比赛名称含彩排标识不能超过 160 个字符。');
    const input={name:raceName,projectId:projectId.value || null,teams,revision:initialRevision,rulesVersion:props.session?.state.rulesVersion ?? (props.session?1:2),
      ...(editableQuestionPlan?{scenarioQuestionTypes:scenarioTypes.value.filter(type=>type!=='')}:{}),
    };
    const id=props.session ? (await raceApi.update(props.session.id,input)).id : await raceApi.create(input); emit("saved",id);
  } catch(cause) { error.value=cause instanceof Error ? cause.message : "保存失败，请重试。"; }
  finally { busy.value=false; }
}
// 项目范围只有在维护场次时读取，新建比赛不需要先搜索其他模块。
onMounted(()=>{if(props.session && !teamMode)void findProjects();});
</script>
<template>
  <el-dialog :model-value="true" :title="teamMode ? $t('设置参赛队伍') : session ? $t('比赛场次设置') : $t('新建比赛场次')" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm class="identity-form race-editor" @submit.prevent="save"><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p>
      <template v-if="teamMode"><label>{{ $t("参赛队伍") }}<textarea v-model="names" required rows="10" aria-describedby="race-team-help"></textarea></label><p id="race-team-help" class="race-help">{{ latestRules?$t('每行一支，共 10 支首轮晋级队伍；保存顺序为固定队号。已有成绩时只修改名称。'):$t("每行一支队伍，6 至 20 支；保存顺序就是计分区的固定队号。已有成绩时修改队名会保留分数，调整数量须先重置整场。") }}</p></template>
      <template v-else><label>{{ $t("比赛名称") }}<input v-model="name" required maxlength="160" autocomplete="off" /></label><label v-if="!session" class="project-check"><input v-model="rehearsal" type="checkbox" />{{ $t("这是彩排场次") }}</label><p v-if="!session" class="race-help">{{ $t("创建后先完成赛前设置。彩排请独立创建场次，正式比赛不复用彩排成绩。") }}</p>
      <section v-if="session && auth.can('project:read')"><h3>{{ $t("项目关联") }}</h3><p class="race-help">{{ $t("不关联也可以使用。关联后，场次访问同时受项目权限约束。") }}</p>
        <div v-if="auth.can('project:read')" class="race-project-search"><label>{{ $t("搜索项目") }}<input v-model="search" maxlength="160" /></label><button type="button" class="secondary-action" :disabled="searching" @click="findProjects()">{{ $t("搜索") }}</button></div>
        <p v-if="projectError" role="status">{{ $t(projectError) }}</p><label>{{ $t("所属项目") }}<ArtSelect v-model="projectId" @change="selectedProject=choices.find(p=>p.id===projectId)"><option value="">{{ $t("不关联项目") }}</option><option v-for="p in choices" :key="p.id" :value="p.id">{{ p.name }}</option></ArtSelect></label>
        <div v-if="total>25" class="identity-actions"><button type="button" class="secondary-action" :disabled="searching || page===0" @click="findProjects(page-1)">{{ $t("上一页项目") }}</button><span>{{ page+1 }} / {{ Math.ceil(total/25) }}</span><button type="button" class="secondary-action" :disabled="searching || (page+1)*25>=total" @click="findProjects(page+1)">{{ $t("下一页项目") }}</button></div>
      </section></template>
      <fieldset v-if="editableQuestionPlan" class="race-scenario-plan">
        <legend>{{ $t("第二轮题单") }}</legend>
        <label>{{ $t("情景小题数量") }}<input type="number" min="1" max="40" step="1" required :value="scenarioTypes.length || ''" @change="setScenarioCount" /></label>
        <label v-for="(_,index) in scenarioTypes" :key="index">
          {{ $t("情景小题 {0}",[index+1]) }}
          <ArtSelect v-model="scenarioTypes[index]">
            <option value="">{{ $t("请选择题型") }}</option>
            <option value="SINGLE">{{ $t("单选") }}</option>
            <option value="MULTIPLE">{{ $t("多选") }}</option>
          </ArtSelect>
        </label>
        <p class="race-help">{{ $t("前 20 题为普通单选。总计 {0} 题，理论满分 {1} 分。",[round2SingleQuestions+scenarioTypes.length,(round2SingleQuestions+scenarioTypes.length)*10]) }}</p>
      </fieldset>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button type="submit" class="primary-action" :disabled="busy">{{ busy ? $t("正在保存…") : teamMode ? $t("保存队伍") : session ? $t("保存设置") : $t("创建比赛") }}</button></div>
    </ArtForm>
  </el-dialog>
</template>
