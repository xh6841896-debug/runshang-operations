<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import ArtException from '../components/art/ArtException.vue';
// 恢复只重新加载同源应用地址，不重复提交写请求，也不把异常堆栈放到页面。
const route=useRoute(),router=useRouter();
function reload(){const value=route.query.returnTo;const path=typeof value==='string'&&value.startsWith('/')&&!value.startsWith('//')&&!value.includes('\\')&&!value.startsWith('/500')?value:'/';window.location.assign(router.resolve(path).href);}
</script>
<template><main><ArtException code="500"><button class="primary-action" @click="reload">{{$t('重新加载页面')}}</button><RouterLink to="/" class="secondary-action">{{$t('返回工作台')}}</RouterLink></ArtException></main></template>
