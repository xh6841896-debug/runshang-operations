<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { useFormFeedback } from "../../composables/useFormFeedback";
import { computed, ref } from "vue";
import { identityApi, type IdentityOverview } from "../../api/identity";
import { passwordStrength } from "../../utils/passwordStrength";

// 表单字段错误在控件旁显示；权限、连接等系统错误仍保留页面提示。
const formFeedback = useFormFeedback();

/** 批量创建只接受当前表单内的内部员工数据，全部成功或全部回滚，不在浏览器持久化密码。 */
defineProps<{ data: IdentityOverview }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const rows = ref(""), departmentId = ref(""), roleId = ref(""), reason = ref(""), error = ref("");
const busy = ref(false), confirmed = ref(false);
// 只忽略空行，不裁剪密码列两端的空格，避免导入时无声改变员工凭据。
// 批量表单只汇总强度数量，不在提示中再次回显密码。
const strengthCounts = computed(() => {
  const counts = { weak: 0, medium: 0, strong: 0 };
  for (const row of parsed.value) if (row[2]) counts[passwordStrength(row[2])]++;
  return counts;
});
const parsed = computed(() => rows.value.split(/\r?\n/).filter(line => line.trim().length > 0).map(line => line.split("\t")));
async function submit() {
  error.value = "";
  // 粘贴区域承载整批数据，格式和密码错误显示在该区域下，不回显任何临时密码。
  if (!parsed.value.length || parsed.value.length > 100 || parsed.value.some(row => row.length !== 3)) { formFeedback.focus = true; formFeedback.errors.value = { rows: "每行需包含账号、姓名、临时密码三列，以制表符分隔；每批 1–100 人。" }; return; }
  const invalidPassword = parsed.value.findIndex(row => !row[2] || row[2].length < 8);
  if (invalidPassword >= 0) { formFeedback.focus = true; formFeedback.errors.value = { rows: `第 ${invalidPassword + 1} 行的临时密码至少需要 8 个字符。` }; return; }
  busy.value = true;
  try {
    await identityApi.batch(parsed.value.map(([username, displayName, initialPassword]) => ({ username: username?.trim(), displayName: displayName?.trim(), initialPassword,
      departmentId: departmentId.value, roleIds: [roleId.value], status: "ACTIVE", revision: 0, reason: reason.value })));
    rows.value = ""; emit("saved");
  } catch (cause) { error.value = formFeedback.message(cause, "创建未完成，请检查连接后重试。"); }
  finally { busy.value = false; }
}
</script>

<template>
  <el-dialog :model-value="true" :title="$t('批量创建内部员工')" width="min(640px, calc(100vw - 32px))" :close-on-click-modal="false" :show-close="!busy" :close-on-press-escape="!busy" @close="emit('close')">
    <ArtForm v-field-errors="formFeedback" class="identity-form" :aria-busy="busy" @submit.prevent="submit">
      <p>{{ $t("从表格粘贴三列：内部账号、姓名、临时密码。不含表头，每批最多 100 人；每人使用不同的临时密码，首次登录须修改。") }}</p>
      <p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p>
      <div class="identity-fields"><label>{{ $t("统一所属部门") }}<ArtSelect name="departmentId" v-model="departmentId" required><option value="" disabled>{{ $t("请选择部门") }}</option><option v-for="department in data.departments.filter(row => row.status === 'ACTIVE')" :key="department.id" :value="department.id">{{ department.name }}</option></ArtSelect></label><label>{{ $t("初始角色") }}<ArtSelect name="roleIds" v-model="roleId" required><option value="" disabled>{{ $t("请选择角色") }}</option><option v-for="role in data.roles.filter(row => row.status === 'ACTIVE')" :key="role.id" :value="role.id">{{ role.name }}</option></ArtSelect></label></div>
      <label>{{ $t("员工数据") }}<textarea name="rows" v-model="rows" required rows="6" autocomplete="off" spellcheck="false" aria-describedby="batchPrivacy"></textarea></label>
      <small id="batchPrivacy">{{ $t("此处临时密码明文可见，请在可信环境操作；关闭弹窗后清除。当前 ") }}{{ parsed.length }}{{ $t(" 行。") }}</small>
      <p v-if="parsed.length" class="batch-strength" role="status"><span class="weak">{{ $t("弱 ") }}{{ strengthCounts.weak }}</span><span class="medium">{{ $t("中 ") }}{{ strengthCounts.medium }}</span><span class="strong">{{ $t("强 ") }}{{ strengthCounts.strong }}</span></p>
      <label class="identity-inline"><input name="confirmed" v-model="confirmed" type="checkbox" required />{{ $t("已核对名单均为内部员工、部门及初始角色正确") }}</label>
      <div class="identity-form-actions"><button class="secondary-action" type="button" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? $t("创建中…") : $t("确认批量创建") }}</button></div>
    </ArtForm>
  </el-dialog>
</template>

<style scoped>
/* 批量输入仅以颜色和数量显示强度，避免公开重复员工凭据。 */
.batch-strength{display:flex;gap:16px;font-size:var(--rs-font-size-body)}.weak{color:#b42318}.medium{color:#b54708}.strong{color:#067647}
</style>
