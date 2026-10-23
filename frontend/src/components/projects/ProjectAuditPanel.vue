<script>
/** ProjectAuditPanel 的界面与交互。渲染作用域与线上样式保持一致，业务权限由服务端复核。 */
import "../../styles/online/ProjectDetailView.css";
import {
  ref,
  defineComponent,
  openBlock,
  createElementBlock,
  Fragment,
  renderList,
  createElementVNode,
  toDisplayString,
  createCommentVNode,
  onMounted,
  createBlock,
  withCtx,
  unref,
  createTextVNode,
  resolveComponent,
  createVNode,
  usePreferredPageSize,
  ApiError,
} from "../../modules/runtime.js";
import { p as Ue } from "../../modules/project-api.js";
import { _ as ce } from "../../modules/page-state.js";
import { _ as be } from "../../modules/app-icon.js";
import { P as Ve } from "../../modules/pagination-control.js";
import { p as xt, k as Ke, s as it, a as el } from "../../modules/execution-api.js";
import { a as pt, r as st } from "../../modules/activity-api.js";
import {
  shared_ia,
  shared_ua,
  shared_ra,
  shared_da,
  shared_va,
  shared_ca,
  shared_pa,
  shared_ma,
  shared_ya,
  shared_fa,
  shared_ka,
} from "../../modules/project-detail-view.js";
const ProjectAuditPanel = defineComponent({
  __name: "ProjectAuditPanel",
  props: { projectId: {} },
  setup(i) {
    const h = i,
      g = usePreferredPageSize(),
      f = ref(0),
      p = ref(!0),
      a = ref(""),
      n = ref({ items: [], total: 0, page: 0 }),
      v = ref(),
      y = {
        PUBLIC_REGISTRATION: "企业扫码报名",
        WECHAT_BIND: "本人绑定微信",
        WECHAT_CHECKIN: "本人扫码签到",
        WECHAT_LINK_ENABLE: "生成个人确认链接",
        WECHAT_LINK_ROTATE: "重置微信绑定",
        CHECKIN_ENABLE: "开启扫码签到",
        CHECKIN_DISABLE: "停止扫码签到",
        CHECKIN_ROTATE: "重生成签到码",
        REGISTRATION_ENABLE: "开启报名",
        REGISTRATION_DISABLE: "停止报名",
        REGISTRATION_ROTATE: "重生成报名码",
        PROJECT_TRASH: "项目移入回收站",
        PROJECT_RESTORE: "项目恢复",
        PROJECT_CONFIRMER_ADD: "添加项目确认人",
        PROJECT_CREATE: "创建项目",
        PROJECT_UPDATE: "修改项目",
        PROJECT_MEMBER_SAVE: "调整项目成员",
        PROJECT_MEMBER_REMOVE: "移出项目成员",
        PROJECT_SUBMIT: "提交立项",
        PROJECT_CONFIRM: "确认立项",
        PROJECT_RETURN: "退回立项",
        PROJECT_WITHDRAW: "撤回立项",
        PROJECT_CANCEL: "取消项目",
        PROJECT_REOPEN: "重新开启项目",
        WORK_CREATE: "新增执行计划",
        WORK_UPDATE: "修改执行计划",
        WORK_PROGRESS: "更新执行进度",
        WORK_LOG_APPEND: "追加过程日志",
        INDICATOR_SAVE: "维护项目指标",
      };
    async function I() {
      ((p.value = !0), (a.value = ""));
      try {
        n.value = await Ue.logs(h.projectId, f.value, g.value);
      } catch (d) {
        a.value = d instanceof ApiError ? d.message : "项目日志加载失败。";
      } finally {
        p.value = !1;
      }
    }
    function E(d, $) {
      ((f.value = d), (g.value = $), I());
    }
    function j(d) {
      if (!d || typeof d != "object") return [{ name: "记录", detail: "无" }];
      if (Array.isArray(d))
        return d.map((k) => ({
          name: k.displayName,
          detail: `${k.responsibility === "MANAGER" ? "管理职责" : "普通成员"} · ${k.leftAt ? "已退出" : "有效"} · ${k.duties}`,
        }));
      const $ = d,
        x = {
          source: "来源",
          bound: "微信绑定",
          bindingReset: "重置绑定",
          participantCount: "参会人数",
          enabled: "入口状态",
          name: "名称",
          departmentName: "所属部门",
          managerName: "项目负责人",
          serviceUnit: "委托或服务单位",
          region: "地区",
          targetAudience: "服务对象",
          objective: "目标",
          startDate: "开始日期",
          endDate: "结束时间",
          status: "状态",
          confirmerName: "立项确认人",
          confirmedAt: "立项确认时间",
          kind: "记录类别",
          description: "内容说明",
          ownerName: "执行负责人",
          collaboratorNames: "协作人",
          stageName: "关联阶段",
          executionName: "来源事项",
          executionType: "事项类型",
          dueDate: "截止日期",
          priority: "优先级",
          progress: "进度百分比",
          location: "地点",
          participants: "参与情况",
          result: "执行结果",
          content: "过程记录",
          unit: "单位",
          target: "指标目标",
          actual: "指标完成值",
          calculation: "统计口径",
          explanation: "填报依据",
          revision: "修订号",
        },
        m = { ...el, ...it, ...Ke, ...xt, ...st, ...pt };
      return Object.entries(x)
        .filter(([k]) => k in $)
        .map(([k, c]) => ({
          name: c,
          detail:
            $[k] == null
              ? "未填写"
              : ["enabled", "bound", "bindingReset"].includes(k)
                ? $[k]
                  ? "是"
                  : "否"
                : ["status", "kind", "priority"].includes(k)
                  ? m[String($[k])] || String($[k])
                  : k === "source" && $[k] === "WECHAT"
                    ? "微信"
                    : String($[k]),
        }));
    }
    return (
      onMounted(I),
      (d, $) => {
        const x = resolveComponent("el-dialog");
        return (
          openBlock(),
          createElementBlock(
            "section",
            { class: "project-module", "aria-busy": p.value },
            [
              createElementVNode("header", shared_ua, [
                createElementVNode("h2", shared_ra, [
                  createVNode(be, { name: "clock", size: 20 }),
                  $[1] || ($[1] = createTextVNode("项目操作日志", -1)),
                ]),
                createElementVNode("div", shared_da, [
                  createElementVNode(
                    "button",
                    { class: "secondary-action", disabled: p.value, onClick: I },
                    "刷新日志",
                    8,
                    shared_va,
                  ),
                ]),
              ]),
              p.value
                ? (openBlock(), createBlock(ce, { key: 0, kind: "loading", title: "正在读取日志" }))
                : a.value
                  ? (openBlock(),
                    createBlock(
                      ce,
                      { key: 1, kind: "error", title: "日志加载失败", description: a.value },
                      {
                        default: withCtx(() => [
                          createElementVNode("button", { class: "secondary-action", onClick: I }, "重试"),
                        ]),
                        _: 1,
                      },
                      8,
                      ["description"],
                    ))
                  : n.value.items.length
                    ? (openBlock(),
                      createElementBlock(
                        Fragment,
                        { key: 3 },
                        [
                          createElementVNode("div", shared_ca, [
                            createElementVNode("table", shared_pa, [
                              $[2] ||
                                ($[2] = createElementVNode(
                                  "thead",
                                  null,
                                  [
                                    createElementVNode("tr", null, [
                                      createElementVNode("th", null, "时间"),
                                      createElementVNode("th", null, "操作"),
                                      createElementVNode("th", null, "操作人"),
                                      createElementVNode("th", null, "原因"),
                                      createElementVNode("th", null, "详情"),
                                    ]),
                                  ],
                                  -1,
                                )),
                              createElementVNode("tbody", null, [
                                (openBlock(!0),
                                createElementBlock(
                                  Fragment,
                                  null,
                                  renderList(
                                    n.value.items,
                                    (m) => (
                                      openBlock(),
                                      createElementBlock("tr", { key: m.id }, [
                                        createElementVNode(
                                          "td",
                                          null,
                                          toDisplayString(new Date(m.occurredAt).toLocaleString("zh-CN")),
                                          1,
                                        ),
                                        createElementVNode("td", null, toDisplayString(y[m.action] || m.action), 1),
                                        createElementVNode("td", null, toDisplayString(m.actorName), 1),
                                        createElementVNode("td", null, toDisplayString(m.reason), 1),
                                        createElementVNode("td", null, [
                                          createElementVNode(
                                            "button",
                                            { class: "identity-link", onClick: (k) => (v.value = m) },
                                            "查看变更",
                                            8,
                                            shared_ma,
                                          ),
                                        ]),
                                      ])
                                    ),
                                  ),
                                  128,
                                )),
                              ]),
                            ]),
                          ]),
                          createVNode(
                            Ve,
                            {
                              "aria-label": "日志分页",
                              page: f.value,
                              "page-size": unref(g),
                              total: n.value.total,
                              busy: p.value,
                              onChange: E,
                            },
                            null,
                            8,
                            ["page", "page-size", "total", "busy"],
                          ),
                        ],
                        64,
                      ))
                    : (openBlock(), createBlock(ce, { key: 2, kind: "empty", title: "暂无项目操作记录" })),
              createVNode(
                x,
                {
                  "model-value": !!v.value,
                  title: "项目变更详情",
                  width: "min(800px, calc(100vw - 32px))",
                  onClose: $[0] || ($[0] = (m) => (v.value = void 0)),
                },
                {
                  default: withCtx(() => [
                    v.value
                      ? (openBlock(),
                        createElementBlock(
                          Fragment,
                          { key: 0 },
                          [
                            createElementVNode("p", shared_ya, toDisplayString(v.value.reason), 1),
                            createElementVNode("div", shared_fa, [
                              (openBlock(),
                              createElementBlock(
                                Fragment,
                                null,
                                renderList(["beforeData", "afterData"], (m) =>
                                  createElementVNode("section", { key: m }, [
                                    createElementVNode(
                                      "h3",
                                      null,
                                      toDisplayString(m === "beforeData" ? "变更前" : "变更后"),
                                      1,
                                    ),
                                    createElementVNode("dl", shared_ka, [
                                      (openBlock(!0),
                                      createElementBlock(
                                        Fragment,
                                        null,
                                        renderList(
                                          j(v.value[m]),
                                          (k, c) => (
                                            openBlock(),
                                            createElementBlock("div", { key: c }, [
                                              createElementVNode("dt", null, toDisplayString(k.name), 1),
                                              createElementVNode("dd", null, toDisplayString(k.detail), 1),
                                            ])
                                          ),
                                        ),
                                        128,
                                      )),
                                    ]),
                                  ]),
                                ),
                                64,
                              )),
                            ]),
                          ],
                          64,
                        ))
                      : createCommentVNode("", !0),
                  ]),
                  _: 1,
                },
                8,
                ["model-value"],
              ),
            ],
            8,
            shared_ia,
          )
        );
      }
    );
  },
});

export default ProjectAuditPanel;
</script>
