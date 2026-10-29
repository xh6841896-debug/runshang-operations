<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed } from "vue";
import type { TemplateDefinition } from "../../api/projects";

/** 发布版本与项目详情共用只读预设展示，名称及说明按纯文本渲染，禁止执行配置中的 HTML。 */
const props = defineProps<{ definition: TemplateDefinition; section?: string; showMilestones?: boolean }>();
const fieldLabels = { location: "地点", result: "处理结果", participants: "参与对象" };
const groups = computed(() => [
  { key: "stages", title: "阶段预设", rows: props.definition.stages.map(i => ({ name: `${i.code} · ${i.name}`, detail: i.description })) },
  { key: "stages", title: "里程碑预设", rows: props.definition.milestones.map(i => ({ name: i.name, detail: [i.stageCode && `阶段 ${i.stageCode}`, i.description].filter(Boolean).join(" · ") })) },
  { key: "tasks", title: "任务预设", rows: props.definition.tasks.map(i => ({ name: i.name, detail: [i.stageCode && `阶段 ${i.stageCode}`, i.description].filter(Boolean).join(" · ") })) },
  { key: "indicators", title: "指标预设", rows: props.definition.indicators.map(i => ({ name: `${i.name} · 目标 ${i.target} ${i.unit}`, detail: `统计口径：${i.calculation}` })) },
  { key: "materials", title: "材料清单预设", rows: props.definition.materials.map(i => ({ name: `${i.name} · ${i.required ? '必交' : '按需'}`, detail: i.description })) },
  { key: "executions", title: "执行事项类型", rows: props.definition.executionTypes.map(i => ({ name: i.name, detail: [i.description, i.fields.map(field => fieldLabels[field]).join("、")].filter(Boolean).join(" · 补充字段：") })) },
].filter(group => (!props.section || props.section === group.key) && (props.showMilestones !== false || group.title !== "里程碑预设")));
</script>

<template>
  <div class="project-preset-summary">
    <section v-for="group in groups" :key="group.title">
      <h3>{{ $t(group.title) }}</h3>
      <p v-if="!group.rows.length" class="project-empty-inline" role="status">{{ $t("暂无") }}{{ $t(group.title) }}。</p>
      <ul v-else class="project-preset-list"><li v-for="(row, index) in group.rows" :key="index"><strong>{{ row.name }}</strong><p v-if="row.detail">{{ row.detail }}</p></li></ul>
    </section>
  </div>
</template>
