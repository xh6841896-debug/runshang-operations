<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useOperationResult } from '../composables/useOperationResult';
import ArtResultPage from '../components/art/ArtResultPage.vue';
// 只有本账号当前操作对应的结果能显示；失效结果提示返回，不能凭 URL 宣称操作成功。
const route=useRoute(),result=useOperationResult();
const current=computed(()=>{const value=result.current.value;return value&&value.id===route.query.operation&&route.path.endsWith('/'+value.type)?value:undefined;});
</script>
<template><div class="page-wrap"><ArtResultPage :type="current?.type||'info'" :title="current?.title||'暂无可显示的操作结果'" :message="current?.message||'结果仅保留在本次会话中，请回到业务列表查看实际记录。'"><ul v-if="current"><li v-for="(line,index) in current.lines" :key="index">{{$t(line.label)}}: {{$t(line.message)}}</li></ul><template #actions><RouterLink :to="current?.returnTo||'/'" class="primary-action">{{$t('返回业务列表')}}</RouterLink><RouterLink v-if="current" to="/" class="secondary-action">{{$t('返回工作台')}}</RouterLink></template></ArtResultPage></div></template>
