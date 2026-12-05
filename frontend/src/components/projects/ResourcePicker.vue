<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
// 现有业务表单使用 Art 容器，字段名称、原生校验及提交权限沿用本组件的处理。
// 按需注册搜索选择控件，避免仅渲染未注册的自定义标签。
import { ElSelect, ElOption } from "element-plus";
import { computed, ref } from "vue";
import { ApiError, apiRequest } from "../../api/http";
import { resourceApi, resourceLabels, emptyProfile, type ResourceKind, type ResourceOption } from "../../api/resources";
import { useAuthStore } from "../../stores/auth";
import { useFormFeedback } from "../../composables/useFormFeedback";
import { useFormExit } from "../../composables/useFormExit";
import ResourceFields from "./ResourceFields.vue";
/** 选择器仅查询当前授权范围的名称和地区；新增主档仍须独立的资源读写权限。 */
const props=withDefaults(defineProps<{kind:ResourceKind;label:string;projectId?:string;name?:string;selectedLabel?:string;disabled?:boolean;clearable?:boolean}>(),{clearable:true});
const emit=defineEmits<{selected:[value:ResourceOption | undefined]}>();
const selected=defineModel<string|null>({required:true});
const auth=useAuthStore(), canCreate=computed(()=>auth.can("resource:read") && auth.can("resource:manage"));
const query=ref(""),rows=ref<ResourceOption[]>([]),selectedOption=ref<ResourceOption>(),busy=ref(false),error=ref(""),page=ref(0),total=ref(0);
let request=0;
async function search(value=query.value, more=false){
 const current=++request;query.value=value;const nextPage=more?page.value+1:0;busy.value=true;error.value="";
 try{const result=await(props.projectId?resourceApi.projectOptions(props.projectId,props.kind,value,nextPage,25):resourceApi.list(props.kind,value,nextPage,25));if(current!==request)return;rows.value=(more?rows.value:[]).concat(result.items.filter(item=>item.status==="ACTIVE"));page.value=nextPage;total.value=result.total;}
 catch(cause){if(current===request){if(!more)rows.value=[];error.value=cause instanceof ApiError?cause.message:"资源搜索失败。";}}
 finally{if(current===request)busy.value=false;}
}
function choose(value:string|null){if(props.disabled)return;selected.value=value||null;selectedOption.value=rows.value.find(item=>item.id===value);emit("selected",selectedOption.value);}
const creating=ref(false),saving=ref(false),saveError=ref("");
const form=ref(empty());
function empty(){return {kind:props.kind,name:"",region:"",creditCode:"",profile:emptyProfile(),status:"ACTIVE",revision:0,duplicateReviewed:false,reason:""};}
const formFeedback=useFormFeedback();
const {requestClose,reset}=useFormExit(()=>form.value,()=>{creating.value=false;});
function create(){form.value={...empty(),name:query.value};saveError.value="";reset();creating.value=true;}
async function save(){
 if(saving.value || !canCreate.value)return;saving.value=true;saveError.value="";
 try{const id=await apiRequest<string>("/resources",{method:"POST",body:JSON.stringify(form.value)});const item={id,kind:props.kind,name:form.value.name,region:form.value.region,status:form.value.status};
 // 停用资源不能用于新业务，但主档保存仍保留成功结果，避免用户重复新增。
 creating.value=false;if(item.status==="ACTIVE"){rows.value=[item,...rows.value.filter(row=>row.id!==id)];choose(id);}else{error.value="资源已保存为停用状态，请选择启用的资源。";}}
 catch(cause){saveError.value=formFeedback.message(cause,"资源保存失败，请检查填写内容。");}finally{saving.value=false;}
}
</script>
<template>
 <fieldset class="resource-picker"><legend>{{ label }}</legend>
 <!-- 当前值由宿主确认，候选项加载失败时仍显示已关联资源的名称。 -->
 <div class="resource-picker-control"><el-select :model-value="selected" :name="name" :aria-label="label" filterable remote :clearable="clearable" :disabled="disabled" :remote-method="search" :loading="busy" :placeholder="$t('输入名称或地区搜索')" @visible-change="(value:boolean)=>{if(value && !rows.length)search()}" @change="choose">
 <el-option v-if="selected && !rows.some(item=>item.id===selected)" :value="selected" :label="(selectedOption?.id===selected ? selectedOption.name : selectedLabel) || $t('当前已关联资源')" />
 <el-option v-for="item in rows" :key="item.id" :value="item.id" :label="item.name + (item.region ? ' · '+item.region : '')" />
 <template #footer><button v-if="(page+1)*25<total" type="button" class="identity-link" :disabled="busy" @click="search(query,true)">{{ $t("加载更多结果") }}</button></template>
 </el-select><button v-if="canCreate" type="button" class="identity-link" :disabled="disabled" @click="create">{{ $t("新建") }}{{ $t(resourceLabels[kind]) }}</button></div>
 <p v-if="error" role="alert" class="identity-error">{{ $t(error) }} <button type="button" class="identity-link" @click="search()">{{ $t("重试") }}</button></p>
 <!-- 新增表单挂到 body，避免在宿主业务表单中形成嵌套 form 或提交宿主。 -->
 <el-dialog v-if="creating" append-to-body :model-value="true" :before-close="requestClose" :title="$t('新建')+$t(resourceLabels[kind])" width="min(700px, calc(100vw - 32px))" :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @close="creating=false">
 <ArtForm v-field-errors="formFeedback" class="identity-form" @submit.prevent="save"><p v-if="saveError" role="alert" class="identity-error">{{ $t(saveError) }}</p><ResourceFields v-model="form" :kind="kind" /><div class="identity-actions"><button type="button" class="secondary-action" :disabled="saving" @click="requestClose">{{ $t("取消") }}</button><button class="primary-action" :disabled="saving">{{ saving?$t("保存中…"):$t("保存并选用") }}</button></div></ArtForm>
 </el-dialog>
 </fieldset>
</template>
<style scoped>
/* 搜索和选择共用一个输入区域，选定结果跨翻页保留；窄屏新增入口可自然换行。 */
.resource-picker{margin:0;padding:0;border:0;min-width:0}.resource-picker legend{margin-bottom:8px;font-weight:500}.resource-picker-control{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.resource-picker-control .el-select{flex:1;min-width:160px}.resource-picker .identity-error{margin-bottom:0}
</style>
