<script setup lang="ts">
import { useTransientMessage } from "../../composables/useTransientMessage";
// 保存结果使用统一浮层，刷新列表不挤动正文和弹窗布局。
const notice = useTransientMessage();
import { useFormFeedback } from "../../composables/useFormFeedback";
import { onMounted, ref } from "vue";
import { materialApi, type MaterialCategory } from "../../api/materials";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();
/** 类别停用只阻止新的关联，历史材料继续显示原类别。 */
const emit = defineEmits<{ close: [] }>();
const rows = ref<MaterialCategory[]>([]), busy = ref(false), error = ref(""), id = ref<string>();
const form = ref({ name: "", description: "", status: "ACTIVE" as "ACTIVE" | "DISABLED", revision: 0, reason: "" });
async function load() { busy.value = true; try { rows.value = await materialApi.categories(); } catch (cause) { error.value = formFeedback.message(cause, "类别读取失败。"); } finally { busy.value = false; } }
function edit(item?: MaterialCategory) { id.value = item?.id; form.value = { name: item?.name || "", description: item?.description || "", status: item?.status || "ACTIVE", revision: item?.revision || 0, reason: "" }; }
async function save() { if (busy.value) return; busy.value = true; error.value = ""; try { await materialApi.category(id.value, form.value); notice.value = "材料类别已保存。"; edit(); await load(); } catch (cause) { error.value = formFeedback.message(cause, "类别保存失败。"); } finally { busy.value = false; } }
onMounted(load);
</script>
<template>
  <el-dialog :model-value="true" title="材料类别管理" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')"><p v-if="busy" role="status">正在处理材料类别…</p><p v-if="error" role="alert" class="identity-error">{{ error }}</p><div class="identity-actions"><button class="secondary-action" :disabled="busy" @click="edit()">新增类别</button><button v-for="item in rows" :key="item.id" class="secondary-action" :disabled="busy" @click="edit(item)">{{ item.name }}{{ item.status === 'DISABLED' ? '（停用）' : '' }}</button></div><form v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><label>类别名称<input name="name" v-model="form.name" required maxlength="100" /></label><label>说明<textarea name="description" v-model="form.description" maxlength="1000" /></label><label>状态<select name="status" v-model="form.status"><option value="ACTIVE">启用</option><option value="DISABLED">停用</option></select></label><button class="primary-action" :disabled="busy">保存类别</button></form></el-dialog>
</template>
