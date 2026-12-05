import { projectApi, type Project, type ProjectLog } from "./projects";
import { activityApi } from "./activities";
import { executionApi, workTab } from "./execution";

/** 辅助工作台复用已有授权接口，限定最近25个项目，避免在浏览器拉取全公司业务数据。 */
export interface CalendarEntry { id: string; name: string; date: string; projectId: string; projectName: string; tab: string; kind: string }
export interface ProjectUpdate extends ProjectLog { projectId: string; projectName: string }
export interface WorkspaceProjects { projects: Project[]; total: number }
export interface WorkspaceSection<T> { items: T[]; partial: boolean }

export async function workspaceProjects(): Promise<WorkspaceProjects> {
  const page = await projectApi.list("", "", 0);
  return {projects:[...page.items].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)),total:page.total};
}

/** 活动和到期待办分别从原授权接口查询，单一项目被撤权时只影响它自己的日程。 */
export async function workspaceCalendar(projects: Project[]): Promise<WorkspaceSection<CalendarEntry>> {
  const [workspace,activityResults] = await Promise.all([
    executionApi.workspace({status:"",priority:"",deadline:"",projectId:"",page:0}),
    Promise.allSettled(projects.filter(project=>project.snapshot.definition.modules.includes("activities")).map(async project=>({project,activities:await activityApi.list(project.id)}))),
  ]);
  const events: CalendarEntry[] = workspace.todos.items.filter(item=>!!item.dueDate).map(item=>({id:item.kind+"-"+item.id,name:item.name,date:item.dueDate!,projectId:item.projectId,projectName:item.projectName,tab:workTab(item.kind),kind:"待办到期"}));
  let calendarPartial = false;
  for(const result of activityResults) {
    if(result.status==="rejected"){calendarPartial=true;continue;}
    for(const activity of result.value.activities.filter(item=>item.status!=="CANCELLED")) {
      const date = new Date(activity.starts_at);
      const local = date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
      events.push({id:"activity-"+activity.id,name:activity.name,date:local,projectId:result.value.project.id,projectName:result.value.project.name,tab:"activities",kind:"项目活动"});
    }
  }
  return {items:events,partial:calendarPartial};
}

/** 动态查询独立失败和重试，不阻塞项目列表或活动日历。 */
export async function workspaceUpdates(projects: Project[]): Promise<WorkspaceSection<ProjectUpdate>> {
  let updatesPartial = false;
  const updateResults = await Promise.allSettled(projects.slice(0,5).map(async project=>({project,logs:await projectApi.logs(project.id,0)})));
  const updates: ProjectUpdate[] = [];
  for(const result of updateResults) {
    if(result.status==="rejected"){updatesPartial=true;continue;}
    for(const log of result.value.logs.items) updates.push({...log,projectId:result.value.project.id,projectName:result.value.project.name});
  }
  updates.sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt));
  return {items:updates.slice(0,8),partial:updatesPartial};
}
/** 使用真实后端审计动作；未知动作保留标识，避免把报名、签到等事件误称为项目更新。 */
export function updateLabel(action: string): string {
  const labels: Record<string,string> = {
    PROJECT_CONFIRMER_ADD: "添加项目确认人", PROJECT_CREATE:"创建项目",PROJECT_UPDATE:"更新项目资料",PROJECT_SUBMIT:"提交立项",PROJECT_CONFIRM:"确认立项",PROJECT_RETURN:"退回立项",PROJECT_WITHDRAW:"撤回立项",PROJECT_CANCEL:"取消项目",PROJECT_REOPEN:"重新开启项目",
    PROJECT_MEMBER_SAVE:"调整项目成员",PROJECT_MEMBER_BATCH_ADD:"批量添加项目成员",PROJECT_MEMBER_REMOVE:"移除项目成员",PROJECT_MODULES_CHANGE:"调整项目模块",PROJECT_CLOSE_SUBMIT:"提交结项",PROJECT_CLOSE_CONFIRM:"确认结项",PROJECT_CLOSE_RETURN:"退回关闭",PROJECT_CLOSE_WITHDRAW:"撤回关闭",PROJECT_EXPORT:"导出项目数据",
    ISSUE_REPORTED:"提交问题反馈",ISSUE_TASK_CREATE:"问题转为任务",PROJECT_MEMBER_HANDOVER:"交接项目工作",WORK_CREATE:"新增执行记录",WORK_UPDATE:"更新执行记录",WORK_PROGRESS:"更新工作进度",WORK_LOG_APPEND:"追加过程日志",INDICATOR_SAVE:"维护项目指标",
    ACTIVITY_SAVE:"维护活动",ACTIVITY_STATE:"调整活动状态",ACTIVITY_COPY:"复制活动",AGENDA_SAVE:"维护活动议程",AGENDA_REORDER:"调整议程顺序",RESOURCE_PHOTO:"设置讲师主照片",AGENDA_CANCEL:"取消议程",LECTURER_CONFIRM:"确认讲师",ACTIVITY_PARTNER_SAVE:"维护活动合作单位",
    ROSTER_SAVE:"维护参会名单",ROSTER_STATE:"调整参会状态",ATTENDANCE_NODE_CREATE:"新建签到节点",ATTENDANCE_MARK:"登记考勤",ONLINE_RECORD_CREATE:"新增线上参会记录",ONLINE_MANUAL_MATCH:"关联线上参会人员",
    REGISTRATION_ENABLE:"启用企业报名",REGISTRATION_DISABLE:"停用企业报名",REGISTRATION_ROTATE:"更新企业报名入口",PUBLIC_REGISTRATION:"提交企业报名",
    CHECKIN_ENABLE:"启用微信签到",CHECKIN_DISABLE:"停用微信签到",CHECKIN_ROTATE:"更新微信签到入口",WECHAT_LINK_ENABLE:"启用微信绑定",WECHAT_LINK_ROTATE:"更新微信绑定入口",WECHAT_BIND:"确认微信绑定",WECHAT_CHECKIN:"微信签到",
    EVALUATION_SURVEY_SAVE:"维护评价问卷",EVALUATION_RESPONSE_CREATE:"提交评价",EVALUATION_FEEDBACK:"记录评价反馈",ENTERPRISE_SERVICE_SAVE:"维护企业服务",SERVICE_FOLLOWUP_TASK:"生成服务跟进任务",
    RESOURCE_USE_REVIEW:"评价资源使用",PROJECT_COMMUNICATION:"新增沟通记录",RESOURCE_FILE_PREVIEW:"预览资源文件",RESOURCE_FILE_DOWNLOAD:"下载资源文件",
    MATERIAL_SAVE:"维护材料清单",MATERIAL_EXEMPT:"豁免材料",MATERIAL_RESTORE:"恢复材料要求",MATERIAL_SUPPLEMENT:"补充材料",MATERIAL_FILE_UPLOAD:"上传材料文件",MATERIAL_DOWNLOAD:"下载材料",MATERIAL_FINALIZE:"材料定稿",MATERIAL_UNFINALIZE:"取消材料定稿",
    MATERIAL_REVIEW_SUBMITTED:"提交材料审核",MATERIAL_REVIEW_FEEDBACK:"反馈材料审核",MATERIAL_REVIEW_VOID:"作废材料审核",MATERIAL_GENERATED_ARCHIVE:"归档系统报表",MATERIAL_ARCHIVE_EXPORT:"导出材料包",
    // 文件生命周期与历史活动建档采用业务名称，日志不展示内部动作码。
    FILE_TRASH:"文件移入回收站",FILE_RESTORE:"恢复文件",FILE_PURGE:"永久清空文件",HISTORICAL_ACTIVITY_CREATE:"补建历史活动",
    DEPARTMENT_CREATE:"新建部门",DEPARTMENT_UPDATE:"调整部门",EMPLOYEE_CREATE:"创建员工",EMPLOYEE_UPDATE:"调整员工",ROLE_CREATE:"创建角色",ROLE_UPDATE:"调整角色",PASSWORD_RESET:"重置密码",PASSWORD_CHANGE:"修改密码",SESSIONS_REVOKE:"撤销会话",
    MFA_RESET:"重置验证器",MFA_RECOVERY_USED:"使用恢复码登录",MFA_ENROLL:"绑定验证器",MFA_RECOVERY_REGENERATE:"更新恢复码",
  };
  return labels[action] || action;
}
