<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import { ApiError } from "../../api/http";
import { executionApi, stateLabels, type WorkRecord } from "../../api/execution";
import AppIcon from "../AppIcon.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";

/** 时间线仅使用当前项目已生成的阶段记录；计划日期不冒充实际完成日期，读取失败不保留旧项目内容。 */
const props=defineProps<{projectId:string;executionInitialized:boolean}>();
const stages=ref<WorkRecord[]>([]),total=ref(0),busy=ref(false),error=ref("");
// 两套外观均从阶段名称直达执行记录，查询参数携带原记录标识，避免主题切换后丢失入口。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
let request=0;
async function load() {
  const current=++request; stages.value=[];total.value=0;error.value="";
  if(!props.executionInitialized){busy.value=false;return;}
  busy.value=true;
  try{const result=await executionApi.work(props.projectId,"STAGE",0);if(current===request){stages.value=result.items;total.value=result.total;}}
  catch(cause){if(current===request)error.value=cause instanceof ApiError?cause.message:"阶段计划读取失败。";}
  finally{if(current===request)busy.value=false;}
}
watch(()=>[props.projectId,props.executionInitialized],()=>{void load();},{immediate:true});
</script>
<template>
  <div class="project-stages-timeline" :class="{'stage-document':linear}" :aria-label="$t('项目阶段进展')" :aria-busy="busy">
    <p v-if="busy" role="status" class="stage-empty">{{ $t("正在读取阶段计划…") }}</p>
    <p v-else-if="error" class="stage-error" role="alert">{{ $t(error) }} <button class="identity-link" @click="load">{{ $t("重试") }}</button></p>
    <p v-else-if="!stages.length" class="stage-empty">{{ $t("暂无阶段计划") }}</p>
    <template v-else>
      <ol class="project-stage-track">
        <li v-for="(stage,index) in stages" :key="stage.id" :class="{complete:stage.status==='COMPLETED',current:stage.status==='IN_PROGRESS',blocked:stage.status==='BLOCKED'}">
          <span class="stage-mark" aria-hidden="true"><AppIcon v-if="stage.status==='COMPLETED'" name="check" :size="12" /><template v-else>{{ index+1 }}</template></span>
          <RouterLink :to="{path:'/projects/'+projectId,query:{tab:'stages',focus:stage.id}}"><strong>{{ stage.name }}</strong></RouterLink>
          <small>{{ $t(stateLabels[stage.status]) }}</small>
          <time v-if="stage.dueDate" :datetime="stage.dueDate">{{ $t("截止 ") }}{{ stage.dueDate }}</time>
          <small v-else>{{ $t("未设截止日期") }}</small>
        </li>
      </ol>
      <RouterLink v-if="total>stages.length" class="stage-all identity-link" :to="{path:'/projects/'+projectId,query:{tab:'stages'}}">{{ $t("查看全部 ") }}{{ total }}{{ $t(" 个阶段") }}</RouterLink>
    </template>
  </div>
</template>
<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 阶段多时在时间线内部滚动，保留每个真实名称与状态，不挤压整页或裁剪日期。 */
.project-stages-timeline{padding:0 24px 24px;min-width:0}.project-stage-track{display:flex;gap:0;overflow-x:auto;list-style:none;margin:0;padding:6px 0 0;scrollbar-width:thin}.project-stage-track li{position:relative;flex:1 0 140px;min-width:0;padding:0 18px 4px 0}.project-stage-track li::before{content:"";position:absolute;left:0;right:0;top:10px;height:1px;background:var(--rs-border)}.project-stage-track li:last-child::before{right:calc(100% - 22px)}.stage-mark{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:22px;height:22px;margin-bottom:12px;border:1px solid var(--rs-border-strong);border-radius:50%;background:var(--rs-surface);color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.project-stage-track strong{display:block;margin:0 0 5px;color:var(--rs-text);font-size:var(--rs-font-size-body);font-weight:500;line-height:1.6;overflow-wrap:anywhere}.project-stage-track small,.project-stage-track time{display:block;font-size:var(--rs-font-size-body);line-height:1.8;color:var(--rs-text-secondary);white-space:nowrap}.complete .stage-mark{color:white;background:var(--rs-success);border-color:var(--rs-success)}.current .stage-mark{color:white;background:var(--rs-primary);border-color:var(--rs-primary);box-shadow:0 0 0 4px var(--rs-primary-soft)}.blocked .stage-mark{color:var(--rs-danger);background:var(--rs-danger-soft);border-color:var(--rs-danger)}.stage-empty{margin:0;padding:6px 0;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body)}.stage-error{margin:0;color:var(--rs-danger);font-size:var(--rs-font-size-body)}.stage-all{display:inline-flex;margin-top:12px;font-size:var(--rs-font-size-body)}
@media(max-width:700px){.project-stages-timeline{padding:0 16px 18px}.project-stage-track li{flex-basis:125px}}
</style>
