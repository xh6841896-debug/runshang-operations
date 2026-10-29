<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { translateUi, dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import PaginationControl from "../PaginationControl.vue";
import AppIcon from "../AppIcon.vue";
import "../../styles/project-module.css";
import { onMounted, ref } from "vue";
import { ApiError } from "../../api/http";
import { projectApi, type PageResult, type ProjectLog } from "../../api/projects";
import { projectStates, stateLabels, kindLabels, priorityLabels } from "../../api/execution";
import PageState from "../PageState.vue";
import { rosterStates, attendanceStates } from "../../api/activities";

/** 日志接口独立核验项目范围；变更详情以业务名称展示，不暴露数据库字段或凭据。 */
const props = defineProps<{ projectId: string }>();
const pageSize = useDefaultPageSize(), page = ref(0), busy = ref(true), error = ref("");
const result = ref<PageResult<ProjectLog>>({ items: [], total: 0, page: 0 }), selected = ref<ProjectLog>();
const labels: Record<string,string> = { PUBLIC_REGISTRATION: "企业扫码报名", WECHAT_BIND: "本人绑定微信", WECHAT_CHECKIN: "本人扫码签到", WECHAT_LINK_ENABLE: "生成个人确认链接", WECHAT_LINK_ROTATE: "重置微信绑定", CHECKIN_ENABLE: "开启扫码签到", CHECKIN_DISABLE: "停止扫码签到", CHECKIN_ROTATE: "重生成签到码", REGISTRATION_ENABLE: "开启报名", REGISTRATION_DISABLE: "停止报名", REGISTRATION_ROTATE: "重生成报名码", PROJECT_TRASH:"项目移入回收站", PROJECT_RESTORE:"项目恢复", PROJECT_CONFIRMER_ADD: "添加项目确认人", PROJECT_CREATE: "创建项目", PROJECT_UPDATE: "修改项目", PROJECT_MEMBER_SAVE: "调整项目成员", PROJECT_MEMBER_REMOVE: "移出项目成员", PROJECT_SUBMIT: "提交立项", PROJECT_CONFIRM: "确认立项", PROJECT_RETURN: "退回立项", PROJECT_WITHDRAW: "撤回立项", PROJECT_CANCEL: "取消项目", PROJECT_REOPEN: "重新开启项目", WORK_CREATE: "新增执行计划", WORK_UPDATE: "修改执行计划", WORK_PROGRESS: "更新执行进度", WORK_LOG_APPEND: "追加过程日志", INDICATOR_SAVE: "维护项目指标" };
async function load() { busy.value = true; error.value = ""; try { result.value = await projectApi.logs(props.projectId, page.value, pageSize.value); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "项目日志加载失败。"; } finally { busy.value = false; } }
function turn(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
function summary(value: unknown): Array<{ name: string; detail: string }> {
  if (!value || typeof value !== "object") return [{ name: translateUi("记录"), detail: translateUi("无") }];
  if (Array.isArray(value)) return value.map((item: { displayName: string; responsibility: string; duties: string; leftAt: string | null }) => ({ name: item.displayName, detail: `${translateUi(item.responsibility === 'MANAGER' ? '管理职责' : '普通成员')} · ${translateUi(item.leftAt ? '已退出' : '有效')} · ${item.duties}` }));
  const record = value as Record<string,unknown>;
  const fields: Record<string,string> = { source: "来源", bound: "微信绑定", bindingReset: "重置绑定", participantCount: "参会人数", enabled: "入口状态", name: "名称", departmentName: "所属部门", managerName: "项目负责人", serviceUnit: "委托或服务单位", region: "地区", targetAudience: "服务对象", objective: "目标", startDate: "开始日期", endDate: "结束时间", status: "状态", confirmerName: "立项确认人", confirmedAt: "立项确认时间", kind: "记录类别", description: "内容说明", ownerName: "执行负责人", collaboratorNames: "协作人", stageName: "关联阶段", executionName: "来源事项", executionType: "事项类型", dueDate: "截止日期", priority: "优先级", progress: "进度百分比", location: "地点", participants: "参与情况", result: "执行结果", content: "过程记录", unit: "单位", target: "指标目标", actual: "指标完成值", calculation: "统计口径", explanation: "填报依据", revision: "修订号" };
  const states: Record<string,string> = { ...projectStates, ...stateLabels, ...kindLabels, ...priorityLabels, ...rosterStates, ...attendanceStates };
  return Object.entries(fields).filter(([key]) => key in record).map(([key,name]) => ({ name:translateUi(name), detail: record[key] == null ? translateUi("未填写") : ["enabled", "bound", "bindingReset"].includes(key) ? translateUi(record[key] ? "是" : "否") : ["status","kind","priority"].includes(key) ? translateUi(states[String(record[key])] || String(record[key])) : key === "source" && record[key] === "WECHAT" ? translateUi("微信") : String(record[key]) }));
}
onMounted(load);
</script>

<template>
  <section class="project-module" :aria-busy="busy"><header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="clock" :size="20" />{{ $t("项目操作日志") }}</h2><div class="identity-actions"><button class="secondary-action" :disabled="busy" @click="load">{{ $t("刷新日志") }}</button></div></header>
    <PageState v-if="busy" kind="loading" :title="$t('正在读取日志')" />
    <PageState v-else-if="error" kind="error" :title="$t('日志加载失败')" :description="$t(error)"><button class="secondary-action" @click="load">{{ $t("重试") }}</button></PageState>
    <PageState v-else-if="!result.items.length" kind="empty" :title="$t('暂无项目操作记录')" />
    <template v-else><div class="identity-table-scroll"><ArtNativeTable scope="components/projects/ProjectAuditPanel.vue:740" class="identity-table"><thead><tr><th>{{ $t("时间") }}</th><th>{{ $t("操作") }}</th><th>{{ $t("操作人") }}</th><th>{{ $t("原因") }}</th><th>{{ $t("详情") }}</th></tr></thead><tbody><tr v-for="log in result.items" :key="log.id"><td>{{ new Date(log.occurredAt).toLocaleString(dateLocale()) }}</td><td>{{ $t($t(labels[log.action]) || log.action) }}</td><td>{{ log.actorName }}</td><td>{{ log.reason }}</td><td><button class="identity-link" @click="selected = log">{{ $t("查看变更") }}</button></td></tr></tbody></ArtNativeTable></div><PaginationControl :aria-label="$t('日志分页')" :page="page" :page-size="pageSize" :total="result.total" :busy="busy" @change="turn" /></template>
    <el-dialog :model-value="!!selected" :title="$t('项目变更详情')" width="min(800px, calc(100vw - 32px))" @close="selected = undefined"><template v-if="selected"><p class="identity-muted">{{ selected.reason }}</p><div class="project-change-grid"><section v-for="side in (['beforeData', 'afterData'] as const)" :key="side"><h3>{{ side === 'beforeData' ? $t("变更前") : $t("变更后") }}</h3><dl class="project-summary-fields"><div v-for="(row, index) in summary(selected[side])" :key="index"><dt>{{ row.name }}</dt><dd>{{ row.detail }}</dd></div></dl></section></div></template></el-dialog>
  </section>
</template>
