<script setup lang="ts">
import { computed, ref } from 'vue';
import { ElForm, type FormInstance } from 'element-plus';
import 'element-plus/es/components/form/style/css';
import 'element-plus/es/components/form-item/style/css';
// 业务表单直接采用 Art 同款 Element 表单容器，继续透传原生提交与字段错误指令。
const props=defineProps<{model?:object;disabled?:boolean}>();
const form=ref<FormInstance>();
// 暴露实际 form 元素供原签到时间校验关联字段错误，不能把组件代理当成 DOM 使用。
const element=computed(()=>form.value?.$el as HTMLFormElement|undefined);
defineExpose({element});
async function submit(event:Event){event.preventDefault();if(props.model){try{if(!await form.value?.validate())return;}catch{return;}}emit('submit',event);}
const emit=defineEmits<{submit:[event:Event]}>();
</script>
<template><ElForm ref="form" :model="model" :disabled="disabled" label-position="top" class="art-business-form" @submit="submit"><slot /></ElForm></template>
<style scoped>
/* 字段与操作区沿用业务原来的布局；Element 标签及输入使用 Art 的间距和语义颜色。 */
.art-business-form{--el-font-size-base:14px;--el-text-color-regular:var(--rs-text);--el-text-color-primary:var(--rs-text);--el-border-color:var(--rs-border-strong);--el-fill-color-blank:var(--rs-surface);--el-input-bg-color:var(--rs-surface)}.art-business-form :deep(.el-form-item){margin-bottom:0}.art-business-form :deep(.el-form-item__label){padding:0 0 8px;line-height:22px;color:var(--rs-text)}.art-business-form :deep(.el-input__wrapper){min-height:38px;box-sizing:border-box}.art-business-form :deep(.el-form-item__content){min-width:0}
</style>
