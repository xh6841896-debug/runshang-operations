<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from "vue";
import { ApiError } from "../../api/http";
import { projectApi, type ProjectDetail, type ProjectMember, type ProjectOptions } from "../../api/projects";

/** 成员新增、职责调整和退出都有明确确认；管理职责仍需目标员工拥有全局项目管理权限。 */
const props = defineProps<{ project: ProjectDetail; member?: ProjectMember; removing?: boolean }>();
const emit = defineEmits<{ close: []; saved: [] }>();
const form = reactive({ employeeId: props.member?.employeeId || "", responsibility: props.member?.responsibility || "MEMBER" as "MANAGER"|"MEMBER", duties: props.member?.duties || "", reason: "" });
const options = ref<ProjectOptions>(), busy = ref(false), error = ref(""), confirmed = ref(false);
const selected = computed(() => options.value?.employees.find(e => e.id === form.employeeId));
const employees = computed(() => options.value?.employees.filter(e => e.id === props.member?.employeeId || !props.project.members.some(m => m.leftAt === null && m.employeeId === e.id)) || []);
watch(() => form.employeeId, () => { if (!selected.value?.canManage) form.responsibility = "MEMBER"; confirmed.value = false; });
async function load() { busy.value = true; error.value = ""; try { options.value = await projectApi.options(props.project.id); } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "内部员工目录加载失败。"; } finally { busy.value = false; } }
async function save() {
  if (busy.value) return;
  busy.value = true; error.value = "";
  try {
    if (props.removing && props.member) await projectApi.remove(props.project.id, props.member.employeeId, props.project.revision, form.reason);
    else await projectApi.member(props.project.id, { employeeId: form.employeeId, responsibility: form.responsibility, duties: form.duties, reason: form.reason, revision: props.project.revision });
    emit("saved");
  } catch (cause) { error.value = cause instanceof ApiError ? cause.message : "成员变更失败，请核对后重试。"; }
  finally { busy.value = false; }
}
onMounted(() => { if (!props.removing) void load(); });
</script>

<template>
  <el-dialog :model-value="true" :title="removing ? '移出项目成员' : member ? '调整项目职责' : '添加内部成员'" width="min(620px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="emit('close')">
    <form class="identity-form" :aria-busy="busy" @submit.prevent="save">
      <p v-if="error" class="identity-error" role="alert">{{ error }} <button v-if="!removing && !options" type="button" class="identity-link" @click="load">重试</button></p>
      <p v-if="removing" class="identity-notice">将移出 <strong>{{ member?.displayName }}</strong>，结束其当前项目成员授权并保留加入、退出和操作记录。部门负责人仍可能通过本部门范围查看项目。</p>
      <p v-else-if="busy && !options" role="status">正在读取可用内部员工…</p>
      <template v-else-if="options">
        <label>内部员工<select v-model="form.employeeId" required :disabled="!!member"><option value="">请选择员工</option><option v-for="employee in employees" :key="employee.id" :value="employee.id">{{ employee.displayName }} · {{ options.departments.find(d => d.id === employee.departmentId)?.name }}</option></select></label>
        <label>项目职责<select v-model="form.responsibility"><option value="MEMBER">普通成员（只读）</option><option value="MANAGER" :disabled="!selected?.canManage">授权管理者（可维护项目及成员）</option></select></label>
        <label>职责说明<textarea v-model="form.duties" maxlength="500" rows="2" /></label>

      </template>
      <template v-if="removing || options"><label>操作原因<textarea v-model="form.reason" required maxlength="1000" rows="2" /></label><label class="project-check"><input v-model="confirmed" type="checkbox" required />已核对员工身份及授权影响</label><div class="identity-actions"><button type="button" class="secondary-action" :disabled="busy" @click="emit('close')">取消</button><button class="primary-action" :disabled="busy || !confirmed">{{ busy ? '处理中…' : removing ? '确认移出' : '确认授权' }}</button></div></template>
    </form>
  </el-dialog>
</template>
