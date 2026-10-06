import { apiRequest } from "./http";
import type { PageResult } from "./projects";
/** 共享资源字段固定，历史业务使用快照，联系人不创建登录账号。 */
export type ResourceKind = "ENTERPRISE" | "LECTURER" | "PARTNER" | "VENUE";
export const resourceLabels: Record<ResourceKind, string> = { ENTERPRISE: "企业", LECTURER: "讲师", PARTNER: "合作单位", VENUE: "场地" };
export interface ResourceProfile { contact: string; phone: string; address: string; industry: string; businessStatus: string; expertise: string; organization: string; resourceType: string; capacity: number; facilities: string; logistics: string; notes: string }
export interface Resource { id: string; coverId?: string | null; kind: ResourceKind; name: string; region: string; creditCode: string | null; profile: ResourceProfile; status: string; revision: number }
export const resourceApi = { list: (kind: ResourceKind, search = "", page = 0) => apiRequest<PageResult<Resource>>(`/resources?${new URLSearchParams({ kind, search, page: String(page) })}`) };
export const emptyProfile = (): ResourceProfile => ({ contact: "", phone: "", address: "", industry: "", businessStatus: "", expertise: "", organization: "", resourceType: "", capacity: 0, facilities: "", logistics: "", notes: "" });
