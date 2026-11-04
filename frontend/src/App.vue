<script setup lang="ts">
import LongOperationTray from "./components/LongOperationTray.vue";
import ArtFireworksEffect from "./components/art/ArtFireworksEffect.vue";
import {clearOperations} from "./composables/useLongOperations";
import {useAuthStore} from "./stores/auth";
import { computed, watch, watchEffect } from "vue";
import { useRoute } from 'vue-router';
import { ElConfigProvider } from 'element-plus';
import elementEnglish from 'element-plus/es/locale/lang/en';
import elementChinese from 'element-plus/es/locale/lang/zh-cn';
import { useArtPreferences } from './composables/useArtPreferences';
import { translateUi, uiLanguage } from './locales';
import { useUserPreferences } from "./composables/useUserPreferences";
import { useArtTheme } from "./composables/useArtTheme";
import { useArtFeedback } from "./composables/useArtFeedback";
// Art 主题独立于路由及认证挂载，不因更换界面偏好清空正在填写的业务表单。
useArtTheme();
useArtFeedback();
const preferences = useUserPreferences();
const auth=useAuthStore();watch(()=>auth.user?.id,(value,previous)=>{if(previous&&value!==previous)clearOperations();});
// Element 内置按钮、表格空态和日期组件同步语言；切换不重建路由或正在编辑的表单。
const art=useArtPreferences();
// 公开报名的窗口标题由活动接口返回的名称维护，主题和语言同步不能再覆盖它。
const route=useRoute();
const elementLocale=computed(()=>art.value.locale==='en'?elementEnglish:elementChinese);
watchEffect(()=>{uiLanguage.value=art.value.locale;document.documentElement.lang=art.value.locale==='en'?'en':'zh-CN';if(!['public-registration','public-survey'].includes(String(route.name)))document.title=translateUi('培训及会展项目管理系统');try{localStorage.setItem('runshang.ui-language.v1',art.value.locale);}catch{/* 拒绝存储时语言只在当前会话生效。 */}});
watchEffect(() => { document.documentElement.dataset.density = preferences.value.density; });
</script>

<!-- 主题标记不参与认证和路由挂载，已输入的业务表单不因外观处理而重置。 -->
<template>
  <ElConfigProvider :locale="elementLocale"><RouterView /><LongOperationTray /></ElConfigProvider>
  <!-- 仅在实际确认结项成功后接收礼花事件，不从已结项状态反复播放。 -->
  <ArtFireworksEffect />
</template>
