<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
import { computed, onMounted, ref } from "vue";
import { raceApi, type RaceSession, type RaceViewers } from "../../api/races";

/** 管理员点名授予跨部门查看权；名单与打开时的修订号一起保存，不随计分轮询覆盖。 */
const props=defineProps<{ session: RaceSession }>();
const emit=defineEmits<{ close: []; saved: [session: RaceSession] }>();
const options=ref<RaceViewers>(), selected=ref<string[]>([]), search=ref(""), busy=ref(false), error=ref("");
const employees=computed(()=>options.value?.employees.filter(e=>`${e.displayName} ${e.departmentName}`.toLowerCase().includes(search.value.trim().toLowerCase())) || []);
async function load() {
  busy.value=true; error.value="";
  try { options.value=await raceApi.viewers(props.session.id); selected.value=[...options.value.employeeIds]; }
  catch(cause) { error.value=cause instanceof Error ? cause.message : "查看员工名单读取失败。"; }
  finally { busy.value=false; }
}
async function save() {
  if(busy.value || !options.value) return; busy.value=true; error.value="";
  try { emit("saved",await raceApi.saveViewers(props.session.id,options.value.revision,selected.value)); }
  catch(cause) { error.value=cause instanceof Error ? cause.message : "查看权限保存失败，请核对后重试。"; }
  finally { busy.value=false; }
}
onMounted(()=>void load());
</script>
<template>
  <el-dialog :model-value="true" :title="$t('指定查看员工')" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <ArtForm class="identity-form" @submit.prevent="save">
      <p class="race-help">{{ $t("选中的员工可跨部门查看和播放本场比赛，不因此获得计分或设置权限。同部门、创建人及管理员的原有访问权限仍然有效。") }}</p>
      <p v-if="session.projectId" class="race-help">{{ $t("本场比赛已关联项目，仅列出同时具有该项目查看权限的员工；退出项目后自动停止访问。") }}</p>
      <p v-if="error" class="identity-error" role="alert">{{ $t(error) }} <button type="button" class="identity-link" :disabled="busy" @click="load">{{ $t("重新读取名单") }}</button></p>
      <p v-if="busy && !options" role="status">{{ $t("正在读取员工名单…") }}</p>
      <fieldset v-if="options" class="race-viewer-picker" :disabled="busy">
        <legend>{{ $t("可查看员工 · 已选 ") }}{{ selected.length }}{{ $t(" 人") }}</legend>
        <label>{{ $t("查找员工") }}<input v-model="search" type="search" maxlength="160" :placeholder="$t('姓名或部门')" /></label>
        <div class="race-viewer-list"><label v-for="employee in employees" :key="employee.id"><input v-model="selected" type="checkbox" :value="employee.id" :disabled="!employee.available && !selected.includes(employee.id)" /><span>{{ employee.displayName }} · {{ employee.departmentName }}<small v-if="!employee.available">{{ $t("已失去查看资格，请取消勾选") }}</small></span></label></div>
        <p v-if="!employees.length" class="race-help">{{ $t("没有符合条件的员工。") }}</p>
      </fieldset>
      <div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">{{ $t("取消") }}</button><button type="submit" class="primary-action" :disabled="busy || !options">{{ busy ? $t("处理中…") : $t("保存查看权限") }}</button></div>
    </ArtForm>
  </el-dialog>
</template>
<style scoped>
/* 长名单在对话框正文滚动，姓名和部门可换行，手机上保持复选框可点击。 */
.race-viewer-picker{min-width:0;margin:0;padding:14px;border:1px solid var(--rs-border);border-radius:8px}.race-viewer-picker legend{padding:0 6px;font-weight:600}.race-viewer-list{display:grid;gap:8px;margin-top:12px}.race-viewer-list label{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--rs-border);border-radius:6px;cursor:pointer}.race-viewer-list input{flex:none}.race-viewer-list span{min-width:0;overflow-wrap:anywhere}.race-viewer-list small{display:block;color:var(--rs-text-secondary)}
</style>
