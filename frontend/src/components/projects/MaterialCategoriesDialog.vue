<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import { onMounted, ref } from "vue";
import { materialApi, type MaterialCategory } from "../../api/materials";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 类别停用只阻止新的关联，历史材料继续显示原类别。 */
const props = defineProps<{ creating?: boolean }>();
const emit = defineEmits<{ close: []; saved: [category: MaterialCategory] }>();
const rows = ref<MaterialCategory[]>([]), busy = ref(false), error = ref(""), id = ref<string>();
const form = ref({ name: "", description: "", status: "ACTIVE" as "ACTIVE" | "DISABLED", revision: 0, reason: "" });
async function load() { busy.value = true; try { rows.value = await materialApi.categories(); } catch (cause) { error.value = formFeedback.message(cause, "类别读取失败。"); } finally { busy.value = false; } }
function edit(item?: MaterialCategory) { id.value = item?.id; form.value = { name: item?.name || "", description: item?.description || "", status: item?.status || "ACTIVE", revision: item?.revision || 0, reason: "" }; }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { const categoryId = await materialApi.category(id.value, form.value); notice.value = "材料类别已保存。";
  // 从材料编辑进入时直接回传新增分类，避免刷新或丢失未保存的清单表单。
  if (props.creating) emit("saved", { id: categoryId, ...form.value, name: form.value.name.trim() });
  else { edit(); await load(); } } catch (cause) { error.value = formFeedback.message(cause, "类别保存失败。"); } finally { busy.value = false; } }
onMounted(() => { if (!props.creating) void load(); });
</script>
<template>
  <el-dialog :model-value="true" :title="$t(creating ? '新增材料类别' : '材料类别管理')" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><p v-if="busy" role="status">{{ $t("正在处理材料类别…") }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><div v-if="!creating" class="identity-actions"><button class="secondary-action" :disabled="busy" @click="edit()">{{ $t("新增类别") }}</button><button v-for="item in rows" :key="item.id" class="secondary-action" :disabled="busy" @click="edit(item)">{{ item.name }}{{ item.status === 'DISABLED' ? $t("（停用）") : '' }}</button></div><ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><label>{{ $t("类别名称") }}<input name="name" v-model="form.name" required maxlength="100" /></label><label>{{ $t("说明") }}<textarea name="description" v-model="form.description" maxlength="1000" /></label><label v-if="!creating">{{ $t("状态") }}<ArtSelect name="status" v-model="form.status"><option value="ACTIVE">{{ $t("启用") }}</option><option value="DISABLED">{{ $t("停用") }}</option></ArtSelect></label><button class="primary-action" :disabled="busy">{{ $t("保存类别") }}</button></ArtForm></el-dialog>
</template>
