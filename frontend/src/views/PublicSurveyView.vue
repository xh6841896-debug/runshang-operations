<script setup lang="ts">
import { computed,nextTick,ref,watch } from 'vue';
import { useRoute } from 'vue-router';
import { apiRequest,ApiError } from '../api/http';
import type { EvaluationQuestion } from '../api/projects';
import EvaluationAnswerFields from '../components/projects/EvaluationAnswerFields.vue';
/** 扫码者只取得本份问卷题目；答案只在当前页面内存中保存，不恢复后台会话或查询其他答卷。 */
interface PublicSurvey {id:string;name:string;activityName:string;revision:number;questions:EvaluationQuestion[]}
const route=useRoute(),survey=ref<PublicSurvey>();
const answers=ref<Record<string,string|number|string[]>>({}),loading=ref(true),sending=ref(false),submitted=ref(false),error=ref(''),changed=ref(false);
let submissionId:string=crypto.randomUUID(),sequence=0;
const errorElement=ref<HTMLElement>();
watch(error,async value=>{if(value){await nextTick();errorElement.value?.focus();}});
const endpoint=computed(()=>`/public/surveys/${encodeURIComponent(String(route.params.token))}`);
function surveyKey(id:string){return 'runshang.survey-submission.v1:'+id;}
async function load(){
 const current=++sequence,target=endpoint.value;
 loading.value=true;sending.value=false;error.value='';survey.value=undefined;submitted.value=false;
 changed.value=false;answers.value={};submissionId=crypto.randomUUID();
 try{
  const result=await apiRequest<PublicSurvey>(target);
  if(current!==sequence||target!==endpoint.value)return;
  survey.value=result;document.title=result.name;
  try{
   const key=surveyKey(result.id);
   submissionId=sessionStorage.getItem(key)||submissionId;
   sessionStorage.setItem(key,submissionId);
   submitted.value=sessionStorage.getItem(key+':done')==='true';
  }catch{/* 拒绝会话存储时仍可在本页使用同一标识重试。 */}
 }catch(cause){
  if(current===sequence&&target===endpoint.value)error.value=cause instanceof Error?cause.message:'问卷暂时无法读取，请稍后重试。';
 }finally{if(current===sequence&&target===endpoint.value)loading.value=false;}
}
async function submit(){
 const form=survey.value;if(!form||sending.value)return;
 error.value='';
 const missing=form.questions.find(question=>{
  const answer=answers.value[question.code];
  return question.required&&(answer===undefined||answer===''||Array.isArray(answer)&&!answer.length);
 });
 if(missing){error.value='请填写必答题：'+missing.title;return;}
 const current=sequence,target=endpoint.value;
 sending.value=true;
 try{
  await apiRequest(target,{method:'POST',body:JSON.stringify({submissionId,revision:form.revision,answers:answers.value})});
  // 迟到的成功回执仍记给原问卷。只有当前请求可以更新可见表单。
  try{sessionStorage.setItem(surveyKey(form.id)+':done','true');}
  catch{/* 提交成功以服务端回执为准。 */}
  if(current!==sequence||target!==endpoint.value)return;
  submitted.value=true;answers.value={};
 }catch(cause){
  if(current!==sequence||target!==endpoint.value)return;
  changed.value=cause instanceof ApiError&&cause.code==='SURVEY_CHANGED';
  error.value=cause instanceof Error?cause.message:'提交结果暂未确认，请保留本页并重试。';
 }finally{if(current===sequence&&target===endpoint.value)sending.value=false;}
}
watch(()=>route.params.token,load,{immediate:true});
</script>
<template>
 <main class="public-survey"><article>
  <p class="survey-eyebrow">活动评价调查</p><h1>{{ survey?.name||'调查问卷' }}</h1><p v-if="survey" class="survey-subtitle">{{ survey.activityName }}</p>
  <p v-if="loading" role="status">正在读取问卷…</p>
  <p v-if="error" ref="errorElement" tabindex="-1" role="alert" class="survey-error">{{ error }}</p>
  <div v-if="submitted" role="status" class="survey-thanks"><h2>提交成功，感谢您的反馈</h2><p>答卷已保存，可以关闭此页面。</p></div>
  <form v-else-if="survey&&!loading" @submit.prevent="submit"><p class="survey-subtitle">无需登录，可匿名填写。请根据本次活动的实际体验作答。</p><EvaluationAnswerFields v-model="answers" :questions="survey.questions" :disabled="sending||changed" /><button v-if="!changed" class="survey-submit" :disabled="sending">{{ sending?'正在提交，请勿重复操作…':'提交问卷' }}</button><button v-else type="button" class="survey-submit" @click="load">刷新问卷，重新填写</button></form>
  <button v-if="!survey&&!loading" type="button" class="survey-submit" @click="load">重新读取</button>
 </article></main>
</template>
<style scoped>
/* 独立手机填写页不加载后台导航；正文使用易读宽度，按钮保持足够触控高度。 */
.public-survey{min-height:100vh;box-sizing:border-box;padding:36px 16px;background:var(--rs-background,#f3f6fa);color:var(--rs-text,#233248);font-family:system-ui,sans-serif}.public-survey article{max-width:720px;margin:auto;background:var(--rs-surface,#fff);padding:32px;border:1px solid var(--rs-border,#e3e8ef);border-radius:12px}.survey-eyebrow{font-size:var(--rs-font-size-body);color:var(--rs-primary,#1677ff);margin:0 0 12px}.public-survey h1{font-size:25px;line-height:1.5;margin:0 0 8px;overflow-wrap:anywhere}.survey-subtitle{color:var(--rs-text-secondary,#64748b);font-size:14px;line-height:1.8}.survey-error{color:var(--rs-danger,#b42318);line-height:1.7}.survey-submit{width:100%;min-height:48px;margin-top:24px;border:0;border-radius:7px;background:var(--rs-primary,#1677ff);color:white;font:inherit;cursor:pointer}.survey-submit:disabled{opacity:.6;cursor:wait}.survey-thanks{padding:32px 0;text-align:center}@media(max-width:520px){.public-survey{padding:12px}.public-survey article{padding:20px}.public-survey h1{font-size:22px}}
</style>
