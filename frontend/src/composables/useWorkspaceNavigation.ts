import { inject, onScopeDispose, provide, ref, watchEffect, type InjectionKey, type Ref } from "vue";
import { useRoute, type RouteLocationNormalizedLoaded, type RouteLocationRaw } from "vue-router";

/** 导航只描述当前工作位置，业务读写仍使用原项目接口并由服务端授权。 */
export interface WorkspaceCrumb { label: string; to?: RouteLocationRaw }
interface Trail { owner: symbol; path: string; items: WorkspaceCrumb[] }
const trailKey: InjectionKey<Ref<Trail | undefined>> = Symbol("workspace-trail");
export const sectionLabels: Record<string, string> = { projects: "项目管理", activities: "活动管理", tasks: "任务中心", materials: "材料与文件", resources: "共享资源", races: "赛事大屏", "ai-images": "AI 生图与分层", settings: "系统设置" };
export function provideWorkspaceTrail() { const trail = ref<Trail>(); provide(trailKey, trail); return trail; }
export function readWorkspaceTrail() { return inject(trailKey, undefined); }
export function useWorkspaceTrail(items: () => WorkspaceCrumb[]) {
  const trail = readWorkspaceTrail(); const route = useRoute(); const owner = Symbol();
  watchEffect(() => { if (trail) trail.value = { owner, path: route.path, items: items() }; });
  // 页面过渡时旧页面稍后卸载，不能清掉新页面已经发布的导航。
  onScopeDispose(() => { if (trail?.value?.owner === owner) trail.value = undefined; });
}
export function workspaceSection(route: RouteLocationNormalizedLoaded) {
  return String(route.meta.section || route.path.split("/")[1] || "dashboard");
}
/** 返回位置接受本模块列表和明确的来源项目详情；拒绝站外地址和活动详情递归。 */
export function workspaceReturn(route: RouteLocationNormalizedLoaded, section = workspaceSection(route)) {
  const value = route.query.returnTo;
  // 工作页允许回到明确的内部项目详情，保留项目筛选；外部地址与活动详情递归仍拒绝。
  if(['activities','tasks','materials'].includes(section) && typeof value==='string' && /^\/(?:projects\/[a-zA-Z0-9-]+|resources\/[a-zA-Z0-9-]+\/projects\/[a-zA-Z0-9-]+)(?:\?[^#]*)?$/.test(value))return value;
  return typeof value === "string" && (value === `/${section}` || value.startsWith(`/${section}?`)) ? value : `/${section}`;
}
export function activityLocation(route: RouteLocationNormalizedLoaded, project: string, activity: string, activityTab = "agenda") {
  const section = workspaceSection(route);
  // 选场和切换活动分区继续保留结项检查的返回上下文，避免处理风险后丢失返回入口。
  const query = { activityTab, ...(route.query.returnTo ? { returnTo: route.query.returnTo } : {}), ...(route.query.returnToClosure === "1" ? { returnToClosure: "1" } : {}) };
  if (section === "resources" && route.params.resource) return { path: `/resources/${route.params.resource}/activities/${project}/${activity}`, query };
  if (section === "activities") return { path: `/activities/${project}/${activity}`, query };
  return { path: `/activities/${project}/${activity}`, query: {...query,returnTo:route.fullPath} };
}
export function activityEditorLocation(route: RouteLocationNormalizedLoaded, project: string, activity: string, editor: string) {
  const target = activityLocation(route, project, activity);
  return { path: workspaceSection(route) === "projects" ? `/projects/${project}/activities/${activity}/${editor}` : `${target.path}/${editor}`, query: target.query };
}
