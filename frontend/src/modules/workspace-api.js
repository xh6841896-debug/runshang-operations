// 业务共享数据与方法；请求继续使用统一认证接口，组件库由正式依赖提供。

import { p as I } from "./project-api.js";
import { e as r } from "./activity-api.js";
import { e as N, w as S } from "./execution-api.js";
async function shared_P() {
  const [t, C] = await Promise.all([
      I.list("", "", 0),
      N.workspace({ status: "", priority: "", deadline: "", projectId: "", page: 0 }),
    ]),
    _ = [...t.items].sort((E, A) => A.updatedAt.localeCompare(E.updatedAt)),
    O = C.todos.items
      .filter((E) => !!E.dueDate)
      .map((E) => ({
        id: E.kind + "-" + E.id,
        name: E.name,
        date: E.dueDate,
        projectId: E.projectId,
        projectName: E.projectName,
        tab: S(E.kind),
        kind: "待办到期",
      })),
    s = await Promise.allSettled(
      _.filter((E) => E.snapshot.definition.modules.includes("activities")).map(async (E) => ({
        project: E,
        activities: await r.list(E.id),
      })),
    );
  let T = !1,
    e = !1;
  for (const E of s) {
    if (E.status === "rejected") {
      T = !0;
      continue;
    }
    for (const A of E.value.activities.filter((R) => R.status !== "CANCELLED")) {
      const R = new Date(A.starts_at),
        i =
          R.getFullYear() +
          "-" +
          String(R.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(R.getDate()).padStart(2, "0");
      O.push({
        id: "activity-" + A.id,
        name: A.name,
        date: i,
        projectId: E.value.project.id,
        projectName: E.value.project.name,
        tab: "activities",
        kind: "项目活动",
      });
    }
  }
  const o = await Promise.allSettled(_.slice(0, 5).map(async (E) => ({ project: E, logs: await I.logs(E.id, 0) }))),
    a = [];
  for (const E of o) {
    if (E.status === "rejected") {
      e = !0;
      continue;
    }
    for (const A of E.value.logs.items)
      a.push({ ...A, projectId: E.value.project.id, projectName: E.value.project.name });
  }
  return (
    a.sort((E, A) => A.occurredAt.localeCompare(E.occurredAt)),
    {
      projects: _,
      total: t.total,
      events: O,
      updates: a.slice(0, 8),
      partial: T || e,
      calendarPartial: T,
      updatesPartial: e,
    }
  );
}
function shared_n(t) {
  return (
    {
      PROJECT_CONFIRMER_ADD: "添加项目确认人",
      PROJECT_CREATE: "创建项目",
      PROJECT_UPDATE: "更新项目资料",
      PROJECT_SUBMIT: "提交立项",
      PROJECT_CONFIRM: "确认立项",
      PROJECT_RETURN: "退回立项",
      PROJECT_WITHDRAW: "撤回立项",
      PROJECT_CANCEL: "取消项目",
      PROJECT_REOPEN: "重新开启项目",
      PROJECT_MEMBER_SAVE: "调整项目成员",
      PROJECT_MEMBER_BATCH_ADD: "批量添加项目成员",
      PROJECT_MEMBER_REMOVE: "移除项目成员",
      PROJECT_MODULES_CHANGE: "调整项目模块",
      PROJECT_CLOSE_SUBMIT: "提交结项",
      PROJECT_CLOSE_CONFIRM: "确认结项",
      PROJECT_CLOSE_RETURN: "退回关闭",
      PROJECT_CLOSE_WITHDRAW: "撤回关闭",
      PROJECT_EXPORT: "导出项目数据",
      WORK_CREATE: "新增执行记录",
      WORK_UPDATE: "更新执行记录",
      WORK_PROGRESS: "更新工作进度",
      WORK_LOG_APPEND: "追加过程日志",
      INDICATOR_SAVE: "维护项目指标",
      ACTIVITY_SAVE: "维护活动",
      ACTIVITY_STATE: "调整活动状态",
      ACTIVITY_COPY: "复制活动",
      AGENDA_SAVE: "维护活动议程",
      AGENDA_CANCEL: "取消议程",
      LECTURER_CONFIRM: "确认讲师",
      ACTIVITY_PARTNER_SAVE: "维护活动合作单位",
      ROSTER_SAVE: "维护参会名单",
      ROSTER_STATE: "调整参会状态",
      ATTENDANCE_NODE_CREATE: "新建签到节点",
      ATTENDANCE_MARK: "登记考勤",
      ONLINE_RECORD_CREATE: "新增线上参会记录",
      ONLINE_MANUAL_MATCH: "关联线上参会人员",
      REGISTRATION_ENABLE: "启用企业报名",
      REGISTRATION_DISABLE: "停用企业报名",
      REGISTRATION_ROTATE: "更新企业报名入口",
      PUBLIC_REGISTRATION: "提交企业报名",
      CHECKIN_ENABLE: "启用微信签到",
      CHECKIN_DISABLE: "停用微信签到",
      CHECKIN_ROTATE: "更新微信签到入口",
      WECHAT_LINK_ENABLE: "启用微信绑定",
      WECHAT_LINK_ROTATE: "更新微信绑定入口",
      WECHAT_BIND: "确认微信绑定",
      WECHAT_CHECKIN: "微信签到",
      EVALUATION_SURVEY_SAVE: "维护评价问卷",
      EVALUATION_RESPONSE_CREATE: "提交评价",
      EVALUATION_FEEDBACK: "记录评价反馈",
      ENTERPRISE_SERVICE_SAVE: "维护企业服务",
      SERVICE_FOLLOWUP_TASK: "生成服务跟进任务",
      RESOURCE_USE_REVIEW: "评价资源使用",
      PROJECT_COMMUNICATION: "新增沟通记录",
      RESOURCE_FILE_PREVIEW: "预览资源文件",
      RESOURCE_FILE_DOWNLOAD: "下载资源文件",
      MATERIAL_SAVE: "维护材料清单",
      MATERIAL_EXEMPT: "豁免材料",
      MATERIAL_RESTORE: "恢复材料要求",
      MATERIAL_SUPPLEMENT: "补充材料",
      MATERIAL_FILE_UPLOAD: "上传材料文件",
      MATERIAL_DOWNLOAD: "下载材料",
      MATERIAL_FINALIZE: "材料定稿",
      MATERIAL_UNFINALIZE: "取消材料定稿",
      MATERIAL_REVIEW_SUBMITTED: "提交材料审核",
      MATERIAL_REVIEW_FEEDBACK: "反馈材料审核",
      MATERIAL_REVIEW_VOID: "作废材料审核",
      MATERIAL_GENERATED_ARCHIVE: "归档系统报表",
      MATERIAL_ARCHIVE_EXPORT: "导出材料包",
      DEPARTMENT_CREATE: "新建部门",
      DEPARTMENT_UPDATE: "调整部门",
      EMPLOYEE_CREATE: "创建员工",
      EMPLOYEE_UPDATE: "调整员工",
      ROLE_CREATE: "创建角色",
      ROLE_UPDATE: "调整角色",
      PASSWORD_RESET: "重置密码",
      PASSWORD_CHANGE: "修改密码",
      SESSIONS_REVOKE: "撤销会话",
      MFA_RESET: "重置验证器",
      MFA_RECOVERY_USED: "使用恢复码登录",
      MFA_ENROLL: "绑定验证器",
      MFA_RECOVERY_REGENERATE: "更新恢复码",
    }[t] || t
  );
}

export { shared_P, shared_n };
export { shared_n as u };
export { shared_P as w };
