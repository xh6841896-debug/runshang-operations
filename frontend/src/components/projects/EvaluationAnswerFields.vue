<script setup lang="ts">
import type { EvaluationQuestion } from '../../api/projects';
/** 设计预览与手机填答共用同一题目组件；预览不参与后台编辑表单的必填校验。 */
defineProps<{questions:EvaluationQuestion[];preview?:boolean;disabled?:boolean}>();
const answers=defineModel<Record<string,string|number|string[]>>({required:true});
function selected(code:string,option:string){const value=answers.value[code];return Array.isArray(value)&&value.includes(option);}
function toggle(code:string,option:string,event:Event){const value=answers.value[code],current=Array.isArray(value)?value:[];answers.value[code]=(event.target as HTMLInputElement).checked?[...current,option]:current.filter(item=>item!==option);}
</script>
<template>
 <fieldset v-for="(question,index) in questions" :key="question.code" class="survey-answer" :disabled="disabled" :aria-required="question.required">
  <legend>{{ index+1 }}. {{ question.title||'请填写题目' }} <span v-if="question.required" class="required-note">必答</span><small v-if="question.type==='MULTI'">（可多选）</small></legend>
  <label v-if="question.type==='TEXT'"><span class="sr-only">{{ question.title }}</span><textarea v-model="answers[question.code]" :name="`${preview?'preview-':''}answers[${question.code}]`" :required="!preview&&question.required" maxlength="2000" rows="4" placeholder="请填写您的意见或建议" /></label>
  <div v-else-if="question.type==='SCORE'" class="survey-score"><label v-for="score in [1,2,3,4,5]" :key="score"><input v-model="answers[question.code]" :name="`${preview?'preview-':''}answers[${question.code}]`" type="radio" :value="score" :required="!preview&&question.required" />{{ score }} 分</label></div>
  <label v-for="option in question.type==='SINGLE'||question.type==='MULTI'?question.options:[]" :key="option" class="survey-choice"><input v-if="question.type==='SINGLE'" v-model="answers[question.code]" :name="`${preview?'preview-':''}answers[${question.code}]`" type="radio" :value="option" :required="!preview&&question.required" /><input v-else :name="`${preview?'preview-':''}answers[${question.code}]`" type="checkbox" :checked="selected(question.code,option)" @change="toggle(question.code,option,$event)" />{{ option }}</label>
 </fieldset>
</template>
<style scoped>
/* 可点击区域覆盖选项文字，评分在窄屏换行，统一使用现有主题变量。 */
.survey-answer{border:0;border-bottom:1px solid var(--rs-border,#e3e8ef);padding:20px 0;margin:0;min-width:0}.survey-answer legend{font-weight:600;line-height:1.8;overflow-wrap:anywhere}.required-note{color:var(--rs-text-secondary,#64748b);font-size:var(--rs-font-size-body);font-weight:400}.survey-choice{display:flex;gap:10px;align-items:center;min-height:44px;padding:6px 10px;border:1px solid var(--rs-border,#e3e8ef);border-radius:6px;margin-top:8px}.survey-score{display:flex;gap:16px;flex-wrap:wrap}.survey-score label{display:flex;align-items:center;gap:5px;min-height:44px}.survey-answer textarea{box-sizing:border-box;width:100%;padding:12px;border:1px solid var(--rs-border,#e3e8ef);border-radius:6px;background:var(--rs-surface,#fff);color:inherit;font:inherit;resize:vertical}.survey-answer input{accent-color:var(--rs-primary,#1677ff)}
</style>
