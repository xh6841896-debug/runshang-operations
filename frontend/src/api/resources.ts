import { apiRequest } from "./http";
import type { PageResult } from "./projects";
/** 共享资源字段固定，历史业务使用快照，联系人不创建登录账号。 */
export type ResourceKind = "ENTERPRISE" | "LECTURER" | "PARTNER" | "VENUE";
export const resourceLabels: Record<ResourceKind, string> = { ENTERPRISE: "企业", LECTURER: "讲师", PARTNER: "合作单位", VENUE: "场地" };
export interface ResourceProfile { contact: string; phone: string; address: string; industry: string; businessStatus: string; expertise: string; organization: string; resourceType: string; capacity: number; facilities: string; logistics: string; notes: string }
export interface Resource { id: string; coverId?: string | null; kind: ResourceKind; name: string; region: string; creditCode: string | null; profile: ResourceProfile; status: string; revision: number }
// 企业合并为一个分类入口，使用可容纳完整行业名称的 industry；旧类型与机构字段仍保留在主档中。
export function resourceCategory(resource: Resource): string {
  const profile = resource.profile;
  return (resource.kind === "ENTERPRISE" ? profile.industry || profile.resourceType : profile.resourceType || profile.industry) || resourceLabels[resource.kind];
}
/** 项目内选择仅返回名称和地区，不因负责人资格开放资源主档联系人、附件或写权限。 */
export type ResourceOption = Pick<Resource, "id" | "kind" | "name" | "region" | "status">;
export const resourceApi = {
  list: (kind: ResourceKind, search = "", page = 0) => apiRequest<PageResult<Resource>>(`/resources?${new URLSearchParams({ kind, search, page: String(page) })}`),
  projectOptions: (projectId: string, kind: ResourceKind, search = "", page = 0) => apiRequest<PageResult<ResourceOption>>(`/projects/${projectId}/resource-options?${new URLSearchParams({ kind, search, page: String(page) })}`),
};
export const emptyProfile = (): ResourceProfile => ({ contact: "", phone: "", address: "", industry: "", businessStatus: "", expertise: "", organization: "", resourceType: "", capacity: 0, facilities: "", logistics: "", notes: "" });
