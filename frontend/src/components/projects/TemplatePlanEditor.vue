<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import type { TemplateDefinition } from "../../api/projects";
/** 只编辑当前草稿的计划预设；阶段引用显式选择，完整索引字段名用于精确定位服务端校验错误。 */
const definition = defineModel<TemplateDefinition>({ required: true });
</script>

<template>
  <section class="project-preset-editor" :aria-label="$t('阶段和计划预设')">
    <div class="project-section-heading"><h3>{{ $t("阶段") }}</h3><button type="button" class="secondary-action" :disabled="definition.stages.length >= 50" @click="definition.stages.push({ code: '', name: '', description: '' })">{{ $t("添加阶段") }}</button></div>
    <p v-if="!definition.stages.length" class="identity-muted">{{ $t("暂无阶段") }}</p>
    <fieldset v-for="(stage, index) in definition.stages" :key="index" class="project-preset-row">
      <legend>{{ $t("阶段 ") }}{{ index + 1 }}</legend>
      <div class="identity-fields"><label>{{ $t("阶段编码") }}<input :name="`definition.stages[${index}].code`" v-model="stage.code" required pattern="[A-Z][A-Z0-9_-]{0,31}" maxlength="32" /></label><label>{{ $t("阶段名称") }}<input :name="`definition.stages[${index}].name`" v-model="stage.name" required maxlength="100" /></label></div>
      <label>{{ $t("阶段说明") }}<input :name="`definition.stages[${index}].description`" v-model="stage.description" maxlength="500" /></label>
      <button type="button" class="identity-link" :aria-label="$t('删除阶段 {0}',[index + 1])" @click="definition.stages.splice(index, 1)">{{ $t("删除此预设") }}</button>
    </fieldset>
    <template v-for="group in (['milestones', 'tasks'] as const)" :key="group">
      <div class="project-section-heading"><h3>{{ group === 'milestones' ? $t("里程碑") : $t("任务") }}</h3><button type="button" class="secondary-action" :disabled="definition[group].length >= (group === 'tasks' ? 200 : 100)" @click="definition[group].push({ name: '', stageCode: '', description: '' })">{{ $t("添加") }}{{ group === 'milestones' ? $t("里程碑") : $t("任务") }}</button></div>
      <p v-if="!definition[group].length" class="identity-muted">{{ $t("尚未设置") }}{{ group === 'milestones' ? $t("里程碑") : $t("任务") }}{{ $t("预设。") }}</p>
      <fieldset v-for="(item, index) in definition[group]" :key="index" class="project-preset-row">
        <legend>{{ group === 'milestones' ? $t("里程碑") : $t("任务") }} {{ index + 1 }}</legend>
        <div class="identity-fields"><label>{{ $t("名称") }}<input :name="`definition.${group}[${index}].name`" v-model="item.name" required maxlength="160" /></label><label>{{ $t("所属阶段") }}<ArtSelect :name="`definition.${group}[${index}].stageCode`" v-model="item.stageCode"><option value="">{{ $t("不指定阶段") }}</option><option v-for="stage in definition.stages" :key="stage.code" :value="stage.code">{{ stage.name || stage.code }}</option></ArtSelect></label></div>
        <label>{{ $t("说明") }}<textarea :name="`definition.${group}[${index}].description`" v-model="item.description" maxlength="1000" rows="2" /></label>
        <button type="button" class="identity-link" :aria-label="$t('删除{0} {1}',[group === 'milestones' ? '里程碑' : '任务',index + 1])" @click="definition[group].splice(index, 1)">{{ $t("删除此预设") }}</button>
      </fieldset>
    </template>
  </section>
</template>
