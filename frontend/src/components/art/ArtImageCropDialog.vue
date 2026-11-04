<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import ImgCutter from 'vue-img-cutter';
import 'vue-img-cutter/vue-img-cutter.css';
// Art 同款裁剪器直接处理上传队列的原文件；确认后返回新文件，不能把本地裁剪当作已经上传。
const props=defineProps<{file:File}>();
const emit=defineEmits<{close:[];cropped:[file:File]}>();
const cutter=ref<InstanceType<typeof ImgCutter>>(),error=ref('');
const source=URL.createObjectURL(props.file);
const cropWidth=Math.min(660,Math.max(180,window.innerWidth-96)),cropHeight=Math.min(420,Math.max(260,window.innerHeight-300));
const type=computed(()=>props.file.type==='image/jpeg'?'jpeg':'png');
onMounted(async()=>{
 try{
  if(!['image/png','image/jpeg'].includes(props.file.type)||props.file.size>20*1024*1024)throw new Error('请选择不超过 20 MB 的 PNG 或 JPEG 图片。');
  const image=new Image();image.src=source;await image.decode();if(image.width*image.height>16000000)throw new Error('图片像素超过 1600 万，请先缩小后裁剪。');
  cutter.value?.handleOpen({name:props.file.name,src:source});
 }catch(cause){error.value=cause instanceof Error?cause.message:'图片读取失败。';}
});
function done(result:{blob:Blob}){
 if(!(result.blob instanceof Blob)||!result.blob.size){error.value='裁剪结果为空，请重新选择区域。';return;}
 const name=props.file.name.replace(/\.[^.]+$/,'')+'-裁剪.'+(type.value==='jpeg'?'jpg':'png');
 emit('cropped',new File([result.blob],name,{type:type.value==='jpeg'?'image/jpeg':'image/png',lastModified:Date.now()}));
}
onUnmounted(()=>URL.revokeObjectURL(source));
</script>
<template><el-dialog :model-value="true" :title="$t('裁剪上传图片')" width="min(760px,calc(100vw - 24px))" :close-on-click-modal="false" append-to-body class="art-image-crop" @close="emit('close')"><p v-if="error" role="alert" class="identity-error">{{$t(error)}}</p><p>{{ $t("拖动选择区域，可缩放和旋转。确认后替换队列中的待上传文件。") }}</p><ImgCutter ref="cutter" :is-modal="false" :show-choose-btn="false" :box-width="cropWidth" :box-height="cropHeight" :cut-width="Math.min(220,cropWidth-40)" :cut-height="180" :tool="true" :file-type="type" :quality=".95" :lock-scroll="false" tool-bgc="var(--rs-surface)" @cut-down="done" @error="error='裁剪失败，请调整区域后重试。'"><template #cancel>{{$t('取消')}}</template><template #confirm>{{$t('确认裁剪')}}</template><template #ratio>{{$t('比例')}}</template><template #scaleReset>{{$t('缩放')}}</template></ImgCutter></el-dialog></template>
<style scoped>
/* 裁剪区随窗口缩小，工具条使用系统表面色；源图和导出像素不随深色主题反转。 */
.art-image-crop p{font-size:var(--rs-font-size-body);line-height:1.7;color:var(--rs-text-secondary)}.art-image-crop :deep(.img-cutter){max-width:100%}
</style>
