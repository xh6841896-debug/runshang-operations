import { apiRequest } from "./http";
import { requestPage } from "./pagination";

/** 类型直接创建项目；项目冻结配置只读，旧模板字段保留历史项目和旧客户端兼容。 */
export type Status = "ACTIVE" | "DISABLED";
export type ProjectModule = "activities" | "lecturers" | "roster" | "attendance" | "evaluation" | "enterpriseService";
export const moduleLabels: Record<ProjectModule, string> = { activities: "活动", lecturers: "讲师", roster: "名单", attendance: "签到", evaluation: "评价", enterpriseService: "企业服务" };
export const confirmationLabels = { SYSTEM_ADMIN: "系统管理员", COMPANY_LEADER: "董事长 / 总经理", DEPARTMENT_MANAGER: "部门总监" };
export interface StagePreset { code: string; name: string; description: string }
export interface PlanPreset { name: string; stageCode: string; description: string }
export interface IndicatorPreset { name: string; unit: string; target: number; calculation: string }
export interface MaterialPreset { name: string; required: boolean; description: string; categoryId?: string | null; directoryName?: string }
export interface ExecutionPreset { name: string; description: string; fields: Array<"location" | "result" | "participants">; materials?: MaterialPreset[] }
/** 问卷题目随发布快照保存，项目场次复制后独立调整；评分统一为 1 至 5 分。 */
export interface EvaluationQuestion { code: string; title: string; type: "SCORE" | "SINGLE" | "MULTI" | "TEXT"; required: boolean; options: string[] }
export interface TemplateDefinition {
  modules: ProjectModule[]; stages: StagePreset[]; milestones: PlanPreset[]; tasks: PlanPreset[];
  indicators: IndicatorPreset[]; materials: MaterialPreset[]; executionTypes: ExecutionPreset[];
  confirmationRole: keyof typeof confirmationLabels;
  evaluationQuestions?: EvaluationQuestion[];
}
export const emptyDefinition = (): TemplateDefinition => ({ modules: [], stages: [], milestones: [], tasks: [], indicators: [], materials: [], executionTypes: [], confirmationRole: "DEPARTMENT_MANAGER" });
/** 自定义模块仅承载说明与资料，使用稳定编号关联材料。 */
export interface CustomMaterialModule { id:string; name:string; description:string }
export interface ProjectType { customModules?:CustomMaterialModule[]; id: string; code: string; name: string; description: string; status: Status; sortOrder: number; revision: number; modules?: ProjectModule[]; confirmationRole?: keyof typeof confirmationLabels }
export interface ProjectTemplate { id: string; typeId: string; code: string; name: string; description: string; status: Status; definition: TemplateDefinition; publishedVersion: number; revision: number }
export interface TemplateSnapshot { source?: "TYPE"; typeId: string; typeCode: string; typeName: string; templateId?: string; templateCode?: string; templateName?: string; description: string; version?: number; definition: TemplateDefinition }
export interface TemplateVersion { id: string; typeId?: string; version: number; snapshot: TemplateSnapshot; publishedAt?: string }
export interface TemplateOverview { types: ProjectType[]; templates: ProjectTemplate[] }
export interface ProjectCatalog { types: (Pick<ProjectType,"id"|"code"|"name"|"description"> & Partial<Pick<ProjectType,"modules"|"confirmationRole">>)[]; versions: TemplateVersion[] }
export interface ProjectOptions {
  employees: { id: string; displayName: string; departmentId: string; canManage: boolean }[];
  departments: { id: string; name: string }[]; administrator: boolean; employeeId: string; departmentId: string;
}
/** 项目周期以业务本地时间保存到分钟；历史纯日期仍可读取，避免编辑时丢失计划时分。 */
export interface ProjectDetails { name: string; departmentId: string; managerId: string; serviceUnit: string; region: string; targetAudience: string; objective: string; startDate: string | null; endDate: string | null }
/** 进度由后端按任务完成数统一计算；无任务为 null，兼容旧响应时保持空态。 */
export interface Project extends ProjectDetails { taskTotal?: number; taskCompleted?: number; progress?: number | null; id: string; code: string; typeId: string; departmentName: string; managerName: string; status: string; revision: number; snapshot: TemplateSnapshot; createdAt: string; updatedAt: string }
export interface ProjectMember { id: string; employeeId: string; displayName: string; departmentName: string; employeeStatus: Status; responsibility: "MANAGER"|"MEMBER"; duties: string; joinedAt: string; leftAt: string | null }
/** 身份用于说明当前职责；操作仍依据服务端能力与项目状态，不能从身份名称推导授权。 */
export interface ProjectHandover {work:{id:string;name:string;kind:import('./execution').WorkKind}[];materials:{id:string;name:string;status:string}[]}
export interface ProjectDetail extends Project { currentRole?:'OWNER'|'CO_MANAGER'|'AUTHORIZED_MANAGER'|'MEMBER'|'VIEWER'; canReportIssue?:boolean; customModules?:CustomMaterialModule[]; enabledModules: ProjectModule[]; canManage: boolean; members: ProjectMember[]; executionInitialized: boolean; confirmerId: string | null; confirmerName: string | null; confirmedBy: string | null; confirmedAt: string | null }
export interface ProjectLog { id: string; action: string; reason: string; occurredAt: string; actorName: string; beforeData: unknown; afterData: unknown; requestId: string }
export interface PageResult<T> { items: T[]; page: number; total: number }
const body = (value: unknown): RequestInit => ({ body: JSON.stringify(value) });
export const templateApi = {
  overview: () => apiRequest<TemplateOverview>("/admin/project-templates"),
  saveType: (id: string | undefined, value: Omit<ProjectType,"id"|"revision"> & { revision?: number; reason: string }) => apiRequest<string>(`/admin/project-templates/types${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", ...body(value) }),
  save: (id: string | undefined, value: Omit<ProjectTemplate,"id"|"publishedVersion"|"revision"> & { revision?: number; reason: string }) => apiRequest<string>(`/admin/project-templates/templates${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", ...body(value) }),
  publish: (id: string, revision: number, reason: string) => apiRequest<string>(`/admin/project-templates/templates/${id}/publish`, { method: "POST", ...body({ revision, reason }) }),
  versions: (id: string) => apiRequest<TemplateVersion[]>(`/admin/project-templates/templates/${id}/versions`),
};
export const projectApi = {
  // 显示页大小由适配器转换，服务端权限和既有固定分页契约保持一致。
  list: (search: string, typeId: string, page: number, pageSize = 25) => requestPage<Project>(`/projects?${new URLSearchParams({ search, ...(typeId ? { typeId } : {}) })}`, page, pageSize),
  catalog: () => apiRequest<ProjectCatalog>("/projects/catalog"),
  options: (projectId?: string) => apiRequest<ProjectOptions>(`/projects/options${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ""}`),
  detail: (id: string) => apiRequest<ProjectDetail>(`/projects/${id}`),
  create: (value: { code?: string; typeId: string; templateVersionId?: string; details: ProjectDetails; reason?: string }) => apiRequest<string>("/projects", { method: "POST", ...body(value) }),
  update: (id: string, details: ProjectDetails, revision: number, reason: string, transferAssignments=false) => apiRequest<void>(`/projects/${id}`, { method: "PUT", ...body({ details, revision, reason, transferAssignments }) }),
  member: (id: string, value: { employeeId: string; responsibility: "MANAGER"|"MEMBER"; duties: string; revision: number; reason: string }) => apiRequest<void>(`/projects/${id}/members`, { method: "POST", ...body(value) }),
  // 批量授权在服务端同一事务内复核全部员工与项目修订号，避免部分成功后覆盖成员权限。
  members: (id: string, value: { employeeIds: string[]; responsibility: "MANAGER"|"MEMBER"; duties: string; revision: number; reason: string }) => apiRequest<void>(`/projects/${id}/members/batch`, { method: "POST", ...body(value) }),
  handover: (id:string,employeeId:string) => apiRequest<ProjectHandover>(`/projects/${id}/members/${employeeId}/handover`),
  remove: (id: string, employeeId: string, revision: number, reason: string,handoverTo?:string) => apiRequest<void>(`/projects/${id}/members/${employeeId}/remove`, { method: "POST", ...body({ revision, reason,handoverTo }) }),
  logs: (id: string, page: number, pageSize = 25) => requestPage<ProjectLog>(`/projects/${id}/audit`, page, pageSize),
};
