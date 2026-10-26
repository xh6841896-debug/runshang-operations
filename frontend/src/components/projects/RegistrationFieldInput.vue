<script setup lang="ts">
import { computed } from "vue";
import type { Answer, RegistrationField } from "../../api/registration-pages";
/** 设计预览与公开报名使用同一个渲染器，只输出文本和受控属性，禁止运营配置执行 HTML/CSS。 */
const props = defineProps<{ field: RegistrationField; modelValue?: Answer; name?: string; disabled?: boolean }>();
const emit = defineEmits<{ "update:modelValue": [value: Answer] }>();
const id = computed(() => props.name || `field-${props.field.id}`);
const text = computed(() => typeof props.modelValue === "string" ? props.modelValue : "");
function change(event: Event) { emit("update:modelValue", (event.target as HTMLInputElement).value); }
function toggle(option: string, checked: boolean) { const values = Array.isArray(props.modelValue) ? props.modelValue : []; emit("update:modelValue", checked ? [...values, option] : values.filter(v => v !== option)); }
const inputType = computed(() => ({ PHONE: "tel", EMAIL: "email", NUMBER: "number", DATE: "date" }[props.field.type as string] || "text"));
</script>
<template>
  <div class="registration-field">
    <template v-if="field.type === 'RADIO' || field.type === 'CHECKBOX'">
      <fieldset :disabled="disabled"><legend>{{ field.label }}<span v-if="field.required" aria-hidden="true"> *</span></legend>
        <label v-for="option in field.options" :key="option" class="registration-option"><input :type="field.type === 'RADIO' ? 'radio' : 'checkbox'" :name="id" :value="option" :checked="field.type === 'RADIO' ? text === option : Array.isArray(modelValue) && modelValue.includes(option)" :required="field.required && (field.type === 'RADIO' || !Array.isArray(modelValue) || !modelValue.length)" @change="field.type === 'RADIO' ? emit('update:modelValue', option) : toggle(option, ($event.target as HTMLInputElement).checked)" />{{ option }}</label>
      </fieldset>
    </template>
    <template v-else>
      <label :for="id">{{ field.label }}<span v-if="field.required" aria-hidden="true"> *</span></label>
      <textarea v-if="field.type === 'TEXTAREA'" :id="id" :name="id" :aria-label="field.label" :value="text" :required="field.required" :placeholder="field.placeholder" :disabled="disabled" maxlength="1000" rows="3" @input="change" />
      <select v-else-if="field.type === 'SELECT'" :id="id" :name="id" :aria-label="field.label" :value="text" :required="field.required" :disabled="disabled" @change="change"><option value="">请选择</option><option v-for="option in field.options" :key="option" :value="option">{{ option }}</option></select>
      <input v-else :id="id" :name="id" :aria-label="field.label" :type="inputType" :value="text" :placeholder="field.placeholder" :required="field.required" :disabled="disabled" :maxlength="field.id === 'enterpriseName' ? 160 : ['name', 'position'].includes(field.id) ? 100 : field.type === 'PHONE' ? 11 : 1000" :pattern="field.type === 'PHONE' ? '1[3-9][0-9]{9}' : undefined" :title="field.type === 'PHONE' ? '请输入11位手机号' : undefined" :step="field.type === 'NUMBER' ? 'any' : undefined" @input="change" />
    </template>
  </div>
</template>
<style scoped>
/* 独立字段不依赖员工主题，手机控件保持可点击高度；颜色与圆角只能来自受校验的令牌。 */
.registration-field { display:grid; gap:8px; min-width:0; font-size:var(--form-font,15px); }.registration-field>label { display:block; font-weight:500; }.registration-field input:not([type=radio]):not([type=checkbox]),.registration-field textarea,.registration-field select { width:100%; min-width:0; min-height:46px; padding:11px 12px; border:1px solid #cbd5df; background:white; color:#202b3c; border-radius:var(--form-radius,8px); font:inherit; }.registration-field :is(input,textarea,select):focus-visible { outline:2px solid var(--form-primary,#1267a7); outline-offset:2px; }.registration-field fieldset { margin:0; padding:0; border:0; min-width:0; }.registration-field legend { margin-bottom:8px; font-weight:500; }.registration-option { display:flex; align-items:center; gap:9px; min-height:36px; }.registration-option input { width:18px; height:18px; accent-color:var(--form-primary,#1267a7); }.registration-field span { color:#a33232; }.registration-field :disabled { opacity:.85; }
</style>
