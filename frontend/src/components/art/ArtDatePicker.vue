<script setup lang="ts" generic="T extends string | string[] | null | undefined">
import { computed, nextTick, ref, useAttrs, watch } from 'vue';
import { ElDatePicker, ElTimePicker } from 'element-plus';
import { translateUi, uiLanguage } from '../../locales';
import 'element-plus/es/components/date-picker/style/css';
import 'element-plus/es/components/time-picker/style/css';

/** 统一采用 Art 高级表单的 Element 日期面板；本地日期字符串原样提交，不进行隐式时区转换。 */
defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<{type?:'date'|'datetime-local'|'datetime'|'month'|'time'|'daterange'|'datetimerange';name?:string;id?:string;required?:boolean;disabled?:boolean;min?:string;max?:string;placeholder?:string;step?:string|number}>(), {type:'date'});
const model = defineModel<T>();
const emit = defineEmits<{change:[event:Event];input:[event:Event]}>();
const attrs=useAttrs(), control=ref<HTMLInputElement>(), picker=ref<{focus:()=>void}>();
const range=computed(()=>props.type.endsWith('range'));
const pickerType=computed(()=>props.type==='datetime-local'?'datetime':props.type==='time'?'date':props.type);
const format=computed(()=>props.type==='time'?'HH:mm':props.type==='month'?'YYYY-MM':props.type.startsWith('datetime')||props.type==='datetimerange'?'YYYY-MM-DDTHH:mm':'YYYY-MM-DD');
const displayFormat=computed(()=>format.value.replace('T',' '));
const nativeValue=computed(()=>Array.isArray(model.value)?model.value.join(' / '):model.value||'');
const pickerValue=computed(()=>model.value||undefined);
// 原生约束仍参与 form 提交和字段错误定位，Element 内部输入不重复绑定业务字段名。
function validate(){
  const values=Array.isArray(model.value)?model.value:[model.value];
  // 既有记录可能带秒，比较时按控件精度截取，避免同一分钟被误判早于下限。
  const precision=props.type==='time'?5:props.type==='month'?7:props.type.startsWith('datetime')||props.type==='datetimerange'?16:10;
  const invalid=values.some(value=>value&&((props.min&&value.slice(0,precision)<props.min.slice(0,precision))||(props.max&&value.slice(0,precision)>props.max.slice(0,precision))));
  const incomplete=range.value&&Array.isArray(model.value)&&model.value.length>0&&(model.value.length!==2||model.value.some(value=>!value));
  const key=invalid?'日期或时间超出允许范围':incomplete?'请选择完整的日期范围':'';
  if(control.value){control.value.dataset.validationKey=key;control.value.setCustomValidity(translateUi(key));}
}
async function update(value:unknown){
  model.value=(value==null?(Array.isArray(model.value)?[]:model.value===null?null:''):value) as T;
  await nextTick();validate();
  if(control.value){for(const kind of ['input','change'] as const){const event=new Event(kind,{bubbles:true});control.value.dispatchEvent(event);if(kind==='input')emit('input',event);else emit('change',event);}}
}
function disabledDate(date:Date){
  const raw=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  const value=props.type==='month'?raw.slice(0,7):raw;
  return !!(props.min&&value<props.min.slice(0,10)||props.max&&value>props.max.slice(0,10));
}
const shortcuts=computed(()=>range.value?[
  {text:translateUi('最近7天'),value:()=>{const end=new Date(),start=new Date();start.setDate(start.getDate()-6);return [start,end];}},
  {text:translateUi('最近30天'),value:()=>{const end=new Date(),start=new Date();start.setDate(start.getDate()-29);return [start,end];}},
]:undefined);
watch([nativeValue,()=>props.min,()=>props.max,uiLanguage],()=>nextTick(validate),{immediate:true});
</script>
<template>
 <span class="art-date-picker" :class="attrs.class" :style="attrs.style as string">
  <ElTimePicker v-if="type==='time'" ref="picker" v-bind="{...attrs,class:undefined,style:undefined}" :id="id" :model-value="pickerValue" :value-format="format" :format="displayFormat" :placeholder="placeholder||$t('选择时间')" :disabled="disabled" popper-class="art-date-popper" clearable @update:model-value="update" />
  <ElDatePicker v-else ref="picker" v-bind="{...attrs,class:undefined,style:undefined}" :id="id" :model-value="pickerValue" :type="pickerType" :value-format="format" :format="displayFormat" :placeholder="placeholder||$t('选择日期')" :start-placeholder="$t('开始日期')" :end-placeholder="$t('结束日期')" :range-separator="$t('至')" :disabled="disabled" :disabled-date="disabledDate" :shortcuts="shortcuts" popper-class="art-date-popper" clearable unlink-panels @update:model-value="update" />
  <input ref="control" class="art-date-constraint" :name="name" :value="nativeValue" :required="required" :disabled="disabled" tabindex="-1" :aria-label="String(attrs['aria-label']||placeholder||$t('选择日期'))" @focus="picker?.focus()" @invalid="picker?.focus()" />
 </span>
</template>
<style scoped>
/* 面板和输入共用主题；校验代理不占布局，也不显示第二层边框。 */
.art-date-picker{position:relative;display:inline-flex;min-width:0;width:100%;--el-fill-color-blank:var(--rs-surface);--el-text-color-regular:var(--rs-text);--el-border-color:var(--rs-border-strong)}
.art-date-picker :deep(.el-date-editor){width:100%;min-width:0;height:40px;box-sizing:border-box}.art-date-picker :deep(.el-input__wrapper){min-height:40px}.art-date-picker>.art-date-constraint{position:absolute!important;width:1px!important;height:1px!important;min-height:0!important;min-width:0!important;padding:0!important;margin:0!important;opacity:0;border:0!important;pointer-events:none;bottom:0;left:0}
</style>
