<script setup lang="ts">
import BuildVersion from "../components/BuildVersion.vue";
import { computed, defineAsyncComponent, nextTick, ref, watch } from "vue";
import { useRoute } from "vue-router";
import AppIcon from "../components/AppIcon.vue";
import PersonalSecurityView from "./PersonalSecurityView.vue";
import PersonalSessions from "../components/settings/PersonalSessions.vue";
import { useAuthStore } from "../stores/auth";
import { useWorkspacePreferences } from "../composables/useWorkspacePreferences";
import { noticeKinds, useUserPreferences } from "../composables/useUserPreferences";

/** 设置卡片只切换右侧正文，旧账号路由保留；个人偏好不扩大管理权限。 */
const route=useRoute(), auth=useAuthStore(), preferences=useUserPreferences(), widgets=useWorkspacePreferences(), heading=ref<HTMLElement>();
const management=computed(()=>[
  {id:"identity",name:"组织与权限",icon:"users",visible:auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("identity:manage")},
  {id:"recycle",name:"回收站",icon:"trash",visible:(auth.can("project:read") && (auth.can("project:manage") || auth.can("project:assigned-manage"))) || (auth.can("resource:read") && auth.can("resource:manage")) || (auth.user?.roles.includes("SYSTEM_ADMIN") && auth.can("template:manage"))},
  {id:"audit",name:"审计记录",icon:"shield",visible:auth.can("audit:read")},
].filter(item=>item.visible));
const sections=computed(()=>[
  {id:"preferences",name:"工作习惯",icon:"settings"},
  {id:"workspace",name:"工作台",icon:"grid"},
  {id:"notifications",name:"通知偏好",icon:"bell"},
  {id:"security",name:"账号与密码",icon:"lock"},
  {id:"sessions",name:"登录设备",icon:"users"},
  ...management.value,
]);
const section=computed(()=>{
  const requested=route.name==="settings-security" ? "security" : String(route.query.section || "preferences");
  if(requested==="appearance") return "preferences";
  if(requested==="management") return management.value[0]?.id || "unavailable";
  return sections.value.some(item=>item.id===requested) ? requested : "unavailable";
});
const title=computed(()=>sections.value.find(item=>item.id===section.value)?.name || "设置不可用");
const descriptions:Record<string,string>={preferences:"调整当前账号在本浏览器的使用习惯，修改后自动保存。",workspace:"选择工作台需要显示的辅助信息。",notifications:"筛选铃铛内显示的事项，不影响真实待办和审批职责。",security:"查看本人资料并管理登录密码。",sessions:"查看本人有效登录，并退出其他设备。"};
// 复用原管理页面和服务端鉴权，无权限的手填分类不挂载组件或请求管理接口。
const administrativeViews={identity:defineAsyncComponent(()=>import("./IdentityView.vue")),recycle:defineAsyncComponent(()=>import("./RecycleBinView.vue")),audit:defineAsyncComponent(()=>import("./AuditView.vue"))} as Record<string,ReturnType<typeof defineAsyncComponent>>;
const returnTo=computed(()=>{
  const value=route.query.returnTo;
  // 关闭设置仅返回站内业务地址，不允许外部跳转或回到设置自身。
  return typeof value==="string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/settings") && !/[\\\u0000-\u001f]/.test(value) ? value : "/";
});
function sectionTo(id:string) { return {path:id==="security"?"/settings/security":"/settings",query:{...(id!=="preferences" && id!=="security"?{section:id}:{}),...(returnTo.value!=="/"?{returnTo:returnTo.value}:{})}}; }
const widgetOptions=[{id:"weather",name:"天气",description:"显示当前位置的天气。",icon:"sun"},{id:"calendar",name:"日程日历",description:"显示活动和待办日期。",icon:"calendar"},{id:"updates",name:"项目动态",description:"显示近期项目操作。",icon:"clock"}] as const;
const labels:Record<string,string>={CONFIRMATION:"立项确认",CLOSURE:"结项确认",STAGE:"项目阶段",MILESTONE:"里程碑",TASK:"工作任务",EXECUTION:"日常执行",ACTIVITY:"活动安排",MATERIAL:"材料归档",INDICATOR:"项目指标",ISSUE:"风险与问题",ENTERPRISE_SERVICE:"企业服务"};
watch(section,async()=>{await nextTick();heading.value?.focus({preventScroll:true});});
</script>

<template>
  <div class="settings-page page-wrap">
    <RouterLink class="settings-back" :to="returnTo"><AppIcon name="chevron" :size="14" />返回工作空间</RouterLink>
    <section class="settings-card" aria-label="系统设置">
      <header class="settings-page-heading"><div><h1>系统设置</h1><p>按日常需要调整你的工作空间。</p></div><div class="settings-card-account"><span class="settings-account"><AppIcon name="user" :size="15" />{{ auth.user?.displayName || auth.user?.username }}</span><RouterLink class="settings-close" :to="returnTo" aria-label="关闭设置"><AppIcon name="close" :size="18" /></RouterLink></div></header>
      <div class="settings-layout">
        <nav class="settings-nav" aria-label="设置分类"><RouterLink v-for="item in sections" :key="item.id" :to="sectionTo(item.id)" :class="{selected:section===item.id}" :aria-current="section===item.id?'page':undefined"><AppIcon :name="item.icon" :size="17" />{{ item.name }}</RouterLink></nav>
        <section class="settings-content" :aria-label="title">
          <header v-if="!administrativeViews[section]" class="settings-section-heading"><h2 ref="heading" tabindex="-1">{{ title }}</h2><p>{{ descriptions[section] }}</p></header>
          <template v-if="section==='preferences'"><div class="settings-fields"><label>登录后默认首页<select v-model="preferences.home" aria-label="登录后默认首页"><option value="/">工作台</option><option v-if="auth.can('project:read')" value="/projects">项目管理</option><option v-if="auth.can('race:read')" value="/races">赛事大屏</option></select><small>重新登录后生效；无权访问的首页会回到工作台。</small></label><label>默认每页条数<select v-model.number="preferences.pageSize" aria-label="默认每页条数"><option v-for="size in [10,20,25,50,100]" :key="size" :value="size">{{ size }} 条</option></select><small>用于新打开且支持条数选择的业务列表；工作台摘要保持简短。</small></label><label>表格信息密度<select v-model="preferences.density" aria-label="表格信息密度"><option value="comfortable">舒适</option><option value="compact">紧凑</option></select></label></div></template>
          <template v-else-if="section==='workspace'"><div class="settings-widget-options"><label v-for="widget in widgetOptions" :key="widget.id"><AppIcon :name="widget.icon" :size="20" /><span><strong>{{ widget.name }}</strong><small>{{ widget.description }}</small></span><input v-model="widgets[widget.id]" type="checkbox" :aria-label="widget.name" /></label></div></template>
          <template v-else-if="section==='notifications'"><label class="settings-checkbox"><input v-model="preferences.unreadOnly" type="checkbox" />仅显示未读事项</label><fieldset class="settings-notices"><legend>显示的事项类型</legend><label v-for="kind in noticeKinds" :key="kind" class="settings-checkbox"><input v-model="preferences.noticeKinds" type="checkbox" :value="kind" />{{ labels[kind] }}</label></fieldset><p class="settings-help">铃铛按每页授权结果筛选；被隐藏的事项仍可从工作台处理。本系统当前不发送短信或微信通知。</p></template>
          <template v-else-if="section==='security'"><RouterLink class="settings-inline-back" :to="sectionTo('preferences')">← 返回工作习惯</RouterLink><PersonalSecurityView embedded /></template>
          <PersonalSessions v-else-if="section==='sessions'" />
          <div v-else-if="administrativeViews[section]" class="settings-embedded"><Suspense :timeout="0"><component :is="administrativeViews[section]" /><template #fallback><p role="status">正在打开设置…</p></template></Suspense></div>
          <p v-else class="settings-help">当前账号没有可管理的系统配置，请从左侧选择可用设置。</p>
          <p v-if="['preferences','workspace','notifications'].includes(section)" class="settings-save-status" role="status"><AppIcon name="check" :size="15" />已自动保存</p>
        </section>
      </div>
    </section>
    <!-- 版本信息供员工确认当前构建，不影响原设置卡片切换。 -->
    <BuildVersion />
  </div>
</template>

<style scoped>
/* 卡片和菜单不参加路由进出动画；手机上菜单折为两列，正文加载只影响右侧。 */
.settings-page{max-width:1280px;margin-inline:auto;padding-top:6px}.settings-back,.settings-inline-back{display:inline-flex;align-items:center;gap:4px;font-size:12px;color:var(--rs-text-secondary);margin-bottom:18px}.settings-back svg{transform:rotate(180deg)}.settings-card{overflow:hidden;border:1px solid var(--rs-border);border-radius:16px;background:var(--rs-surface);box-shadow:0 8px 28px rgb(20 25 35 / 5%)}.settings-page-heading{display:flex;justify-content:space-between;align-items:center;gap:20px;padding:24px 28px;border-bottom:1px solid var(--rs-border)}.settings-page-heading h1{margin:0;font-size:21px}.settings-page-heading p{margin:7px 0 0;font-size:12px;color:var(--rs-text-secondary)}.settings-card-account,.settings-account{display:flex;align-items:center;gap:12px;font-size:12px;color:var(--rs-text-secondary)}.settings-close{display:grid;place-items:center;width:32px;height:32px;border-radius:7px;color:var(--rs-text-secondary)}.settings-close:hover{background:var(--rs-surface-subtle)}.settings-close:focus-visible{outline:2px solid var(--rs-primary);outline-offset:2px}.settings-layout{display:grid;grid-template-columns:190px minmax(0,1fr);min-height:580px}.settings-nav{display:flex;flex-direction:column;gap:6px;padding:20px 12px;background:var(--rs-surface-subtle);border-right:1px solid var(--rs-border)}.settings-nav a{display:flex;align-items:center;gap:10px;min-height:42px;padding:11px 12px;border-radius:7px;font-size:13px;color:var(--rs-text-secondary)}.settings-nav a.selected{background:var(--rs-surface);color:var(--rs-primary);font-weight:600;box-shadow:0 1px 3px rgb(20 25 35 / 6%)}.settings-content{padding:28px;min-width:0}.settings-section-heading{margin-bottom:24px}.settings-section-heading h2{margin:0;font-size:20px;outline:none}.settings-section-heading p,.settings-help{font-size:12px;line-height:1.8;color:var(--rs-text-secondary)}.settings-fields{display:grid;gap:24px;max-width:480px}.settings-fields label{display:grid;gap:10px;font-size:13px}.settings-fields select{min-height:40px;padding:8px 12px;border:1px solid var(--rs-border);border-radius:7px;background:var(--rs-surface);color:var(--rs-text)}.settings-fields small,.settings-widget-options small{display:block;font-size:12px;color:var(--rs-text-secondary);line-height:1.7}.settings-widget-options label{display:flex;align-items:center;gap:16px;padding:22px 0;border-bottom:1px solid var(--rs-border)}.settings-widget-options label>span{flex:1}.settings-widget-options strong{display:block;font-size:13px;margin-bottom:7px}.settings-checkbox{display:flex;align-items:center;gap:10px;font-size:13px;line-height:1.8}.settings-notices{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:24px 0;padding:20px;border:1px solid var(--rs-border);border-radius:8px}.settings-notices legend{font-size:13px;padding:0 8px}.settings-save-status{display:flex;gap:8px;align-items:center;margin-top:28px;color:var(--rs-text-secondary);font-size:12px}.settings-save-status svg{color:var(--rs-success)}.settings-embedded{min-width:0}.settings-embedded :deep(.page-wrap){padding:0;max-width:none}
@media(min-width:900px){.settings-content{max-height:max(580px,calc(100dvh - 230px));overflow-y:auto;scrollbar-gutter:stable}}
@media(max-width:760px){.settings-card{border-radius:12px}.settings-page-heading{padding:18px}.settings-account{display:none}.settings-layout{grid-template-columns:minmax(0,1fr);min-height:0}.settings-nav{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));padding:12px;border-right:0;border-bottom:1px solid var(--rs-border)}.settings-nav a{white-space:nowrap;font-size:12px}.settings-content{padding:20px 16px}.settings-notices{grid-template-columns:1fr}}
</style>
