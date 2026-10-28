<script setup lang="ts">
import { ref } from 'vue';
import QrcodeVue from 'qrcode.vue';
import { downloadToolFile } from './toolkit/download';
// 沿用 Art 的本地二维码组件，只编码已授权取得的报名、签到或验证器地址，不发送到外部服务。
defineProps<{value:string;label:string;size?:number}>();
const host=ref<HTMLElement>();
async function download(name:string){
 const svg=host.value?.querySelector('svg');if(!svg)throw new Error('二维码尚未生成');
 const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
 try{const image=new Image();image.src=url;await image.decode();const canvas=document.createElement('canvas');canvas.width=640;canvas.height=640;const context=canvas.getContext('2d');if(!context)throw new Error('无法生成二维码图片');context.drawImage(image,0,0,640,640);const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw new Error('二维码生成失败');downloadToolFile(blob,name);}
 finally{URL.revokeObjectURL(url);}
}
defineExpose({download});
</script>
<template><div ref="host" class="art-qr-code" role="img" :aria-label="label"><QrcodeVue :value="value" :size="size||256" :margin="4" level="H" render-as="svg" background="#ffffff" foreground="#161618" /></div></template>
<style scoped>
/* 二维码始终保留白色静区，暗色界面不反转码点，避免影响现场识别。 */
.art-qr-code{display:inline-flex;max-width:100%;padding:8px;border-radius:10px;background:#fff}.art-qr-code :deep(svg){display:block;max-width:100%;height:auto}
</style>
