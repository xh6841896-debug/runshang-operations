// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。
import "../styles/online/execution.css";
import { apiRequest } from "./runtime.js";
import { a as T, r as c } from "./pagination.js";
const shared_N = {
  DRAFT: "草稿",
  PENDING_CONFIRMATION: "待立项确认",
  ACTIVE: "执行中",
  PENDING_CLOSE: "待结项确认",
  CLOSED: "已结项",
  CANCELLED: "已取消",
};
const shared_C = { STAGE: "阶段", MILESTONE: "里程碑", TASK: "任务", EXECUTION: "执行记录", ISSUE: "问题" };
const shared_R = {
  NOT_STARTED: "未开始",
  IN_PROGRESS: "进行中",
  COMPLETED: "已完成",
  BLOCKED: "已阻塞",
  CANCELLED: "已取消",
};
const shared_p = { LOW: "低", NORMAL: "普通", HIGH: "高" };
const shared_A = {
  BLOCKED: "已阻塞",
  OVERDUE: "已逾期",
  OPEN_ISSUE: "待处理问题",
  DUE_SOON: "3天内到期",
  INDICATOR_GAP: "指标未达标",
  CONFIRMATION: "待立项确认",
  TODO: "待执行",
  MATERIAL_MISSING: "材料待收集",
  ACTIVITY_SOON: "活动临近或逾期",
  SERVICE_OPEN: "辅导未闭环",
  CLOSURE: "待结项确认",
};
const shared_L = {
  SUBMIT: "提交立项",
  CONFIRM: "确认立项",
  RETURN: "退回草稿",
  WITHDRAW: "退回草稿",
  CANCEL: "取消项目",
  REOPEN: "重新开启",
};
const shared_i = (s) => ({ body: JSON.stringify(s) });
const shared_e = (s) => `/projects/${s}`;
const shared_$ = {
  confirmation: (s) => apiRequest(`${shared_e(s)}/confirmation`),
  confirmer: (s, o, t) =>
    apiRequest(`${shared_e(s)}/confirmers`, {
      method: "POST",
      ...shared_i({ employeeId: o, revision: t, reason: "" }),
    }),
  transition: (s, o) => apiRequest(`${shared_e(s)}/transition`, { method: "POST", ...shared_i(o) }),
  work: (s, o, t, r = 25) => c(`${shared_e(s)}/work?kind=${o}`, t, r),
  options: (s) => apiRequest(`${shared_e(s)}/work-options`),
  saveWork: (s, o, t) =>
    apiRequest(`${shared_e(s)}/work${o ? `/${o}` : ""}`, { method: o ? "PUT" : "POST", ...shared_i(t) }),
  progress: (s, o, t) => apiRequest(`${shared_e(s)}/work/${o}/progress`, { method: "POST", ...shared_i(t) }),
  logs: (s, o, t, r = 25) => c(`${shared_e(s)}/work/${o}/logs`, t, r),
  log: (s, o, t) => apiRequest(`${shared_e(s)}/work/${o}/logs`, { method: "POST", ...shared_i({ content: t }) }),
  indicators: (s, o, t = 25) => c(`${shared_e(s)}/indicators`, o, t),
  indicator: (s, o, t) =>
    apiRequest(`${shared_e(s)}/indicators${o ? `/${o}` : ""}`, { method: o ? "PUT" : "POST", ...shared_i(t) }),
  overview: async (s, o, t = 25) => {
    let r;
    const E = await T(
      async (n) => {
        const O = await apiRequest(`${shared_e(s)}/execution-overview?page=${n}`);
        return ((r = O), O.risks);
      },
      o,
      t,
    );
    return { ...r, risks: E };
  },
  workspace: async (s, o = 25) => {
    let t = [];
    const r = await T(
      async (E) => {
        const n = await apiRequest(
          `/projects/notices?${new URLSearchParams({ status: s.status, priority: s.priority, deadline: s.deadline, ...(s.projectId ? { projectId: s.projectId } : {}), page: String(E) })}`,
        );
        return ((t = n.counts), n.todos);
      },
      s.page,
      o,
    );
    return { counts: t, todos: r };
  },
};
const shared_P = (s) =>
  ({
    STAGE: "stages",
    MILESTONE: "stages",
    TASK: "tasks",
    EXECUTION: "executions",
    ISSUE: "issues",
    INDICATOR: "indicators",
    CONFIRMATION: "overview",
    MATERIAL: "materials",
    ACTIVITY: "activities",
    ENTERPRISE_SERVICE: "enterpriseService",
    CLOSURE: "overview",
  })[s];

export { shared_N, shared_C, shared_R, shared_p, shared_A, shared_L, shared_i, shared_e, shared_$, shared_P };
export { shared_N as a };
export { shared_L as b };
export { shared_$ as e };
export { shared_C as k };
export { shared_p as p };
export { shared_A as r };
export { shared_R as s };
export { shared_P as w };
