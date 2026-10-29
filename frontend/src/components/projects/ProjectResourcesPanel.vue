<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
// 列表新打开时采用当前员工默认条数，分页查询仍由原接口校验权限。
import { useDefaultPageSize } from "../../composables/useUserPreferences";
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import PaginationControl from "../PaginationControl.vue";
import { readArrayPage } from "../../api/pagination";
import AppIcon from "../AppIcon.vue";
import { useAppearancePreferences } from "../../composables/useAppearancePreferences";
import "../../styles/project-module.css";
import PageState from "../PageState.vue";
// 日常保存不再要求填写操作原因，操作者、时间和前后值仍由服务端审计。
import { computed, onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";
import type { ProjectDetail } from "../../api/projects";
import type { Resource } from "../../api/resources";
import ResourceFilesDialog from "./ResourceFilesDialog.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 此页只读项目使用时快照，资源主档更新或企业合并不会改变历史展示。 */
const props = defineProps<{ project: ProjectDetail }>();
interface Usage { id: string; subject_kind: string; subject_id: string; snapshot: Resource; internal_review: string; created_at: string }
const rows = ref<Usage[]>([]), busy = ref(false), error = ref(""), page = ref(0), pageSize = useDefaultPageSize(), hasNext = ref(false), files = ref<Usage>(), editing = ref<Usage>(), review = ref(""), reason = ref("");
// 快照按当时资料与使用评价分组，不能用最新主档替换历史内容。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const canEdit = computed(() => props.project.canManage && props.project.status === "ACTIVE");
const labels: Record<string, string> = { ACTIVITY_VENUE: "场地使用", AGENDA_LECTURER: "讲师授课", ACTIVITY_PARTNER: "组织单位", ROSTER_ENTERPRISE: "参训企业", SERVICE_ENTERPRISE: "服务企业", SERVICE_EXPERT: "参与专家" };
async function load() { busy.value = true; error.value = ""; try { const result = await readArrayPage(index => apiRequest<typeof rows.value>(`/projects/${props.project.id}/resource-usages?page=${index}`), page.value, pageSize.value); rows.value = result.items; hasNext.value = result.hasNext; } catch (cause) { error.value = formFeedback.message(cause, "资源快照读取失败。"); } finally { busy.value = false; } }
async function save() { if (!editing.value || busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/resource-usages/${editing.value.id}/review`, { method: "POST", body: JSON.stringify({ review: review.value, reason: reason.value }) }); editing.value = undefined; notice.value = "资源评价已保存。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "评价保存失败。"); } finally { busy.value = false; } }
// 无总数明细按固定服务端页读取，仅预读判断下一页。
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
onMounted(load);
</script>
<template><section class="project-module" :aria-busy="busy"><header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="layers" :size="20" />{{ $t("项目资源快照") }}</h2></header><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><PageState v-if="busy" kind="loading" :title="$t('正在读取资源使用历史')" /><PageState v-else-if="!rows.length && !error" kind="empty" :title="$t('暂无资源关联记录')" /><ul v-if="linear" class="resource-usage-records"><li v-for="item in rows" :key="item.id"><header><h3>{{ item.snapshot.name }}</h3><span>{{ $t($t(labels[item.subject_kind]) || item.subject_kind) }}</span><time :datetime="item.created_at">{{ new Date(item.created_at).toLocaleDateString(dateLocale()) }}</time></header><p>{{ item.snapshot.region }} · {{ item.snapshot.profile.contact }} {{ item.snapshot.profile.phone }}</p><details><summary>{{ $t("查看使用时资料") }}</summary><p>{{ item.snapshot.profile.address || $t("未登记地址") }}</p><p>{{ item.snapshot.profile.expertise || item.snapshot.profile.facilities || $t("未登记详细介绍") }}</p></details><p class="usage-review">{{ item.internal_review || $t("尚未填写内部评价") }}</p><div class="identity-actions"><button class="identity-link" @click="files = item">{{ $t("使用时的资质 / 照片") }}</button><button v-if="canEdit" class="identity-link" @click="editing = item; review = item.internal_review; reason = ''">{{ $t("维护内部评价") }}</button></div></li></ul><template v-else><article v-for="item in rows" :key="item.id" class="project-preset-row"><h3>{{ item.snapshot.name }} · {{ $t($t(labels[item.subject_kind]) || item.subject_kind) }}</h3><p>{{ item.snapshot.region }} · {{ item.snapshot.profile.contact }} {{ item.snapshot.profile.phone }}</p><p>{{ item.snapshot.profile.address }}</p><p>{{ item.snapshot.profile.expertise || item.snapshot.profile.facilities }}</p><p>{{ $t("使用时间：") }}{{ new Date(item.created_at).toLocaleString(dateLocale()) }}</p><p>{{ $t("内部评价：") }}{{ item.internal_review || $t("尚未评价") }}</p><div class="identity-actions"><button class="identity-link" @click="files = item">{{ $t("使用时的资质 / 照片") }}</button><button v-if="canEdit" class="identity-link" @click="editing = item; review = item.internal_review; reason = ''">{{ $t("维护内部评价") }}</button></div></article></template><PaginationControl :page="page" :page-size="pageSize" :has-next="hasNext" :busy="busy" @change="paginate" /><ResourceFilesDialog v-if="files" :project-id="project.id" :usage-id="files.id" :can-edit="false" @close="files = undefined" /><el-dialog v-if="editing" :model-value="true" :title="$t('资源使用评价')" width="min(550px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = undefined"><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ $t(error) }}</p><label>{{ $t("内部评价") }}<textarea name="review" v-model="review" required maxlength="1000" /></label><button class="primary-action" :disabled="busy">{{ $t("保存评价") }}</button></ArtForm></el-dialog></section></template>
