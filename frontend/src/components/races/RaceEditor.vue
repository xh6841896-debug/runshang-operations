<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { raceApi, type RaceSession } from "../../api/races";
import { projectApi } from "../../api/projects";
import { useAuthStore } from "../../stores/auth";

/** 创建只填写场次资料，队伍在创建后的控制台独立设置；两种保存都使用打开时的修订号。 */
const props = defineProps<{ session?: RaceSession; mode?: 'settings' | 'teams' }>();
const emit = defineEmits<{ close: []; saved: [id: string] }>();
// 设置表单使用打开时的修订号；编辑期间有人计分或改设置，保存需复核，不能借轮询悄悄覆盖。
const initialRevision = props.session?.revision || 0;
const auth = useAuthStore(), name = ref(props.session?.name || ""), projectId = ref(props.session?.projectId || ""), busy = ref(false), error = ref("");
const names = ref(props.session?.state.teams.map(t=>t.name).join("\n") || ["海峡先锋","闽江竞锋","凌云报关","丝路领航","逐浪精英","远航通关","榕城奋进","同心致远","蓝海破浪","卓越同行"].join("\n"));
const teamMode = props.mode==='teams';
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
    const input={name:name.value.trim(),projectId:projectId.value || null,teams,revision:initialRevision};
    const id=props.session ? (await raceApi.update(props.session.id,input)).id : await raceApi.create(input); emit("saved",id);
  } catch(cause) { error.value=cause instanceof Error ? cause.message : "保存失败，请重试。"; }
  finally { busy.value=false; }
}
onMounted(()=>{ if(props.session?.projectId) void findProjects(); });
</script>
<template>
  <el-dialog :model-value="true" :title="teamMode ? '设置参赛队伍' : session ? '比赛场次设置' : '新建比赛场次'" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form class="identity-form race-editor" @submit.prevent="save"><p v-if="error" role="alert" class="identity-error">{{ error }}</p>
      <template v-if="teamMode"><label>参赛队伍<textarea v-model="names" required rows="10" aria-describedby="race-team-help"></textarea></label><p id="race-team-help" class="race-help">每行一支队伍，6 至 20 支；保存顺序就是计分区的固定队号。已有成绩时修改队名会保留分数，调整数量须先重置整场。</p></template>
      <template v-else><label>比赛名称<input v-model="name" required maxlength="160" autocomplete="off" /></label><p v-if="!session" class="race-help">创建后进入控制台，再设置参赛队伍。</p>
      <details><summary>关联项目（选填）</summary><p class="race-help">不关联也可以使用。关联后，场次访问同时受项目权限约束。</p>
        <div v-if="auth.can('project:read')" class="race-project-search"><label>搜索项目<input v-model="search" maxlength="160" /></label><button type="button" class="secondary-action" :disabled="searching" @click="findProjects()">搜索</button></div>
        <p v-if="projectError" role="status">{{ projectError }}</p><label>所属项目<select v-model="projectId" @change="selectedProject=choices.find(p=>p.id===projectId)"><option value="">不关联项目</option><option v-for="p in choices" :key="p.id" :value="p.id">{{ p.name }}</option></select></label>
        <div v-if="total>25" class="identity-actions"><button type="button" class="secondary-action" :disabled="searching || page===0" @click="findProjects(page-1)">上一页项目</button><span>{{ page+1 }} / {{ Math.ceil(total/25) }}</span><button type="button" class="secondary-action" :disabled="searching || (page+1)*25>=total" @click="findProjects(page+1)">下一页项目</button></div>
      </details></template>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button type="submit" class="primary-action" :disabled="busy">{{ busy ? '正在保存…' : teamMode ? '保存队伍' : session ? '保存设置' : '创建比赛' }}</button></div>
    </form>
  </el-dialog>
</template>
