import { type Page } from '@playwright/test';
import { stamp, user, modules, projectType, project, work, activity, resource, identity, audit, race, envelope, paged } from './art-design-data';

/** 明确区分数组与分页契约，未列出的请求直接报错，避免宽泛桩掩盖页面数据问题。 */
export async function prepareArtPage(page: Page) {
  // 浏览器异常立即附带测试路由输出，防止只留下超时而丢失真正的组件错误。
  page.on('pageerror',error=>console.error('Art 运行错误 '+page.url()+': '+error.message));
  const unknown: string[] = [], writes: string[] = [];
  await page.addInitScript(id => localStorage.setItem("runshang.workspace-widgets.v1:" + id, JSON.stringify({ weather: false, calendar: true, updates: true })), user.id);
  await page.route("**/api/v1/**", route => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname;
    const reply = (data: unknown) => route.fulfill({ json: envelope(data) });
    // 草稿由公共隔离夹具持久化，编辑行为可保存草稿，但不得产生正式业务写入。
    if(path.startsWith('/api/v1/form-drafts/'))return route.fallback();
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) { writes.push(request.method() + " " + path); return route.fulfill({ status: 405, json: { code: "TEST_READ_ONLY", message: "设计验收仅允许只读操作" } }); }
    if(path.startsWith("/api/v1/common-text/"))return reply({items:[],canShare:false});
    if(path.endsWith("/files/favorites"))return reply([]);
    if (path.endsWith("/auth/me")) return reply(user);
    if (path.endsWith("/auth/sessions")) return reply([{id:'test-current',device:'Chromium 测试设备',createdAt:stamp,lastAccessedAt:stamp,expiresAt:stamp,current:true}]);
    if (path.endsWith("/auth/csrf")) return reply({ headerName: "X-XSRF-TOKEN", token: "taste-test-csrf" });
    if (path.startsWith('/api/v1/form-drafts/')) return reply({content:null,revision:0,updatedAt:null});
    if (path.endsWith('/system/version')) return reply({revision:'isolated-art-review'});
    // 云端能力默认关闭；设计及场地用例不会向真实FC发起计费请求。
    if (path.endsWith('/venue-render/available')) return reply(false);
    if (path.endsWith('/venue-render/status')) return reply({available:false,message:'云端渲染已暂停，请管理员核对实际用量后开放任务额度。'});
    if (path.endsWith('/venue-render/jobs')) return reply([]);
    if (path.startsWith("/api/v1/workflow/")) {
      const kind=path.split("/").at(-1);
      const row={id:kind==="activities"?activity.id:kind==="tasks"?work.id:"taste-material",name:kind==="activities"?activity.name:kind==="tasks"?work.name:"培训活动现场照片",projectId:project.id,projectName:project.name,projectStatus:project.status,status:kind==="activities"?"PLANNED":kind==="tasks"?"IN_PROGRESS":"MISSING",canManage:true,canExecute:true,canUpload:true,revision:1,kind:"TASK",startsAt:activity.starts_at,endsAt:activity.ends_at,region:activity.region,venueDetails:activity.venue_details,enabledModules:modules,ownerName:user.displayName,progress:40,dueDate:work.dueDate};
      return reply({...paged([row]),pageSize:25});
    }
    if (path === "/api/v1/projects") return reply(paged([project]));
    if (path.endsWith("/projects/catalog")) return reply({ types: [projectType], versions: [] });
    if (path.endsWith("/projects/options")) return reply({ employees: [{ id: user.id, displayName: user.displayName, departmentId: user.departmentId, canManage: true }], departments: identity.departments, administrator: true, employeeId: user.id, departmentId: user.departmentId });
    // 个人日程属于独立持久化接口；设计夹具默认没有私人事件，不借用草稿或项目数据。
    if (path.endsWith('/partners')) return reply([]);
    if (path.endsWith('/workspace/calendar-events')) return reply({items:[],hasMore:false});
    if (path.endsWith("/projects/notices")) return reply({ counts: [{ status: "IN_PROGRESS", total: 1 }], todos: paged([{ ...work, projectName: project.name, risk: "TODO", read: false }]) });
    if (path.endsWith("/projects/reports")) return reply({ summary: { projects: 1, enterprises: 13, activities: 2, formal_roster: 67, tasks: 7, completed_tasks: 3, materials: 9, completed_materials: 4, indicators: 3, achieved_indicators: 1 }, groups: [] });
    if (path.endsWith("/projects/taste-project")) return reply(project);
    if (path.endsWith("/confirmation") || path.endsWith("/closure")) return reply({ canConfirm: false, confirmers: [{ id: user.id, displayName: user.displayName }], eligibleEmployees: [], risks: [] });
    if (path.endsWith("/execution-overview")) return reply({ counts: [{ kind: "TASK", total: 7, completed: 3 }], risks: paged([]) });
    if (path.endsWith("/work-options")) return reply({ stages: [], executions: [], activities: [activity], materials: [] });
    if (path.endsWith("/work")) return reply(paged(url.searchParams.get("kind") === "TASK" ? [work] : []));
    if (path.endsWith("/activities")) return reply([activity]);
    if (path.endsWith("/activities/taste-activity")) return reply({ agenda: [], resources: [], materials: [] });
    if (path.endsWith("/materials")) return reply(paged([]));
    if (path.endsWith("/material-categories")) return reply([{ id: "taste-category", name: "过程记录", status: "ACTIVE", sortOrder: 0, revision: 1 }]);
    if (path.endsWith("/indicators")) return reply(paged([{ id: "taste-indicator", name: "培训参与人次", unit: "人次", target: 80, actual: 67, calculation: "按实际出席名单统计", explanation: "首场完成签到核对", revision: 1 }]));
    if (path.endsWith("/communications") || path.endsWith("/resource-usages")) return reply([]);
    if (path.endsWith("/admin/identity")) return reply(identity);
    if (path.endsWith("/admin/identity/audit")) return reply([audit]);
    if (path.endsWith("/audit")) return reply(paged([{ ...audit, action: "PROJECT_UPDATE", beforeData: { revision: 2 }, afterData: { revision: 3 } }]));
    if (path.endsWith("/admin/project-templates")) return reply({ types: [projectType], templates: [] });
    if (path === "/api/v1/resources") return reply(paged([{ ...resource, kind: url.searchParams.get("kind") || resource.kind }]));
    if (path.startsWith("/api/v1/resources/") && (path.endsWith("/files") || path.endsWith("/history"))) return reply([]);
    if (path.endsWith("/recycle-bin")) return reply(paged([{ id: "taste-recycled", name: "已取消的秋季企业走访项目", code: "RS-2026-019", revision: 1, status: "CANCELLED", deletedAt: stamp, deletedBy: user.displayName }]));
    if (path.endsWith("/races/file-policy")) return reply({ available: false, maxBytes: 10485760, maxImagePixels: 20000000, extensions: ["png", "jpg"] });
    if (path.endsWith("/races")) return reply(paged([race]));
    if (path.endsWith("/races/taste-race")) return reply(race);
    if (path.endsWith("/races/taste-race/history")) return reply([]);
    if (path.endsWith("/races/taste-race/playback")) return reply({clients:[],serverRevision:race.revision});
    unknown.push(path); return route.fulfill({ status: 404, json: { code: "TEST_ROUTE_MISSING", message: "测试夹具缺少接口" } });
  });
  return { unknown, writes };
}
