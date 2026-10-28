<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { apiRequest } from '../../api/http';
import { projectApi } from '../../api/projects';
import ResourcePicker from './ResourcePicker.vue';

/** 未识别讲师的历史课件可事后补关联；服务端再次复核项目管理和资源维护权限，只引用原对象。 */
const props=defineProps<{projectId:string;materialId:string;filename:string}>(),emit=defineEmits<{close:[];saved:[]}>();
const lecturer=ref<string|null>(null),busy=ref(false),loading=ref(true),allowed=ref(false),error=ref('');
onMounted(async()=>{try{allowed.value=(await projectApi.detail(props.projectId)).canManage;if(!allowed.value)error.value='仅目标项目管理者可以共享历史材料。';}catch(cause){error.value=cause instanceof Error?cause.message:'项目权限读取失败。';}finally{loading.value=false;}});
async function save(){
  if(!lecturer.value||busy.value||!allowed.value)return;busy.value=true;error.value='';
  try{await apiRequest(`/projects/${props.projectId}/historical-materials/${props.materialId}/shared-resource`,{method:'POST',body:JSON.stringify({resourceId:lecturer.value,confirmed:true})});emit('saved');}
  catch(cause){error.value=cause instanceof Error?cause.message:'关联失败，请重试。';}finally{busy.value=false;}
}
</script>
<template><el-dialog :model-value="true" :title="$t('关联讲师课件')" width="min(560px,calc(100vw - 24px))" :show-close="!busy" :close-on-click-modal="false" :close-on-press-escape="!busy" @close="emit('close')"><p>{{ filename }}</p><p class="identity-muted">{{ $t('确认后，讲师详情可查看此课件；原件只保留一份，不会确认授课记录。') }}</p><p v-if="loading" role="status">{{ $t('正在核对项目权限…') }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><ResourcePicker v-if="allowed&&!busy" v-model="lecturer" kind="LECTURER" :label="$t('选择讲师')" /><template #footer><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t('取消') }}</button><button type="button" class="primary-action" :disabled="!allowed||!lecturer||busy" @click="save">{{ $t(busy?'保存中…':'确认关联') }}</button></template></el-dialog></template>
