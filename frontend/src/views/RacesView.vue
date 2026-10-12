<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { raceApi, racePhaseNames, type RaceSession } from "../api/races";
import { useAuthStore } from "../stores/auth";
import RaceEditor from "../components/races/RaceEditor.vue";
import PageState from "../components/PageState.vue";
import AppIcon from "../components/AppIcon.vue";
import "../styles/identity.css";
import "../styles/races.css";

/** 赛事独立入口不依赖项目存在；列表只返回当前员工授权范围内场次。 */
const router=useRouter(), auth=useAuthStore(), rows=ref<RaceSession[]>([]), busy=ref(true), error=ref(""), creating=ref(false), search=ref(""), page=ref(0), total=ref(0);
async function load(next=0) {
  busy.value=true; error.value="";
  try { const result=await raceApi.list(search.value,next); rows.value=result.items; page.value=next; total.value=result.total; }
  catch(cause) { rows.value=[]; error.value=cause instanceof Error ? cause.message : "场次读取失败，请重试。"; }
  finally { busy.value=false; }
}
function created(id:string) { creating.value=false; void router.push(`/races/${id}`); }
onMounted(()=>void load());
</script>
<template><div class="race-page">
  <header class="race-page-heading"><div><h1>赛事大屏</h1><p>独立创建比赛，统一控制 1、3 号屏。关联项目选填。</p></div><button v-if="auth.can('race:manage')" class="primary-action" @click="creating=true"><AppIcon name="plus" :size="16" />新建比赛场次</button></header>
  <form class="race-list-search" @submit.prevent="load()"><label>查找比赛<input v-model="search" maxlength="160" placeholder="输入比赛名称" /></label><button type="submit" class="secondary-action" :disabled="busy">搜索</button></form>
  <PageState v-if="busy" kind="loading" title="正在读取比赛场次" />
  <PageState v-else-if="error" kind="error" title="场次加载失败" :description="error"><button class="secondary-action" @click="load(page)">重试</button></PageState>
  <PageState v-else-if="!rows.length" kind="empty" :title="search ? '没有匹配的比赛' : '尚无比赛场次'" description="可以直接创建比赛，无需先新建项目。" />
  <template v-else><div class="identity-table-scroll"><table class="identity-table"><thead><tr><th>比赛名称</th><th>当前环节</th><th>队伍</th><th>关联项目</th><th>操作</th></tr></thead><tbody><tr v-for="race in rows" :key="race.id"><td><strong>{{ race.name }}</strong></td><td>{{ racePhaseNames[race.state.phase] }}</td><td>{{ race.state.teams.length ? race.state.teams.length+' 支' : '待设置队伍' }}</td><td>{{ race.projectName || '独立场次' }}</td><td><div class="identity-actions"><RouterLink class="identity-link" :to="`/races/${race.id}`">{{ race.canManage ? '进入控制台' : '查看比赛' }}</RouterLink><RouterLink class="identity-link" :to="`/race-display/${race.id}`" target="_blank" rel="noopener">打开大屏</RouterLink></div></td></tr></tbody></table></div>
    <nav class="identity-pagination" aria-label="比赛场次分页"><span>共 {{ total }} 场 · 第 {{ page+1 }} / {{ Math.max(1,Math.ceil(total/25)) }} 页</span><button class="secondary-action" :disabled="page===0" @click="load(page-1)">上一页</button><button class="secondary-action" :disabled="(page+1)*25>=total" @click="load(page+1)">下一页</button></nav>
  </template><RaceEditor v-if="creating" @close="creating=false" @saved="created" />
</div></template>
