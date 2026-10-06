import { apiRequest } from "./http";
/** 专用模块服务端字段保持明确类型；ISO 时间统一携带时区，避免浏览器本地时间误写。 */
export interface Activity { id: string; name: string; kind: string; starts_at: string; ends_at: string; region: string; capacity: number; roster_deadline: string | null; venue_id: string | null; venue_details: string; logistics: string; meeting_url: string; status: string; result: string; revision: number }
export interface Agenda { id: string; name: string; kind: string; sort_order: number; starts_at: string; ends_at: string; lecturer_id: string | null; description: string; revision: number; confirmed_at: string | null; cancelled: boolean; cancellation_reason: string }
export const activityTypes: Record<string, string> = { TRAINING: "集中培训", VISIT: "上门辅导", ONLINE: "线上培训", HYBRID: "混合培训" };
export const activityStates: Record<string, string> = { PLANNED: "计划中", COMPLETED: "已完成", CANCELLED: "已取消" };
export const rosterStates: Record<string, string> = { PENDING: "待核验", FORMAL: "正式", WAITLIST: "候补", REJECTED: "拒绝", CANCELLED: "取消" };
export const attendanceStates: Record<string, string> = { PRESENT: "正常", LATE: "迟到", EARLY: "早退", LEAVE: "请假", ABSENT: "缺席", MAKEUP: "补签" };
export const activityApi = { list: (project: string) => apiRequest<Activity[]>(`/projects/${project}/activities`) };
export function localDateTime(value?: string | null): string { if (!value) return ""; const date = new Date(value); return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }
