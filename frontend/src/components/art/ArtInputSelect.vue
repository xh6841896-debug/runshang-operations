<script setup lang="ts">
import { ElAutocomplete } from 'element-plus';
import { onMounted,ref } from 'vue';
import { apiRequest } from '../../api/http';
/** 文本分类允许立即输入，也可点选预设；值随输入更新，保存前无需额外按回车。 */
defineOptions({inheritAttrs:false});
const model=defineModel<string>({required:true});
const props=defineProps<{options:string[];preferenceKey?:string}>();
const root=ref<HTMLElement>(),label=ref('');
const stored=ref<{id:string;value:string;department:boolean;canDelete:boolean}[]>([]),canShare=ref(false),busy=ref(false),message=ref(''),manage=ref(false);
function suggestions(query:string,done:(rows:{value:string}[])=>void){
 done([...new Set([...props.options,...stored.value.map(item=>item.value)])].filter(value=>value.toLocaleLowerCase().includes(query.toLocaleLowerCase())).map(value=>({value})));
}
// 常用项加载失败不影响原表单输入；保存和移除均等待服务端确认，不自动把任意输入公开到部门。
async function load(){if(!props.preferenceKey)return;const result=await apiRequest<{items:typeof stored.value;canShare:boolean}>(`/common-text/${props.preferenceKey}`);stored.value=result.items;canShare.value=result.canShare;}
onMounted(()=>{const copy=root.value?.closest('label')?.cloneNode(true) as HTMLElement|undefined;copy?.querySelectorAll('.art-input-select,small').forEach(node=>node.remove());label.value=copy?.textContent?.trim()||'';void load().catch(()=>{message.value='常用项暂时无法读取，仍可直接填写。';});});
async function save(department=false){if(busy.value||!model.value.trim())return;busy.value=true;message.value='';try{await apiRequest(`/common-text/${props.preferenceKey}`,{method:'POST',body:JSON.stringify({value:model.value.trim(),department})});await load();message.value=department?'已保存为本部门常用项。':'已保存为个人常用项。';}catch(cause){message.value=cause instanceof Error?cause.message:'常用项保存失败，请重试。';}finally{busy.value=false;}}
async function remove(id:string){busy.value=true;try{await apiRequest(`/common-text/${id}`,{method:'DELETE'});await load();}catch(cause){message.value=cause instanceof Error?cause.message:'移除失败，请重试。';}finally{busy.value=false;}}
</script>
<template>
 <span ref="root" class="art-input-select">
  <ElAutocomplete v-model="model" v-bind="$attrs" :aria-label="String($attrs['aria-label']||label)" :fetch-suggestions="suggestions" :debounce="0" :trigger-on-focus="true" :placeholder="$t('选择预设或直接输入')" />
  <span v-if="preferenceKey" class="common-actions"><button type="button" class="identity-link" :disabled="busy||!model.trim()||!!$attrs.disabled" @click.prevent="save()">存为个人常用</button><button v-if="canShare" type="button" class="identity-link" :disabled="busy||!model.trim()||!!$attrs.disabled" @click.prevent="save(true)">存为部门常用</button><button v-if="stored.length" type="button" class="identity-link" @click.prevent="manage=true">管理常用</button></span>
  <small v-if="message" role="status">{{ message }}</small>
  <el-dialog v-if="manage" :model-value="true" title="管理常用项" append-to-body width="min(500px,calc(100vw - 32px))" @close="manage=false"><ul><li v-for="item in stored" :key="item.id">{{ item.value }} · {{ item.department?'本部门':'个人' }} <button v-if="item.canDelete" type="button" class="identity-link" :disabled="busy" @click="remove(item.id)">移除</button></li></ul></el-dialog>
 </span>
</template>
<style scoped>
/* 使用现有表单尺寸与语义色，输入和候选项由同一个真实控件提供。 */
.art-input-select{display:grid;width:100%;min-width:0;gap:5px}.art-input-select :deep(.el-autocomplete){width:100%}.common-actions{display:flex;gap:12px;flex-wrap:wrap;font-size:12px}.art-input-select :deep(.el-input__wrapper){min-height:40px;box-sizing:border-box;border-radius:8px;background:var(--rs-surface);font:inherit}
</style>
