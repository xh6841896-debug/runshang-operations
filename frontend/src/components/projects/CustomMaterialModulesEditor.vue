<script setup lang="ts">
import type { CustomMaterialModule } from '../../api/projects';
/** 类型默认值和当前项目共用资料模块编辑器；编号保持不变，已有材料的模块由服务端禁止移除。 */
const modules=defineModel<CustomMaterialModule[]>({required:true});
defineProps<{disabled?:boolean}>();
function add(){modules.value.push({id:crypto.randomUUID(),name:'',description:''});}
</script>
<template>
 <fieldset><legend>{{ $t('自定义资料模块') }}</legend>
  <p class="identity-muted">{{ $t('可填写模块名称和说明，在项目中独立上传、查看资料。') }}</p>
  <div v-for="(module,index) in modules" :key="module.id" class="project-preset-row">
   <label>{{ $t('模块名称') }}<input v-model="module.name" :name="`customModules[${index}].name`" required maxlength="100" :disabled="disabled" /></label>
   <label>{{ $t('模块说明') }}<textarea v-model="module.description" :name="`customModules[${index}].description`" maxlength="1000" :disabled="disabled" /></label>
   <button type="button" class="identity-link" :disabled="disabled" @click="modules.splice(index,1)">{{ $t('移除模块') }}</button>
  </div>
  <button type="button" class="secondary-action" :disabled="disabled || modules.length>=20" @click="add">{{ $t('新增资料模块') }}</button>
 </fieldset>
</template>
