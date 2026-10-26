import { apiRequest } from "./http";

/** 字段 ID 是资料关联键；改标题或排序不改 ID，报名回执另存提交时的字段快照。 */
export type FieldType = "TEXT" | "TEXTAREA" | "PHONE" | "EMAIL" | "NUMBER" | "SELECT" | "RADIO" | "CHECKBOX" | "DATE";
export interface RegistrationField { id: string; scope: "ENTERPRISE" | "PERSON"; type: FieldType; label: string; required: boolean; placeholder: string; options: string[] }
export type Answer = string | string[];
export type Answers = Record<string, Answer>;
export interface RegistrationDefinition { schemaVersion: 1; title: string; intro: string; notice: string; successMessage: string; primaryColor: string; backgroundColor: string; coverColor: string; radius: number; fontSize: number; layout: "card" | "plain"; showLogo: boolean; showEventInfo: boolean; fields: RegistrationField[] }
export interface RegistrationDesign { revision: number; publishedVersion: number; draft: RegistrationDefinition; history: { version: number; publishedAt: string }[] }
export interface RegistrationTemplate { id: string; name: string; definition: RegistrationDefinition; createdAt: string }
export const fieldTypes: Record<FieldType, string> = { TEXT: "单行文本", TEXTAREA: "多行文本", PHONE: "手机号", EMAIL: "邮箱", NUMBER: "数字", SELECT: "下拉选择", RADIO: "单选", CHECKBOX: "多选", DATE: "日期" };
export const coreFields = new Set(["enterpriseName", "name", "phone", "position"]);
export function defaultRegistration(): RegistrationDefinition {
  const field = (id: string, label: string, scope: RegistrationField["scope"], type: FieldType, required: boolean): RegistrationField => ({ id, label, scope, type, required, placeholder: `请输入${label}`, options: [] });
  return { schemaVersion: 1, title: "", intro: "", notice: "报名资料仅用于本次活动，请填写准确的参会信息。", successMessage: "报名已提交，工作人员将核验参会资料。", primaryColor: "#1267a7", backgroundColor: "#f3f7fa", coverColor: "#eaf3fa", radius: 12, fontSize: 15, layout: "card", showLogo: true, showEventInfo: true, fields: [field("enterpriseName", "企业名称", "ENTERPRISE", "TEXT", true), field("name", "姓名", "PERSON", "TEXT", true), field("phone", "手机号", "PERSON", "PHONE", true), field("position", "职务", "PERSON", "TEXT", false)] };
}
export function registrationStyle(d: RegistrationDefinition) { return { "--form-primary": d.primaryColor, "--form-background": d.backgroundColor, "--form-cover": d.coverColor, "--form-radius": `${d.radius}px`, "--form-font": `${d.fontSize}px` }; }
const input = (value: unknown) => ({ body: JSON.stringify(value) });
const path = (p: string, a: string) => `/projects/${p}/activities/${a}/registration-page`;
export const registrationPageApi = {
  get: (p: string, a: string) => apiRequest<RegistrationDesign>(path(p, a)),
  save: (p: string, a: string, revision: number, definition: RegistrationDefinition) => apiRequest<RegistrationDesign>(path(p, a), { method: "PUT", ...input({ revision, definition }) }),
  publish: (p: string, a: string, revision: number) => apiRequest<RegistrationDesign>(`${path(p, a)}/publish`, { method: "POST", ...input({ revision }) }),
  restore: (p: string, a: string, revision: number, version: number) => apiRequest<RegistrationDesign>(`${path(p, a)}/restore`, { method: "POST", ...input({ revision, version }) }),
  templates: () => apiRequest<RegistrationTemplate[]>("/registration-page-templates"),
  template: (p: string, a: string, name: string, definition: RegistrationDefinition) => apiRequest<string>(`${path(p, a)}/templates`, { method: "POST", ...input({ name, definition }) }),
};
