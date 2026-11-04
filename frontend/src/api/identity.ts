import { apiRequest } from "./http";
import { readArrayPage } from "./pagination";

/** 身份管理接口视图只包含管理必需数据，密码、TOTP 密钥和恢复码不会出现在列表中。 */
export type IdentityStatus = "ACTIVE" | "DISABLED";
export interface Department {
  id: string; code: string; name: string; parentId: string | null; managerEmployeeId: string | null;
  status: IdentityStatus; sortOrder: number; revision: number;
}
export interface Employee {
  id: string; username: string; displayName: string; departmentId: string; roleIds: string[]; positionIds?: string[];
  status: IdentityStatus; revision: number; passwordChangeRequired: boolean; mfaEnrolled: boolean;
}
export const readScopeLabels:Record<string,string>={NONE:'无项目范围',PARTICIPATING:'参与或负责的项目',DEPARTMENT:'本部门及参与的项目',COMPANY:'全公司项目',SELECTED:'指定项目'};
export const writeScopeLabels:Record<string,string>={NONE:'不允许维护',RESPONSIBLE:'负责或明确授予管理职责的项目',DEPARTMENT:'本部门及负责的项目',COMPANY:'全公司项目',SELECTED:'指定项目'};
export interface PermissionPreview {readProjects?:{id:string;name:string}[];writeProjects?:{id:string;name:string}[];disabled?:boolean;inactiveRole?:boolean; operations?:string[]; affectedEmployees?:number;added?:string[];removed?:string[];readScope?:string;writeScope?:string;readableProjects?:number;manageableProjects?:number;roles?:{name:string;readScope:string;writeScope:string}[];projects?:{id:string;name:string;canManage:boolean;canDownload:boolean;canDelete:boolean}[] }
export interface IdentityRole { readScope?:string;writeScope?:string;readProjectIds?:string[];writeProjectIds?:string[];
  id: string; code: string; name: string; description: string | null; systemRole: boolean;
  importantRole: boolean; status: IdentityStatus; revision: number; permissionIds: string[];
}
// 岗位只描述内部员工职责，不参与角色授权或外部账号创建。
export interface Position { id:string;code:string;name:string;description:string;status:IdentityStatus;sortOrder:number;revision:number;employeeCount:number }
export interface Permission { id: string; code: string; description: string }
export interface IdentityOverview { departments: Department[]; employees: Employee[]; roles: IdentityRole[]; permissions: Permission[]; positions?: Position[] }
export interface IdentityLog {
  id: string; action: string; resourceType: string; resourceId: string; actorName: string | null;
  reason: string; requestId: string; beforeData: string; afterData: string; occurredAt: string;
}
export type EditorKind = "departments" | "employees" | "roles" | "positions";
export type IdentityRecord = Department | Employee | IdentityRole | Position;
export const identityApi = {
  preview:(value:unknown)=>apiRequest<PermissionPreview>("/admin/identity/permission-preview",{method:"POST",body:JSON.stringify(value)}),
  projectOptions:(search:string,ids:string[]=[])=>apiRequest<{id:string;name:string}[]>("/admin/identity/project-options?"+new URLSearchParams({search,...ids.length?{ids:ids.join(',')}:{}})),
  overview: () => apiRequest<IdentityOverview>("/admin/identity"),
  save: (kind: EditorKind, id: string | undefined, body: unknown) => apiRequest<string>(`/admin/identity/${kind}${id ? `/${id}` : ""}`, {
    method: id ? "PUT" : "POST", body: JSON.stringify(body),
  }),
  batch: (employees: unknown[]) => apiRequest<string[]>("/admin/identity/employees/batch", { method: "POST", body: JSON.stringify({ employees }) }),
  action: (id: string, action: string, body: unknown) => apiRequest<void>(`/admin/identity/employees/${id}/${action}`, { method: "POST", body: JSON.stringify(body) }),
  // 仅转换显示范围，不扩大审计接口授权或伪造总数。
  logPage: (page: number, pageSize: number) => readArrayPage(index => apiRequest<IdentityLog[]>(`/admin/identity/audit?page=${index}`), page, pageSize, 50),
  logs: (page: number) => apiRequest<IdentityLog[]>(`/admin/identity/audit?page=${page}`),
};
