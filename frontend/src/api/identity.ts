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
export interface IdentityRole {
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
