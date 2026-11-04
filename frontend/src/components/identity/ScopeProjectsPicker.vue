<script setup lang="ts">
import { onMounted,ref } from 'vue';
import { identityApi } from '../../api/identity';
/** 授权设置只搜索必要的项目名称；已选标识单独解析，不拉取整个项目库。 */
const model=defineModel<string[]>({required:true});
const query=ref(''),options=ref<{id:string;name:string}[]>([]),selected=ref<{id:string;name:string}[]>([]),busy=ref(false),error=ref('');
async function search(){busy.value=true;error.value='';try{options.value=await identityApi.projectOptions(query.value);}catch(cause){error.value=cause instanceof Error?cause.message:'项目读取失败，请重试。';}finally{busy.value=false;}}
onMounted(async()=>{if(model.value.length)try{selected.value=await identityApi.projectOptions('',model.value);for(const id of model.value)if(!selected.value.some(item=>item.id===id))selected.value.push({id,name:'不可用项目（'+id.slice(0,8)+'）'});}catch{error.value='已选项目名称暂时无法读取，原有选择仍保留。';}await search();});
function toggle(item:{id:string;name:string}){if(model.value.includes(item.id)){model.value=model.value.filter(id=>id!==item.id);selected.value=selected.value.filter(row=>row.id!==item.id);}else if(model.value.length<200){model.value=[...model.value,item.id];if(!selected.value.some(row=>row.id===item.id))selected.value.push(item);}}
</script>
<template>
 <div class="scope-projects"><div class="identity-actions"><input v-model="query" aria-label="搜索授权项目" maxlength="100" placeholder="搜索项目名称" @keydown.enter.prevent="search" /><button type="button" class="secondary-action" :disabled="busy" @click="search">查找</button></div><p v-if="error" role="alert">{{ error }}</p><p>已选择 {{ model.length }} 个项目</p><div class="identity-checks"><label v-for="item in [...selected,...options.filter(row=>!selected.some(old=>old.id===row.id))]" :key="item.id"><input type="checkbox" :checked="model.includes(item.id)" @change="toggle(item)" />{{ item.name }}</label></div></div>
</template>
