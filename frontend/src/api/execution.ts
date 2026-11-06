import { apiRequest } from "./http";
import { readPage, requestPage } from "./pagination";
import type { PageResult } from "./projects";

/** 通用执行契约与中文状态集中维护；前端权限仅决定入口，后端仍复核实时授权。 */
export const projectStates: Record<string, string> = { DRAFT: "草稿", PENDING_CONFIRMATION: "待立项确认", ACTIVE: "执行中", PENDING_CLOSE: "待结项确认", CLOSED: "已结项", CANCELLED: "已取消" };
export const kindLabels = { STAGE: "阶段", MILESTONE: "里程碑", TASK: "任务", EXECUTION: "执行记录", ISSUE: "问题" };
export type WorkKind = keyof typeof kindLabels;
export const stateLabels = { NOT_STARTED: "未开始", IN_PROGRESS: "进行中", COMPLETED: "已完成", BLOCKED: "已阻塞", CANCELLED: "已取消" };
export type WorkState = keyof typeof stateLabels;
export const priorityLabels = { LOW: "低", NORMAL: "普通", HIGH: "高" };
export const riskLabels: Record<string, string> = { BLOCKED: "已阻塞", OVERDUE: "已逾期", OPEN_ISSUE: "待处理问题", DUE_SOON: "3天内到期", INDICATOR_GAP: "指标未达标", CONFIRMATION: "待立项确认", TODO: "待执行", MATERIAL_MISSING: "材料待收集", ACTIVITY_SOON: "活动临近或逾期", SERVICE_OPEN: "辅导未闭环", CLOSURE: "待结项确认" };
export type TransitionAction = "SUBMIT" | "CONFIRM" | "RETURN" | "WITHDRAW" | "CANCEL" | "REOPEN";
// 返回草稿统一界面名称；接口动作保留区分，以免合并按钮改变管理者和确认人的授权边界。
export const actionLabels: Record<TransitionAction, string> = { SUBMIT: "提交立项", CONFIRM: "确认立项", RETURN: "退回草稿", WITHDRAW: "退回草稿", CANCEL: "取消项目", REOPEN: "重新开启" };
export interface WorkInput {
  revision: number; kind: WorkKind; name: string; description: string; stageId: string | null; executionId: string | null;
  executionType: string; ownerId: string | null; collaborators: string[]; startDate: string | null; dueDate: string | null;
  priority: keyof typeof priorityLabels; location: string; participants: string; reason: string;
  activityId: string | null; enterpriseId: string | null; materialId: string | null;
}
export interface WorkRecord extends Omit<WorkInput, "reason"> {
  serviceId?: string | null; reportedBy?:string|null; reporterName?:string|null; sourceIssueId?:string|null; createdTaskId?:string|null;
  activityName: string | null; enterpriseName: string | null; materialName: string | null;
  id: string; projectId: string; ownerName: string | null; stageName: string | null; executionName: string | null; status: WorkState; progress: number; result: string;
  updatedAt: string; overdue: boolean; dueSoon: boolean; canExecute: boolean; collaboratorNames: string | null;
}
export interface IndicatorInput { revision: number; name: string; unit: string; target: number; actual: number; calculation: string; explanation: string; reason: string }
export interface IndicatorRecord extends Omit<IndicatorInput, "reason"> { id: string }
export interface WorkLog { id: string; content: string; occurredAt: string; actorName: string }
export interface Risk { id: string; projectId: string; name: string; kind: WorkKind | "INDICATOR" | "CONFIRMATION" | "MATERIAL" | "ACTIVITY" | "ENTERPRISE_SERVICE" | "CLOSURE"; dueDate: string | null; risk: string }
export interface Todo extends Risk { projectName: string; status: WorkState; priority: keyof typeof priorityLabels; read: boolean }
export interface ExecutionOverview { counts: { kind: WorkKind; total: number; completed: number }[]; risks: PageResult<Risk> }
export interface Workspace { counts: { status: string; total: number }[]; todos: PageResult<Todo> }
const payload = (value: unknown): RequestInit => ({ body: JSON.stringify(value) });
const root = (id: string) => `/projects/${id}`;
export const executionApi = {
  confirmation: (id: string) => apiRequest<{ confirmers: { id: string; displayName: string }[]; eligibleEmployees?: { id: string; displayName: string; departmentId: string; departmentName: string }[]; canConfirm: boolean }>(`${root(id)}/confirmation`),
  // 显式添加员工仅授予当前项目确认职责，保留原有成员身份；后端每次复核在职状态与有效成员关系。
  confirmer: (id: string, employeeId: string, revision: number) => apiRequest<void>(`${root(id)}/confirmers`, { method: "POST", ...payload({ employeeId, revision, reason: "" }) }),
  transition: (id: string, value: { revision: number; action: TransitionAction; confirmerId?: string; reason: string }) => apiRequest<void>(`${root(id)}/transition`, { method: "POST", ...payload(value) }),
  work: (id: string, kind: WorkKind, page: number, pageSize = 25) => requestPage<WorkRecord>(`${root(id)}/work?kind=${kind}`, page, pageSize),
  options: (id: string) => apiRequest<{ stages: { id: string; name: string }[]; executions: { id: string; name: string }[]; activities: { id: string; name: string }[]; materials: { id: string; name: string }[] }>(`${root(id)}/work-options`),
  saveWork: (id: string, workId: string | undefined, value: WorkInput) => apiRequest<string>(`${root(id)}/work${workId ? `/${workId}` : ""}`, { method: workId ? "PUT" : "POST", ...payload(value) }),
  // 反馈和正式计划使用不同输入边界；成员不经由计划接口创建任务。
  reportIssue:(id:string,value:{name:string;description:string})=>apiRequest<string>(`${root(id)}/issue-feedback`,{method:'POST',...payload(value)}),
  taskFromIssue:(id:string,issue:string,value:WorkInput)=>apiRequest<string>(`${root(id)}/work/${issue}/task`,{method:'POST',...payload(value)}),
  progress: (id: string, workId: string, value: { revision: number; status: WorkState; progress: number; result: string; reason: string }) => apiRequest<void>(`${root(id)}/work/${workId}/progress`, { method: "POST", ...payload(value) }),
  logs: (id: string, workId: string, page: number, pageSize = 25) => requestPage<WorkLog>(`${root(id)}/work/${workId}/logs`, page, pageSize),
  log: (id: string, workId: string, content: string) => apiRequest<void>(`${root(id)}/work/${workId}/logs`, { method: "POST", ...payload({ content }) }),
  indicators: (id: string, page: number, pageSize = 25) => requestPage<IndicatorRecord>(`${root(id)}/indicators`, page, pageSize),
  indicator: (id: string, indicatorId: string | undefined, value: IndicatorInput) => apiRequest<string>(`${root(id)}/indicators${indicatorId ? `/${indicatorId}` : ""}`, { method: indicatorId ? "PUT" : "POST", ...payload(value) }),
  // 风险汇总保留真实统计，只对风险明细转换显示页。
  overview: async (id: string, page: number, pageSize = 25): Promise<ExecutionOverview> => {
    let summary!: ExecutionOverview;
    const risks = await readPage(async index => {
      const result = await apiRequest<ExecutionOverview>(`${root(id)}/execution-overview?page=${index}`);
      summary = result;
      return result.risks;
    }, page, pageSize);
    return { ...summary, risks };
  },
  // 工作台与消息中心共享待办范围，各服务端页仍保留相同的用户和项目筛选。
  workspace: async (filters: { status: string; priority: string; deadline: string; projectId: string; page: number }, pageSize = 25): Promise<Workspace> => {
    let counts: Workspace["counts"] = [];
    const todos = await readPage(async page => {
      const result = await apiRequest<Workspace>(`/projects/notices?${new URLSearchParams({ status: filters.status, priority: filters.priority, deadline: filters.deadline, ...(filters.projectId ? { projectId: filters.projectId } : {}), page: String(page) })}`);
      counts = result.counts;
      return result.todos;
    }, filters.page, pageSize);
    return { counts, todos };
  },
};
export const workTab = (kind: Risk["kind"]) => ({ STAGE: "stages", MILESTONE: "stages", TASK: "tasks", EXECUTION: "executions", ISSUE: "issues", INDICATOR: "indicators", CONFIRMATION: "overview", MATERIAL: "materials", ACTIVITY: "activities", ENTERPRISE_SERVICE: "enterpriseService", CLOSURE: "overview" })[kind];

