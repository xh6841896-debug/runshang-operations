<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { ref, watch } from 'vue';
import { projectApi, type Project } from '../../api/projects';
import { ApiError } from '../../api/http';
import PageState from '../PageState.vue';
import PaginationControl from '../PaginationControl.vue';
import { useArtLabels } from '../../composables/useArtLabels';
const props=defineProps<{open:boolean}>(),emit=defineEmits<{close:[]}>(),t=useArtLabels();
const items=ref<Project[]>([]),busy=ref(false),error=ref(''),search=ref(''),page=ref(0),total=ref(0);let request=0;
// 沟通入口按原项目授权分页读取；关闭由外壳在导航完成后处理，避免立即卸载链接打断跳转。
async function load(){const id=++request;busy.value=true;error.value='';try{const data=await projectApi.list(search.value,'',page.value,10);if(id===request&&props.open){items.value=data.items;total.value=data.total;}}catch(cause){if(id===request)error.value=cause instanceof ApiError?cause.message:'项目读取失败，请重试。';}finally{if(id===request)busy.value=false;}}
watch(()=>props.open,value=>{++request;items.value=[];error.value='';if(value){page.value=0;void load();}});
function turn(value:number){page.value=value;void load();}
</script>
<template><el-drawer :model-value="open" @update:model-value="!$event&&emit('close')" :title="t('项目沟通')" size="min(420px, 100vw)" append-to-body class="art-communication-drawer"><ArtForm class="art-discussion-search" @submit.prevent="page=0;load()"><input v-model="search" :aria-label="$t('搜索沟通项目')" :placeholder="$t('搜索项目名称或编号')" /><button class="primary-action" :disabled="busy">{{t('搜索')}}</button></ArtForm><PageState v-if="busy" kind="loading" :title="$t('正在读取项目')" /><PageState v-else-if="error" kind="error" :title="$t('读取失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState><div v-else-if="!items.length" class="art-discussion-empty">{{ $t("暂无可查看的项目沟通") }}</div><ul v-else class="art-discussion-list"><li v-for="item in items" :key="item.id"><RouterLink :to="{path:'/projects/'+item.id,query:{tab:'communications'}}"><span>{{item.name}}</span><small>{{item.code}} · {{item.managerName}}</small></RouterLink></li></ul><PaginationControl v-if="total>0" :page="page" :page-size="10" :total="total" :busy="busy" @change="turn" /></el-drawer></template>
