<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef, watch } from 'vue';
import { Editor, Toolbar } from '@wangeditor/editor-for-vue';
import type { IDomEditor, IEditorConfig, IToolbarConfig } from '@wangeditor/editor';
import { i18nChangeLanguage } from '@wangeditor/editor';
import { translateUi, uiLanguage } from '../../locales';
import '@wangeditor/editor/dist/css/style.css';
import { cleanRichHtml, richTextValue, richValueHtml, richValueText } from '../../utils/richText';
// Art 同款 wangEditor 直接编辑业务备注。禁用媒体上传和粘贴外链图片，不绕过私有上传队列。
const props=withDefaults(defineProps<{name:string;label:string;maxlength?:number;disabled?:boolean;required?:boolean}>(),{maxlength:2000});
const model=defineModel<string>({required:true}),html=ref(richValueHtml(model.value)),editor=shallowRef<IDomEditor>(),validation=ref<HTMLTextAreaElement>(),error=ref('');
const edited=ref(false);
const toolbar:Partial<IToolbarConfig>={toolbarKeys:['headerSelect','bold','italic','underline','through','color','bgColor','|','bulletedList','numberedList','blockquote','insertLink','insertTable','|','undo','redo','clearStyle']};
const config:Partial<IEditorConfig>={placeholder:'',readOnly:props.disabled,maxLength:props.maxlength,customPaste(instance,event){event.preventDefault();const text=event.clipboardData?.getData('text/plain')||'';instance.insertText(text);return false;}};
// 只刷新工具栏语言，保留编辑器实例、选区和未保存正文。
watch(uiLanguage,value=>i18nChangeLanguage(value==='en'?'en':'zh-CN'),{immediate:true});
function created(instance:IDomEditor){editor.value=instance;}
function changed(instance:IDomEditor){
 if(!edited.value)return;const value=richTextValue(instance.getHtml());model.value=value;
 error.value=value.length>props.maxlength?'含格式的内容最多 '+props.maxlength+' 个字符，请精简内容或清除部分格式。':'';
 validation.value?.setCustomValidity(translateUi(error.value));
}
watch(uiLanguage,()=>validation.value?.setCustomValidity(translateUi(error.value)));
watch(model,value=>{const next=richValueHtml(value);if(cleanRichHtml(html.value)!==next)html.value=next;});
watch(()=>props.disabled,value=>{if(value)editor.value?.disable();else editor.value?.enable();});
function interact(event:Event){if(event.type!=='click'||(event.target instanceof Element&&event.target.closest('button,[role="button"]')))edited.value=true;}
onBeforeUnmount(()=>editor.value?.destroy());
</script>
<template><div class="art-rich-editor" @input.capture="interact" @paste.capture="edited=true" @drop.capture.prevent.stop @dragover.prevent @click.capture="interact"><span class="art-rich-label">{{ $t(label) }}</span><Toolbar :key="uiLanguage" :editor="editor" :default-config="toolbar" mode="default" class="art-rich-toolbar" /><div class="art-rich-content"><Editor v-model="html" :default-config="config" mode="default" class="art-rich-body" @on-created="created" @on-change="changed" /><span v-if="!richValueText(model)" class="art-rich-placeholder">{{$t("请输入")+$t(label)}}</span></div><textarea ref="validation" :name="name" class="art-rich-validation" :aria-label="label" :value="richValueText(model)" :required="required" tabindex="-1" @focus="editor?.focus()" @invalid.prevent="editor?.focus()" /><p v-if="error" class="identity-error" role="alert">{{$t(error)}}</p><small>{{model.length}} / {{maxlength}}{{ $t(" 字符（含格式）") }}</small></div></template>
<style scoped>
/* 编辑器面板继承全站深浅主题，隐藏校验控件只参与原生表单验证，不能在后台偷偷上传内容。 */
.art-rich-editor{min-width:0;position:relative;--w-e-toolbar-bg-color:var(--rs-surface);--w-e-toolbar-color:var(--rs-text);--w-e-textarea-bg-color:var(--rs-surface);--w-e-textarea-color:var(--rs-text);--w-e-toolbar-active-bg-color:var(--rs-primary-soft);--w-e-toolbar-active-color:var(--rs-primary);--w-e-toolbar-border-color:var(--rs-border);--w-e-modal-button-bg-color:var(--rs-surface-soft);--w-e-modal-button-color:var(--rs-text)}.art-rich-label{display:block;font-size:14px;margin-bottom:8px}.art-rich-toolbar{border:1px solid var(--rs-border);border-radius:6px 6px 0 0}.art-rich-body{height:220px;border:1px solid var(--rs-border);border-top:0;border-radius:0 0 6px 6px;overflow:hidden}.art-rich-content{position:relative}.art-rich-placeholder{position:absolute;top:12px;left:12px;right:12px;pointer-events:none;color:var(--rs-text-faint);font-size:14px}.art-rich-editor small{display:block;text-align:right;color:var(--rs-text-secondary);font-size:var(--rs-font-size-body);margin-top:6px}.art-rich-validation{position:absolute;width:1px!important;height:1px!important;min-height:0!important;opacity:0;padding:0!important;border:0!important;pointer-events:none}
</style>
