import { apiRequest } from "./http";
import type { BindingCard } from "./participants";
import type { Answers, RegistrationDefinition } from "./registration-pages";

/** 管理接口使用员工会话；公开报名仍由统一入口携带 CSRF，不允许表单选择后台身份或名单状态。 */
export interface RegistrationLink { enabled: boolean; accepting: boolean; url: string; qrDataUrl: string; addressConfigured: boolean; registrations: number }
export interface PublicActivity { name: string; startsAt: string; endsAt: string; region: string; deadline: string; accepting: boolean; wechatEnabled: boolean; wechatConfigured: boolean; wechatIdentified: boolean; design?: { version: number; definition: RegistrationDefinition } }
export interface RegistrationPerson { name: string; phone: string; position: string }
export interface RegistrationSubmission { submissionId: string; enterpriseName: string; participants: RegistrationPerson[]; consent: boolean; selfIndex?: number; custom?: { version: number; data: { enterprise: Answers; participants: Answers[] } } }
export interface RegistrationReceipt { number: string; participants: number; submittedAt: string; bindingLinks?: BindingCard[] }
export const registrationApi = {
  link: (project: string, activity: string) => apiRequest<RegistrationLink>(`/projects/${project}/activities/${activity}/registration`),
  manage: (project: string, activity: string, action: "ENABLE" | "DISABLE" | "ROTATE") => apiRequest<RegistrationLink>(`/projects/${project}/activities/${activity}/registration`, { method: "POST", body: JSON.stringify({ action }) }),
  activity: (token: string) => apiRequest<PublicActivity>(`/public/registrations/${encodeURIComponent(token)}`),
  // 超时只结束本次等待，不能视作事务失败；页面用同一编号查询或重试。
  submit: (token: string, input: RegistrationSubmission) => apiRequest<RegistrationReceipt>(`/public/registrations/${encodeURIComponent(token)}`, { method: "POST", body: JSON.stringify(input), signal: AbortSignal.timeout(20000) }),
  receipt: (token: string, submissionId: string) => apiRequest<RegistrationReceipt | null>(`/public/registrations/${encodeURIComponent(token)}/receipt`, { method: "POST", body: JSON.stringify({ submissionId }), signal: AbortSignal.timeout(8000) }),
};
