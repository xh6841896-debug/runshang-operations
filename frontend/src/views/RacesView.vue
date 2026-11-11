<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { raceApi, racePhaseNames, type RaceSession } from "../api/races";
import { useAuthStore } from "../stores/auth";
import RaceEditor from "../components/races/RaceEditor.vue";
import RaceVersionPreview from "../components/races/RaceVersionPreview.vue";
import PageState from "../components/PageState.vue";
import AppIcon from "../components/AppIcon.vue";
import WorkspacePageHeader from "../components/workspace/WorkspacePageHeader.vue";
import PaginationControl from '../components/PaginationControl.vue';
import { useDefaultPageSize } from '../composables/useUserPreferences';
import { useAppearancePreferences } from "../composables/useAppearancePreferences";
import "../styles/identity.css";
import "../styles/races.css";

/** 列表只返回当前员工授权范围内场次；授权变更后可重新读取，空态不代表全库没有比赛。 */
const router=useRouter(), auth=useAuthStore(), rows=ref<RaceSession[]>([]), busy=ref(true), error=ref(""), creating=ref(false), search=ref(""), page=ref(0), total=ref(0);
// 场次列表保留控制台主入口，创建后先进入赛前设置，避免遗漏队伍与播放配置。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const pageSize=useDefaultPageSize();
function paginate(next:number,size:number){pageSize.value=size;void load(next);}
async function load(next=0) {
  busy.value=true; error.value="";
  try { const result=await raceApi.list(search.value,next,pageSize.value); rows.value=result.items; page.value=next; total.value=result.total; }
  catch(cause) { rows.value=[]; error.value=cause instanceof Error ? cause.message : "场次读取失败，请重试。"; }
  finally { busy.value=false; }
}
function created(id:string) { creating.value=false; void router.push({path:`/races/${id}`,query:{section:'preflight'}}); }
onMounted(()=>void load());
</script>
<template><div class="race-page">
  <WorkspacePageHeader v-if="linear" :title="$t('赛事大屏')" :subtitle="$t('管理比赛场次、现场计分与屏幕播放。')"><template #actions><button v-if="auth.can('race:manage')" class="primary-action" @click="creating=true"><AppIcon name="plus" :size="16" />{{ $t("新建比赛场次") }}</button></template></WorkspacePageHeader>
  <header v-else class="race-page-heading"><div><h1>{{ $t("赛事大屏") }}</h1><p>{{ $t("统一计分，1、3 号屏独立输出。") }}</p></div><button v-if="auth.can('race:manage')" class="primary-action" @click="creating=true"><AppIcon name="plus" :size="16" />{{ $t("新建比赛场次") }}</button></header>
  <RaceVersionPreview />
  <ArtForm class="race-list-search" @submit.prevent="load()"><label>{{ $t("查找比赛") }}<input v-model="search" maxlength="160" :placeholder="$t('输入比赛名称')" /></label><button type="submit" class="secondary-action" :disabled="busy">{{ $t("搜索") }}</button><button type="button" class="secondary-action" :disabled="busy" @click="load(page)">{{ $t("刷新列表") }}</button></ArtForm>
  <PageState v-if="busy" kind="loading" :title="$t('正在读取比赛场次')" />
  <PageState v-else-if="error" kind="error" :title="$t('场次加载失败')" :description="$t(error)"><button class="secondary-action" @click="load(page)">{{ $t("重试") }}</button></PageState>
  <PageState v-else-if="!rows.length" kind="empty" :title="search ? $t('没有匹配的比赛') : $t('暂无可查看的比赛场次')" :description="$t('仅显示授权范围内的场次。跨部门比赛请联系管理员指定查看员工，再刷新列表。')" />
  <template v-else><ul v-if="linear" class="race-directory" :aria-label="$t('比赛场次')"><li v-for="race in rows" :key="race.id"><span class="race-directory-symbol"><AppIcon name="flag" :size="20" /></span><div><RouterLink class="race-directory-name" :to="`/races/${race.id}`">{{ race.name }}</RouterLink><p>{{ race.projectName || $t("独立场次") }} · {{ race.state.teams.length ? race.state.teams.length+$t(" 支队伍") : $t("待设置队伍") }}</p></div><span class="module-status">{{ $t(racePhaseNames[race.state.phase]) }}</span><RouterLink class="identity-link" :to="`/races/${race.id}`">{{ race.canManage ? $t("进入控制台") : $t("查看比赛") }}</RouterLink></li></ul><div v-else class="identity-table-scroll"><ArtNativeTable scope="views/RacesView.vue:2144" class="identity-table"><thead><tr><th>{{ $t("比赛名称") }}</th><th>{{ $t("当前环节") }}</th><th>{{ $t("队伍") }}</th><th>{{ $t("关联项目") }}</th><th>{{ $t("操作") }}</th></tr></thead><tbody><tr v-for="race in rows" :key="race.id"><td><strong>{{ race.name }}</strong></td><td>{{ $t(racePhaseNames[race.state.phase]) }}</td><td>{{ race.state.teams.length ? race.state.teams.length+$t(" 支") : $t("待设置队伍") }}</td><td>{{ race.projectName || $t("独立场次") }}</td><td><RouterLink class="identity-link" :to="`/races/${race.id}`">{{ race.canManage ? $t("进入控制台") : $t("查看比赛") }}</RouterLink></td></tr></tbody></ArtNativeTable></div>
    <PaginationControl :aria-label="$t('比赛场次分页')" :page="page" :page-size="pageSize" :total="total" :busy="busy" @change="paginate" />
  </template><RaceEditor v-if="creating" @close="creating=false" @saved="created" />
</div></template>
