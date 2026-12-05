<!-- 纸质文档读取已保存的本场数据，补填只用于本次 Word 导出。 -->
<script setup lang="ts">
import { computed, ref } from "vue";
import AppIcon from "../AppIcon.vue";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { activityApi, type Activity } from "../../api/activities";
import type { ProjectDetail } from "../../api/projects";

const props = defineProps<{ project: ProjectDetail; activity: Activity; kind: "PLAN" | "EVALUATION" }>();
const feedback = useFormFeedback();
const busy = ref(false), editing = ref(false), error = ref("");
const plan = ref({ background: props.project.objective ?? "", audience: props.project.targetAudience ?? "", notes: props.activity.logistics ?? "" });
const paper = ref({
  courses: "", choices: "",
  firstTitle: "您是否首次参加同类活动？", firstOptions: "☐ 首次参加   ☐ 参加过类似活动",
  contentPrompt: "请您对课程内容进行评价（1-10分）：", teacherPrompt: "请您对授课老师进行评价（1-10分）：",
  questionTitle: "您对本次授课内容是否有疑问，如有请详细填写", suggestionTitle: "您对今后的活动还有哪些意见和建议？",
});
const dialogTitle = computed(() => props.kind === "PLAN" ? "补充活动方案" : "编辑纸质评价表");
let paperLoaded = false;
async function open() {
  if (busy.value) return;
  error.value = "";
  if (props.kind === "EVALUATION" && !paperLoaded) {
    busy.value = true;
    try {
      const { agenda } = await activityApi.detail(props.project.id, props.activity.id);
      const courses = [...agenda]
        .filter(row => !row.cancelled && (["COURSE","POLICY"].includes(row.kind)
          || row.lecturer_id && !["CHECKIN","SPEECH","INTERACTION"].includes(row.kind)))
        .sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at) || a.sort_order - b.sort_order)
        .map(row => row.name);
      paper.value.courses = courses.join("\n");
      paper.value.choices = [...new Set(courses)].slice(0, 32).map(value => value.slice(0, 70)).join("\n");
      paperLoaded = true;
    } catch (cause) {
      error.value = feedback.message(cause, "本场课程读取失败。");
      return;
    } finally { busy.value = false; }
  }
  editing.value = true;
}
function lines(value: string) {
  return value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
}
async function download() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const payload = props.kind === "PLAN" ? plan.value : {
      ...paper.value, courses: lines(paper.value.courses), choices: lines(paper.value.choices),
    };
    await activityApi.document(props.project.id, props.activity.id, props.kind, payload);
    editing.value = false;
  } catch (cause) {
    error.value = feedback.message(cause, "Word 文档生成失败。");
  } finally { busy.value = false; }
}
</script>

<template>
  <section class="project-module project-module-subsection" :aria-busy="busy">
    <header class="project-module-heading">
      <h3 class="project-module-title"><AppIcon name="file" :size="19" />{{ $t(kind === "PLAN" ? "活动方案" : "纸质评价表") }}</h3>
      <button type="button" class="secondary-action" :disabled="busy" @click="open">{{ $t(kind === "PLAN" ? "生成活动方案 Word" : "生成纸质评价表") }}</button>
    </header>
    <p v-if="kind === 'PLAN'" class="identity-muted">{{ $t("从本场活动、组织单位和已保存的议程生成方案正文及课程安排。") }}</p>
    <p v-if="error && !editing" class="identity-error" role="alert">{{ $t(error) }}</p>
    <el-dialog v-if="editing" :model-value="true" :title="$t(dialogTitle)" width="min(680px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy" @close="editing = false">
      <ArtForm v-field-errors="feedback" class="identity-form" @submit.prevent="download">
        <p v-if="error" class="identity-error" role="alert">{{ $t(error) }}</p>
        <template v-if="kind === 'PLAN'">
          <p class="identity-muted">{{ $t("可补充本场专属内容。留空的补充内容会省略。") }}</p>
          <label>{{ $t("活动背景") }}<textarea v-model="plan.background" name="background" rows="3" maxlength="3500" /></label>
          <label>{{ $t("活动对象") }}<textarea v-model="plan.audience" name="audience" rows="2" maxlength="2000" /></label>
          <label>{{ $t("有关事项") }}<textarea v-model="plan.notes" name="notes" rows="3" maxlength="3500" /></label>
        </template>
        <template v-else>
          <label>{{ $t("需要评价的课程（每行一项）") }}<textarea v-model="paper.courses" name="courses" rows="4" maxlength="30000" /></label>
          <label>{{ $t("后续感兴趣的主题（每行一项，可留空）") }}<textarea v-model="paper.choices" name="choices" rows="3" maxlength="2300" /></label>
          <details class="paper-word-questions">
            <summary>{{ $t("调整问题和选项") }}</summary>
            <div class="identity-form">
              <label>{{ $t("参加经历问题") }}<input v-model="paper.firstTitle" name="firstTitle" maxlength="160" /></label>
              <label>{{ $t("参加经历选项") }}<input v-model="paper.firstOptions" name="firstOptions" maxlength="120" /></label>
              <label>{{ $t("课程内容评分题") }}<input v-model="paper.contentPrompt" name="contentPrompt" maxlength="160" /></label>
              <label>{{ $t("讲师评分题") }}<input v-model="paper.teacherPrompt" name="teacherPrompt" maxlength="160" /></label>
              <label>{{ $t("授课疑问") }}<input v-model="paper.questionTitle" name="questionTitle" maxlength="160" /></label>
              <label>{{ $t("意见和建议") }}<input v-model="paper.suggestionTitle" name="suggestionTitle" maxlength="160" /></label>
            </div>
          </details>
        </template>
        <button type="submit" class="primary-action" :disabled="busy">{{ $t("下载 Word") }}</button>
      </ArtForm>
    </el-dialog>
  </section>
</template>

<style scoped>
/* 展开自定义题目时保留原来的表单节奏。 */
.paper-word-questions summary { cursor: pointer; }
.paper-word-questions .identity-form { margin-top: 12px; }
</style>
