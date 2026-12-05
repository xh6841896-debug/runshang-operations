<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { useAuthStore } from '../../stores/auth';
import { noticeKinds, useUserPreferences } from '../../composables/useUserPreferences';
// 个人习惯和通知筛选沿用员工隔离存储，不改变服务端待办职责、权限或会话。
defineProps<{ notifications?: boolean }>();
const auth=useAuthStore(), preferences=useUserPreferences();
const labels:Record<string,string>={CONFIRMATION:'立项确认',CLOSURE:'结项确认',STAGE:'项目阶段',MILESTONE:'里程碑',TASK:'工作任务',EXECUTION:'日常执行',ACTIVITY:'活动安排',MATERIAL:'材料归档',INDICATOR:'项目指标',ISSUE:'风险与问题',ENTERPRISE_SERVICE:'企业服务'};
</script>
<template>
 <section class="personal-preferences">
  <h2>{{notifications?$t("通知偏好"):$t("工作习惯")}}</h2>
  <p class="art-profile-note">{{notifications?$t("选择铃铛中显示的事项，隐藏不代表业务已完成。"):$t("仅调整当前账号在本浏览器的使用习惯，修改后自动保存。")}}</p>
  <template v-if="notifications"><label class="settings-checkbox"><input v-model="preferences.unreadOnly" type="checkbox" />{{ $t("仅显示未读事项") }}</label><fieldset class="personal-notice-kinds"><legend>{{ $t("显示的事项类型") }}</legend><label v-for="kind in noticeKinds" :key="kind" class="settings-checkbox"><input v-model="preferences.noticeKinds" type="checkbox" :value="kind" />{{$t(labels[kind])}}</label></fieldset><p class="art-profile-note">{{ $t("被隐藏的事项仍可从工作台处理。本系统当前不发送短信或微信通知。") }}</p></template>
  <div v-else class="art-profile-fields"><label>{{ $t("登录后默认首页") }}<ArtSelect v-model="preferences.home" :aria-label="$t('登录后默认首页')"><option value="/">{{ $t("工作台") }}</option><option v-if="auth.can('project:read')" value="/projects">{{ $t("项目管理") }}</option><option v-if="auth.can('project:read')" value="/activities">{{ $t("活动管理") }}</option><option v-if="auth.can('project:read')" value="/tasks">{{ $t("任务中心") }}</option><option v-if="auth.can('project:read')||auth.can('resource:read')" value="/materials">{{ $t("材料与文件") }}</option><option v-if="auth.can('race:read')" value="/races">{{ $t("赛事大屏") }}</option></ArtSelect><small>{{ $t("重新登录后生效，无权访问时回到工作台。") }}</small></label><label>{{ $t("默认每页条数") }}<ArtSelect v-model.number="preferences.pageSize" :aria-label="$t('默认每页条数')"><option v-for="size in [10,20,25,50,100]" :key="size" :value="size">{{size}}{{ $t(" 条") }}</option></ArtSelect><small>{{ $t("用于支持条数选择的业务列表，工作台保持简短摘要。") }}</small></label></div>
  <p class="personal-save-status" role="status">{{ $t("✓ 已自动保存") }}</p>
 </section>
</template>
<style scoped>
/* 通知选项在手机回落单列，原生控件保留键盘及屏幕阅读器语义。 */
.personal-preferences h2{margin:0 0 16px;font-size:18px}.personal-notice-kinds{display:grid;grid-template-columns:1fr 1fr;gap:16px;border:1px solid var(--rs-border);border-radius:8px;padding:20px;margin-top:24px}.personal-notice-kinds legend{padding:0 8px}.settings-checkbox{display:flex;align-items:center;gap:10px;font-size:14px}.personal-save-status{font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);margin-top:28px}.art-profile-fields small{font-size:var(--rs-font-size-body);line-height:1.7;color:var(--rs-text-secondary)}@media(max-width:500px){.personal-notice-kinds{grid-template-columns:1fr}}
</style>
