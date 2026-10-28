<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import type { TemplateDefinition } from "../../api/projects";
import { computed, onMounted, ref } from "vue";
import { materialApi, type MaterialCategory } from "../../api/materials";
import EvaluationQuestionsEditor from "./EvaluationQuestionsEditor.vue";
/** 指标口径、材料要求和有限事项字段随发布版保存，完整索引字段名保证多行错误各自定位。 */
const definition = defineModel<TemplateDefinition>({ required: true });
const fieldLabels = { location: "地点", result: "处理结果", participants: "参与对象" };
const categories = ref<MaterialCategory[]>([]), categoryError = ref("");
const questions = computed({ get: () => (definition.value.evaluationQuestions ||= []), set: value => { definition.value.evaluationQuestions = value; } });
onMounted(async () => { try { categories.value = await materialApi.categories(); } catch { categoryError.value = "类别读取失败，可稍后重新打开模板编辑。"; } });
</script>

<template>
  <section class="project-preset-editor" :aria-label="$t('指标材料和事项预设')">
    <div class="project-section-heading"><h3>{{ $t("指标") }}</h3><button type="button" class="secondary-action" :disabled="definition.indicators.length >= 100" @click="definition.indicators.push({ name: '', unit: '', target: 0, calculation: '' })">{{ $t("添加指标") }}</button></div>
    <p v-if="!definition.indicators.length" class="identity-muted">{{ $t("暂无指标") }}</p>
    <fieldset v-for="(item, index) in definition.indicators" :key="index" class="project-preset-row">
      <legend>{{ $t("指标 ") }}{{ index + 1 }}</legend>
      <div class="identity-fields"><label>{{ $t("指标名称") }}<input :name="`definition.indicators[${index}].name`" v-model="item.name" required maxlength="100" /></label><label>{{ $t("单位") }}<input :name="`definition.indicators[${index}].unit`" v-model="item.unit" required maxlength="30" /></label><label>{{ $t("目标值") }}<input :name="`definition.indicators[${index}].target`" v-model.number="item.target" required type="number" min="0" max="999999999.999" step="0.001" /></label></div>
      <label>{{ $t("统计口径") }}<textarea :name="`definition.indicators[${index}].calculation`" v-model="item.calculation" required maxlength="1000" rows="2" /></label>
      <button type="button" class="identity-link" :aria-label="$t('删除指标 {0}',[index + 1])" @click="definition.indicators.splice(index, 1)">{{ $t("删除此预设") }}</button>
    </fieldset>
    <div class="project-section-heading"><h3>{{ $t("材料清单") }}</h3><button type="button" class="secondary-action" :disabled="definition.materials.length >= 100" @click="definition.materials.push({ name: '', required: false, description: '' })">{{ $t("添加材料") }}</button></div>
    <p v-if="!definition.materials.length" class="identity-muted">{{ $t("尚未设置材料清单。") }}</p>
    <p v-if="categoryError" class="identity-error" role="alert">{{ $t(categoryError) }}</p>
    <fieldset v-for="(item, index) in definition.materials" :key="index" class="project-preset-row">
      <legend>{{ $t("材料 ") }}{{ index + 1 }}</legend>
      <label>{{ $t("材料名称") }}<input :name="`definition.materials[${index}].name`" v-model="item.name" required maxlength="160" /></label>
      <label>{{ $t("材料类别") }}<ArtSelect :name="`definition.materials[${index}].categoryId`" v-model="item.categoryId"><option :value="null">{{ $t("待分类") }}</option><option v-for="cat in categories.filter(c => c.status === 'ACTIVE' || c.id === item.categoryId)" :key="cat.id" :value="cat.id">{{ cat.name }}</option></ArtSelect></label>
      <label>{{ $t("归档目录") }}<input :name="`definition.materials[${index}].directoryName`" v-model="item.directoryName" maxlength="100" :placeholder="$t('项目材料')" /></label>
      <label>{{ $t("材料要求") }}<textarea :name="`definition.materials[${index}].description`" v-model="item.description" maxlength="1000" rows="2" /></label>
      <label class="project-check"><input :name="`definition.materials[${index}].required`" v-model="item.required" type="checkbox" />{{ $t("结项前必交") }}</label>
      <button type="button" class="identity-link" :aria-label="$t('删除材料 {0}',[index + 1])" @click="definition.materials.splice(index, 1)">{{ $t("删除此预设") }}</button>
    </fieldset>
    <div class="project-section-heading"><h3>{{ $t("执行事项类型") }}</h3><button type="button" class="secondary-action" :disabled="definition.executionTypes.length >= 30" @click="definition.executionTypes.push({ name: '', description: '', fields: [] })">{{ $t("添加事项类型") }}</button></div>
    <p v-if="!definition.executionTypes.length" class="identity-muted">{{ $t("暂无事项类型") }}</p>
    <fieldset v-for="(item, index) in definition.executionTypes" :key="index" class="project-preset-row">
      <legend>{{ $t("事项类型 ") }}{{ index + 1 }}</legend>
      <label>{{ $t("类型名称") }}<input :name="`definition.executionTypes[${index}].name`" v-model="item.name" required maxlength="100" /></label><label>{{ $t("类型说明") }}<input :name="`definition.executionTypes[${index}].description`" v-model="item.description" maxlength="500" /></label>
      <button type="button" class="secondary-action" :disabled="(item.materials?.length || 0) >= 100" @click="(item.materials ||= []).push({ name: '', description: '', required: true, categoryId: null, directoryName: '事项材料' })">{{ $t("添加事项材料要求") }}</button>
      <fieldset v-for="(material, materialIndex) in item.materials" :key="materialIndex" class="project-preset-row"><legend>{{ $t("事项材料 ") }}{{ materialIndex + 1 }}</legend><label>{{ $t("名称") }}<input :name="`definition.executionTypes[${index}].materials[${materialIndex}].name`" v-model="material.name" required maxlength="160" /></label><label>{{ $t("要求") }}<textarea :name="`definition.executionTypes[${index}].materials[${materialIndex}].description`" v-model="material.description" maxlength="1000" /></label><label>{{ $t("类别") }}<ArtSelect :name="`definition.executionTypes[${index}].materials[${materialIndex}].categoryId`" v-model="material.categoryId"><option :value="null">{{ $t("待分类") }}</option><option v-for="cat in categories.filter(c => c.status === 'ACTIVE' || c.id === material.categoryId)" :key="cat.id" :value="cat.id">{{ cat.name }}</option></ArtSelect></label><label>{{ $t("目录") }}<input :name="`definition.executionTypes[${index}].materials[${materialIndex}].directoryName`" v-model="material.directoryName" maxlength="100" /></label><label class="project-check"><input :name="`definition.executionTypes[${index}].materials[${materialIndex}].required`" v-model="material.required" type="checkbox" />{{ $t("必交") }}</label><button type="button" class="identity-link" @click="item.materials?.splice(materialIndex, 1)">{{ $t("移除此要求") }}</button></fieldset>
      <fieldset class="project-inline-checks"><legend>{{ $t("补充字段") }}</legend><label v-for="(label, key) in fieldLabels" :key="key" class="project-check"><input :name="`definition.executionTypes[${index}].fields`" v-model="item.fields" type="checkbox" :value="key" />{{ $t(label) }}</label></fieldset>
      <button type="button" class="identity-link" :aria-label="$t('删除事项类型 {0}',[index + 1])" @click="definition.executionTypes.splice(index, 1)">{{ $t("删除此预设") }}</button>
    </fieldset>
    <EvaluationQuestionsEditor v-if="definition.modules.includes('evaluation')" v-model="questions" field-prefix="definition.evaluationQuestions" />
  </section>
</template>

