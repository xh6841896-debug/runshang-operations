<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import AppIcon from "../AppIcon.vue";
import PageState from "../PageState.vue";
import "../../styles/project-module.css";
// 日常保存不再要求填写操作原因，操作者、时间和前后值仍由服务端审计。
import { onMounted, ref } from "vue";
import { apiRequest } from "../../api/http";
import ResourcePicker from "./ResourcePicker.vue";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 主承协办单位以活动职责及资源快照展示，不修改共享主档。 */
const props = defineProps<{ projectId: string; activityId: string; canEdit: boolean }>();
interface Partner { id: string; resource_id: string; role: string; duties: string; source: string; revision: number; snapshot: string }
const rows = ref<Partner[]>([]), busy = ref(false), error = ref(""), editing = ref(false), id = ref<string>();
const form = ref({ resourceId: null as string | null, role: "HOST", duties: "", source: "", revision: 0, reason: "" });
const labels: Record<string, string> = { HOST: "主办", ORGANIZER: "承办", COORGANIZER: "协办", SUPPORT: "支持" };
const root = `/projects/${props.projectId}/activities/${props.activityId}/partners`;
async function load() { busy.value = true; error.value = ""; try { rows.value = await apiRequest(root); } catch (cause) { error.value = formFeedback.message(cause, "组织单位读取失败。"); } finally { busy.value = false; } }
function edit(item?: Partner) { id.value = item?.id; form.value = { resourceId: item?.resource_id || null, role: item?.role || "HOST", duties: item?.duties || "", source: item?.source || "", revision: item?.revision || 0, reason: "" }; editing.value = true; }
async function save() { if (busy.value || !form.value.resourceId) return; busy.value = true; error.value = ""; try { await apiRequest(root + (id.value ? `/${id.value}` : ""), { method: id.value ? "PUT" : "POST", body: JSON.stringify(form.value) }); editing.value = false; notice.value = "组织单位已保存。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "组织单位保存失败。"); } finally { busy.value = false; } }
function name(text: string) { const row = JSON.parse(text) as { name: string; profile: { contact: string; phone: string } }; return `${row.name} · ${row.profile.contact} ${row.profile.phone}`; }
onMounted(load);
</script>
<template><section class="project-module project-module-subsection" :aria-busy="busy"><header class="project-module-heading"><h3 class="project-module-title"><AppIcon name="building" :size="19" />组织单位</h3><div class="identity-actions"><button v-if="canEdit" class="secondary-action" @click="edit()">关联组织单位</button></div></header><p v-if="error" role="alert" class="identity-error">{{ error }}</p><PageState v-if="busy" compact kind="loading" title="正在读取组织单位" /><PageState v-else-if="!rows.length && !error" compact kind="empty" title="尚未关联组织单位" /><ul v-if="rows.length" class="module-record-list"><li v-for="item in rows" :key="item.id">{{ labels[item.role] }}：{{ name(item.snapshot) }}<p>职责：{{ item.duties || '未填写' }} · 名单来源：{{ item.source || '未填写' }}</p><button v-if="canEdit" class="identity-link" @click="edit(item)">维护职责</button></li></ul><el-dialog v-if="editing" :model-value="true" title="活动组织单位" width="min(600px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ error }}</p><ResourcePicker name="resourceId" :project-id="projectId" v-if="!id" v-model="form.resourceId" kind="PARTNER" label="合作单位" /><label>组织职责<select name="role" v-model="form.role"><option v-for="(label, key) in labels" :key="key" :value="key">{{ label }}</option></select></label><label>具体职责<textarea name="duties" v-model="form.duties" maxlength="1000" /></label><label>名单来源名称<input name="source" v-model="form.source" maxlength="100" /></label><button class="primary-action" :disabled="busy || !form.resourceId">保存关联</button></form></el-dialog></section></template>
