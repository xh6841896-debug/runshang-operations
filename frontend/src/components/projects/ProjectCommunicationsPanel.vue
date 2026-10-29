<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { dateLocale } from "../../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { defineAsyncComponent } from "vue";
import ArtRichTextContent from "../art/ArtRichTextContent.vue";
const ArtRichTextEditor=defineAsyncComponent(()=>import("../art/ArtRichTextEditor.vue"));
// 表单容器直接换为 ArtForm，原字段校验、提交事件和服务端权限保持在本业务组件。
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

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 线下沟通仅登记已发生的人工通知，不自动发送任何邮件、短信或外部消息。 */
const props = defineProps<{ project: ProjectDetail }>();
const rows = ref<{ id: string; recipient: string; channel: string; occurred_at: string; result: string; notes: string; actor_name: string }[]>([]), busy = ref(false), error = ref(""), page = ref(0), pageSize = useDefaultPageSize(), hasNext = ref(false), editing = ref(false);
const form = ref({ recipient: "", channel: "", occurredAt: "", result: "", notes: "", reason: "" });
// 时间、接收对象和结果分列，记录仍只代表线下已发生的沟通，不触发消息发送。
const appearance=useAppearancePreferences(), linear=computed(()=>appearance.value==='linear');
const canEdit = computed(() => props.project.canManage && props.project.status === "ACTIVE");
async function load() { busy.value = true; error.value = ""; try { const result = await readArrayPage(index => apiRequest<typeof rows.value>(`/projects/${props.project.id}/communications?page=${index}`), page.value, pageSize.value); rows.value = result.items; hasNext.value = result.hasNext; } catch (cause) { error.value = formFeedback.message(cause, "沟通记录读取失败。"); } finally { busy.value = false; } }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await apiRequest(`/projects/${props.project.id}/communications`, { method: "POST", body: JSON.stringify({ ...form.value, occurredAt: new Date(form.value.occurredAt).toISOString() }) }); editing.value = false; notice.value = "沟通记录已保存。"; await load(); } catch (cause) { error.value = formFeedback.message(cause, "沟通记录保存失败。"); } finally { busy.value = false; } }
// 无总数明细按固定服务端页读取，仅预读判断下一页。
function paginate(next: number, size: number) { page.value = next; pageSize.value = size; void load(); }
onMounted(load);
</script>
<template><section class="project-module" :aria-busy="busy"><header class="project-module-heading"><h2 class="project-module-title"><AppIcon name="message" :size="20" />{{ $t("线下沟通记录") }}</h2><div class="identity-actions"><button v-if="canEdit" class="primary-action" @click="editing = true; form = { recipient: '', channel: '', occurredAt: '', result: '', notes: '', reason: '' }">{{ $t("登记沟通") }}</button></div></header><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><PageState v-if="busy" kind="loading" :title="$t('正在读取沟通记录')" /><PageState v-else-if="!rows.length && !error" kind="empty" :title="$t('暂无沟通记录')" /><ol v-if="linear" class="communication-history"><li v-for="item in rows" :key="item.id"><time :datetime="item.occurred_at">{{ new Date(item.occurred_at).toLocaleString(dateLocale()) }}<small>{{ item.actor_name }}</small></time><div><h3>{{ item.recipient }}<span>{{ item.channel }}</span></h3><p>{{ item.result }}</p><ArtRichTextContent v-if="item.notes" class="communication-note" :value="item.notes" /></div></li></ol><template v-else><article v-for="item in rows" :key="item.id" class="project-preset-row"><h3>{{ item.recipient }} · {{ item.channel }}</h3><p>{{ new Date(item.occurred_at).toLocaleString(dateLocale()) }} · {{ item.actor_name }}</p><p>{{ item.result }}</p><ArtRichTextContent v-if="item.notes" :value="item.notes" /></article></template><PaginationControl :page="page" :page-size="pageSize" :has-next="hasNext" :busy="busy" @change="paginate" /><el-dialog v-if="editing" :model-value="true" :title="$t('登记线下沟通')" width="min(600px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false"><ArtForm :model="form" v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="error" role="alert">{{ $t(error) }}</p><label>{{ $t("通知对象") }}<input name="recipient" v-model="form.recipient" required maxlength="200" /></label><label>{{ $t("渠道") }}<input name="channel" v-model="form.channel" required maxlength="100" /></label><label>{{ $t("发生时间") }}<ArtDatePicker name="occurredAt" v-model="form.occurredAt" type="datetime-local" required /></label><label>{{ $t("沟通结果") }}<textarea name="result" v-model="form.result" required maxlength="2000" /></label><ArtRichTextEditor v-model="form.notes" name="notes" :label="$t('备注')" :maxlength="2000" :disabled="busy" /><button class="primary-action" :disabled="busy">{{ $t("保存记录") }}</button></ArtForm></el-dialog></section></template>
