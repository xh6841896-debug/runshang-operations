<script setup lang="ts" generic="T extends string | number | boolean | string[] | null | undefined">
import { computed, h, nextTick, onMounted, onUpdated, ref, useAttrs, useSlots, type VNode } from 'vue';
import { ElOption, ElOptionGroup, ElSelect } from 'element-plus';

/** 将现有选项与业务值交给 Art 使用的 Element 下拉面板；原生代理保留 required、表单取值与 change 事件边界。 */
defineOptions({inheritAttrs:false});
const props=defineProps<{value?:T;name?:string;id?:string;disabled?:boolean;required?:boolean;modelModifiers?:{number?:boolean}}>();
const model=defineModel<T>();
const emit=defineEmits<{change:[event:Event];input:[event:Event]}>();
const attrs=useAttrs(),slots=useSlots(),control=ref<HTMLSelectElement>(),picker=ref<{focus:()=>void}>();
const root=ref<HTMLElement>(),implicitLabel=ref('');
// 自定义选择器的选中文案不应混入字段名称；没有显式标签时沿用原 label 的纯字段文案。
function syncLabel(){
 if(attrs['aria-label'])return;
 const label=root.value?.closest('label')?.cloneNode(true) as HTMLElement|undefined;
 if(!label)return;
 label.querySelectorAll('.art-select,small,button,input,select,textarea,.field-error').forEach(node=>node.remove());
 implicitLabel.value=label.textContent?.trim().replace(/\s+/g,' ')||'';
}
onMounted(syncLabel);onUpdated(syncLabel);
const current=computed(()=>props.value!==undefined?props.value:model.value);
function text(nodes:unknown):string{return Array.isArray(nodes)?nodes.map(text).join(''):typeof nodes==='string'||typeof nodes==='number'?String(nodes):nodes&&typeof nodes==='object'&&'children' in nodes?text(nodes.children):'';}
function options(nodes:VNode[]):VNode[]{
 return nodes.flatMap(node=>{
  if(node.type==='option')return [h(ElOption,{value:node.props?.value??text(node.children),label:text(node.children),disabled:node.props?.disabled===true||node.props?.disabled===''},()=>node.children)];
  if(node.type==='optgroup')return [h(ElOptionGroup,{label:node.props?.label},()=>options(node.children as VNode[]))];
  return Array.isArray(node.children)?options(node.children as VNode[]):[];
 });
}
// 插槽只在渲染中读取，保持异步选项、语言切换和 v-for 的依赖跟踪。
const OptionList=()=>options(slots.default?.()||[]);
function nativeChanged(event:Event){
 const select=event.target as HTMLSelectElement,option=select.selectedOptions[0];
 let value=option&&('_value' in option?(option as HTMLOptionElement&{_value?:T})._value:option.value);
 if(props.modelModifiers?.number&&typeof value==='string'&&!Number.isNaN(Number.parseFloat(value)))value=Number.parseFloat(value) as T;
 if(!Object.is(model.value,value))model.value=value as T;
 emit('change',event);
}
async function update(value:unknown){
 model.value=value as T;await nextTick();
 if(control.value){
  // :value + change 的旧调用方要在事件发出前拿到新值；包含 null 的选项仍按 Vue 原值匹配。
  for(const option of control.value.options)option.selected=Object.is('_value' in option?(option as HTMLOptionElement&{_value?:T})._value:option.value,value);
  for(const kind of ['input','change'] as const){const event=new Event(kind,{bubbles:true});control.value.dispatchEvent(event);if(kind==='input')emit('input',event);}
 }
}
</script>
<template>
 <span ref="root" class="art-select" :class="attrs.class" :style="attrs.style as string">
  <ElSelect ref="picker" v-bind="{...attrs,class:undefined,style:undefined}" :id="id" :aria-label="String(attrs['aria-label']||implicitLabel||$t('请选择'))" :aria-required="required" :placeholder="String(attrs.placeholder||$t('请选择'))" :model-value="current" :disabled="disabled" :empty-values="[undefined]" popper-class="art-select-dropdown" @update:model-value="update"><OptionList /></ElSelect>
  <select ref="control" class="art-select-constraint" :name="name" :value="current" :required="required" :disabled="disabled" tabindex="-1" aria-hidden="true" @change="nativeChanged" @focus="picker?.focus()" @invalid="picker?.focus()"><slot /></select>
 </span>
</template>
<style scoped>
/* 仅绘制一个可见输入框；校验代理不参与排版，弹层宽度、深色与键盘操作由同一套组件管理。 */
.art-select{position:relative;display:inline-flex;min-width:0;width:100%;vertical-align:middle;--el-fill-color-blank:var(--rs-surface);--el-border-color:var(--rs-border-strong);--el-text-color-regular:var(--rs-text)}.art-select :deep(.el-select){width:100%;min-width:0}.art-select :deep(.el-select__wrapper){min-height:40px;border-radius:8px;font:inherit}.art-select>.art-select-constraint{position:absolute!important;width:1px!important;height:1px!important;min-height:0!important;min-width:0!important;padding:0!important;margin:0!important;opacity:0;border:0!important;pointer-events:none;bottom:0;left:0}
</style>
