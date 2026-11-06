<script setup lang="ts">
import {ref} from 'vue';
import {executionApi} from '../../api/execution';
import {useFormFeedback} from '../../composables/useFormFeedback';
import {useFormExit} from '../../composables/useFormExit';
/** 成员反馈只收集问题，不暴露改派、进度或任务计划字段；正式安排由管理者处理。 */
const props=defineProps<{projectId:string}>(),emit=defineEmits<{close:[];saved:[]}>();
const form=ref({name:'',description:''}),busy=ref(false),error=ref(''),feedback=useFormFeedback();
const {requestClose}=useFormExit(()=>form.value,()=>emit('close'));
async function save(){if(busy.value)return;busy.value=true;error.value='';try{await executionApi.reportIssue(props.projectId,form.value);emit('saved');}catch(cause){error.value=feedback.message(cause,'问题提交失败，请稍后重试。');}finally{busy.value=false;}}
</script>
<template>
 <el-dialog :model-value="true" :title="$t('提交问题反馈')" width="min(600px, calc(100vw - 32px))" :before-close="requestClose" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><ArtForm v-field-errors="feedback" class="identity-form" @submit.prevent="save"><p>{{ $t('说明遇到的问题，项目负责人会安排处理。') }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><label>{{ $t('问题标题') }}<input name="name" v-model="form.name" required maxlength="160" /></label><label>{{ $t('问题说明') }}<textarea name="description" v-model="form.description" required maxlength="3000" rows="5" /></label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="requestClose">{{ $t('取消') }}</button><button class="primary-action" :disabled="busy">{{ $t(busy?'提交中…':'提交反馈') }}</button></div></ArtForm></el-dialog>
</template>
