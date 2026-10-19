import { apiRequest } from "./http";
import { appPath } from "../app-path";

/** 参会身份由后端微信回调验证；浏览器不提交 OpenID，也不获得员工权限或其他人员名单。 */
export interface BindingCard { rosterId: string; name: string; url: string; bound: boolean }
export interface BindingView { activity: string; name: string; enterprise: string; rosterStatus: string; configured: boolean; identified: boolean; bound: boolean; mine: boolean; accepting: boolean }
export interface CheckInView { activity: string; node: string; phase: string; name: string; enterprise: string; startsAt: string; endsAt: string; attendanceStatus: string; checkedAt: string | null; configured: boolean; identified: boolean }
export interface CheckInLink { enabled: boolean; configured: boolean; url: string; qrDataUrl: string; startsAt: string | null; endsAt: string | null }
export const participantApi = {
  binding: (token: string) => apiRequest<BindingView>(`/public/participant-bindings/${encodeURIComponent(token)}`),
  bind: (token: string) => apiRequest<BindingView>(`/public/participant-bindings/${encodeURIComponent(token)}`, { method: "POST", body: JSON.stringify({ confirmed: true }) }),
  checkin: (token: string) => apiRequest<CheckInView>(`/public/check-ins/${encodeURIComponent(token)}`),
  confirm: (token: string) => apiRequest<CheckInView>(`/public/check-ins/${encodeURIComponent(token)}`, { method: "POST", body: JSON.stringify({ confirmed: true }) }),
  bindingLink: (project: string, activity: string, roster: string, action: "ENABLE" | "ROTATE") => apiRequest<BindingCard>(`/projects/${project}/activities/${activity}/roster/${roster}/wechat-link`, { method: "POST", body: JSON.stringify({ action, reason: action === "ROTATE" ? "重置参会人微信并更换绑定链接" : "生成参会人微信绑定链接" }) }),
  checkinLink: (project: string, activity: string, node: string) => apiRequest<CheckInLink>(`/projects/${project}/activities/${activity}/attendance/${node}/check-in`),
  manageCheckin: (project: string, activity: string, node: string, action: "ENABLE" | "DISABLE" | "ROTATE", startsAt?: string, endsAt?: string) => apiRequest<CheckInLink>(`/projects/${project}/activities/${activity}/attendance/${node}/check-in`, { method: "POST", body: JSON.stringify({ action, startsAt, endsAt }) }),
};
export function inWechat() { return /MicroMessenger/i.test(navigator.userAgent); }
export function beginWechat(kind: "registration" | "binding" | "checkin", token: string) {
  // 浏览器只保留是否已经跳转的布尔值；Cookie 不可用时提示重试，避免无限授权循环，不保存个人信息。
  try { sessionStorage.setItem("runshang-wechat-redirected", "1"); } catch { /* 不依赖持久存储验证微信身份。 */ }
  window.location.replace(appPath(`api/v1/public/wechat/start?${new URLSearchParams({ kind, token })}`));
}
export function mayAutoAuthorize() { try { return sessionStorage.getItem("runshang-wechat-redirected") !== "1"; } catch { return false; } }
export function authorized() { try { sessionStorage.removeItem("runshang-wechat-redirected"); } catch { /* 服务端会话是唯一身份依据。 */ } }
