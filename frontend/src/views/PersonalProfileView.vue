<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import { useArtLabels } from '../composables/useArtLabels';
import PersonalSecurityView from './PersonalSecurityView.vue';
import PersonalSessions from '../components/settings/PersonalSessions.vue';
import ArtIcon from '../components/art/ArtIcon.vue';
import PersonalPreferences from '../components/settings/PersonalPreferences.vue';
import BuildVersion from '../components/BuildVersion.vue';
const auth=useAuthStore(),route=useRoute(),t=useArtLabels();
const tab=computed(()=>['security','sessions','preferences','notifications'].includes(String(route.query.tab))?String(route.query.tab):'profile');
const roleNames:Record<string,string>={SYSTEM_ADMIN:'系统管理员',COMPANY_LEADER:'董事长 / 总经理',DEPARTMENT_MANAGER:'部门总监',PROJECT_MANAGER:'项目负责人',PROJECT_MEMBER:'项目成员',EMPLOYEE:'员工'};
// 基本资料来自本人认证接口，不展示模板中的虚构联系方式；组织资料仍由有权限的管理员维护。
const roles=computed(()=>(auth.user?.roles||[]).map(role=>t(roleNames[role]||role)));
</script>
<template><div class="art-profile"><aside class="art-profile-summary art-card"><div class="art-profile-cover"><span>RUNSHANG WORKSPACE</span></div><div class="art-profile-identity"><span class="art-profile-avatar">{{auth.user?.displayName?.slice(0,1)}}</span><h1>{{auth.user?.displayName}}</h1><p>{{auth.user?.username}}</p><div class="art-profile-tags"><span v-for="role in roles" :key="role">{{role}}</span></div></div><div class="art-profile-summary-details"><p><ArtIcon name="user" :size="18" />{{t('当前身份')}}<strong>{{ $t("内部员工") }}</strong></p><p><ArtIcon name="shield" :size="18" />{{t('账号')}}<strong>{{auth.user?.username}}</strong></p></div><div class="art-profile-links"><RouterLink to="/account/profile?tab=preferences">{{t('工作习惯')}} →</RouterLink><RouterLink to="/account/profile?tab=notifications">{{ $t("通知偏好 →") }}</RouterLink></div></aside><section class="art-profile-main art-card"><nav class="art-profile-tabs" :aria-label="$t('个人中心分类')"><RouterLink v-for="[value,label] in [['profile','基本资料'],['security','安全设置'],['sessions','登录设备'],['preferences','工作习惯'],['notifications','通知偏好']] as const" :key="value" :to="{path:'/account/profile',query:value==='profile'?{}:{tab:value}}" :class="{active:tab===value}">{{t(label)}}</RouterLink></nav><div class="art-profile-body"><template v-if="tab==='profile'"><h2>{{t('基本资料')}}</h2><div class="art-profile-fields"><label>{{t('姓名')}}<input :value="auth.user?.displayName" readonly /></label><label>{{t('账号')}}<input :value="auth.user?.username" readonly /></label><label class="full">{{t('角色')}}<input :value="roles.join('、')" readonly /></label></div><p class="art-profile-note">{{ $t("姓名、部门及角色由组织管理员维护；修改后下次读取本人资料时生效。") }}</p><RouterLink class="primary-action" to="/account/profile?tab=preferences">{{t('工作习惯')}}</RouterLink></template><PersonalSecurityView v-else-if="tab==='security'" embedded /><PersonalSessions v-else-if="tab==='sessions'" /><PersonalPreferences v-else :notifications="tab==='notifications'" :key="tab" /></div><BuildVersion /></section></div></template>
