<script setup lang="ts">
import { onErrorCaptured, ref } from 'vue';
import ArtException from './ArtException.vue';
/** 真实页面渲染异常显示 500 恢复入口；不吞掉诊断，重试只重建页面，不重放业务写请求。 */
const failed=ref(false),attempt=ref(0);
onErrorCaptured(error=>{console.error('业务页面渲染失败',error);failed.value=true;return false;});
</script>
<template><div class="art-page-boundary"><ArtException v-if="failed" code="500"><button class="primary-action" @click="failed=false;attempt++">{{$t('重试')}}</button><RouterLink to="/" class="secondary-action">{{$t('返回工作台')}}</RouterLink></ArtException><slot v-else :key="attempt" /></div></template>
