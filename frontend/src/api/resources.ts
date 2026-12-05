import { apiRequest } from "./http";
import { requestPage } from "./pagination";
import type { PageResult } from "./projects";
/** 共享资源字段固定，历史业务使用快照，联系人不创建登录账号。 */
// 合作单位表单和列表共用建议项；仍可录入其他组织类型。
export const partnerTypes = ["党政机关", "事业单位", "国有企业", "民营企业", "社会组织"];
export type ResourceKind = "ENTERPRISE" | "LECTURER" | "PARTNER" | "VENUE";
export const resourceLabels: Record<ResourceKind, string> = { ENTERPRISE: "企业", LECTURER: "讲师", PARTNER: "合作单位", VENUE: "场地" };
export interface ResourceProfile { contact: string; phone: string; address: string; industry: string; businessStatus: string; expertise: string; organization: string; resourceType: string; capacity: number; facilities: string; logistics: string; notes: string; lecturerPhone?: string; position?: string }
export interface Resource { id: string; coverId?: string | null; kind: ResourceKind; name: string; region: string; creditCode: string | null; profile: ResourceProfile; status: string; revision: number }
// 企业合并为一个分类入口，使用可容纳完整行业名称的 industry；旧类型与机构字段仍保留在主档中。
export function resourceCategory(resource: Resource): string {
  const profile = resource.profile;
  return (resource.kind === "ENTERPRISE" ? profile.industry || profile.resourceType : profile.resourceType || profile.industry) || resourceLabels[resource.kind];
}
/** 项目内选择仅返回名称和地区，不因负责人资格开放资源主档联系人、附件或写权限。 */
export type ResourceOption = Pick<Resource, "id" | "kind" | "name" | "region" | "status">;
export const resourceApi = {
  // 分页转换不改变共享主档筛选和项目资源选项的权限范围。
  list: (kind: ResourceKind, search = "", page = 0, pageSize = 25, filters: {region?:string;category?:string;status?:string} = {}) => requestPage<Resource>(`/resources?${new URLSearchParams({ kind, search, ...filters })}`, page, pageSize),
  projectOptions: (projectId: string, kind: ResourceKind, search = "", page = 0, pageSize = 25) => requestPage<ResourceOption>(`/projects/${projectId}/resource-options?${new URLSearchParams({ kind, search })}`, page, pageSize),
};
export const emptyProfile = (): ResourceProfile => ({ contact: "", phone: "", address: "", industry: "", businessStatus: "", expertise: "", organization: "", resourceType: "", capacity: 0, facilities: "", logistics: "", notes: "", lecturerPhone: "", position: "" });
