<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { readPrivateContent } from '../../api/http';
import { loadPdf, openOfficeDocument, type LocalDocument } from '../../files/archive-documents';

/** 已授权原件只在本机渲染；Office 展示文本和图片，PDF 绘制到画布，不执行宏、文档脚本或外部链接。 */
const props=defineProps<{endpoint:string;name:string}>(),emit=defineEmits<{close:[]}>();
const loading=ref(true),page=ref(1),count=ref(1),error=ref(''),text=ref(''),images=ref<string[]>([]),canvas=ref<HTMLCanvasElement>();
const pdf=ref(false);let officeDocument:LocalDocument|undefined,pdfDocument:PDFDocumentProxy|undefined,render:RenderTask|undefined,version=0,disposed=false;
const controller=new AbortController();
function clearImages(){images.value.forEach(url=>URL.revokeObjectURL(url));images.value=[];}
async function display(){
  const request=++version;loading.value=true;error.value='';render?.cancel();clearImages();
  try{
    if(pdfDocument){
      const item=await pdfDocument.getPage(page.value);if(disposed || request!==version)return;
      await nextTick();const target=canvas.value;if(!target)return;
      const natural=item.getViewport({scale:1}),width=Math.min(900,Math.max(280,window.innerWidth-100)),ratio=Math.min(2,window.devicePixelRatio || 1);
      let scale=width/natural.width*ratio;scale=Math.min(scale,Math.sqrt(4_000_000/(natural.width*natural.height)));
      const viewport=item.getViewport({scale});target.width=Math.floor(viewport.width);target.height=Math.floor(viewport.height);
      render=item.render({canvas:target,canvasContext:target.getContext('2d')!,viewport,annotationMode:0});await render.promise;
      const content=await item.getTextContent();if(!disposed && request===version)text.value=content.items.map(entry=>'str' in entry?entry.str:'').join(' ');
    }else if(officeDocument){
      const content=await officeDocument.page(page.value-1);if(disposed || request!==version)return;
      text.value=content.text;images.value=content.images.map(blob=>URL.createObjectURL(blob));
    }
  }catch(cause){if(!disposed && request===version)error.value=cause instanceof Error?cause.message:'内容预览失败，可下载原件查看。';}
  finally{if(!disposed && request===version)loading.value=false;}
}
function navigate(value:number){if(value<1 || value>count.value || loading.value)return;page.value=value;void display();}
onMounted(async()=>{
  try{
    const blob=await readPrivateContent(props.endpoint,controller.signal);if(disposed)return;
    const extension=props.name.split('.').pop()?.toLowerCase();
    if(extension==='pdf'){const loaded=await loadPdf(blob,controller.signal);if(disposed){await loaded.loadingTask.destroy();return;}pdfDocument=loaded;pdf.value=true;count.value=loaded.numPages;}
    else if(extension==='pptx'||extension==='docx'){const loaded=await openOfficeDocument(blob,extension,controller.signal);if(disposed){await loaded.close();return;}officeDocument=loaded;count.value=loaded.count;}
    else if(extension==='txt'||extension==='md'){text.value=await blob.slice(0,512*1024).text();loading.value=false;return;}
    else throw Error('此格式暂不支持内容预览，请下载原件查看。');
    await display();
  }catch(cause){if(!disposed){error.value=cause instanceof Error?cause.message:'内容读取失败。';loading.value=false;}}
});
onBeforeUnmount(()=>{disposed=true;version++;controller.abort();render?.cancel();clearImages();void officeDocument?.close();void pdfDocument?.loadingTask.destroy();if(canvas.value){canvas.value.width=0;canvas.value.height=0;}});
</script>
<template><el-dialog :model-value="true" :title="name" width="min(1040px, calc(100vw - 24px))" append-to-body @close="emit('close')"><section class="private-document-preview" :aria-busy="loading"><div class="document-preview-toolbar"><span>{{ $t('内容预览') }}</span><div><button type="button" class="secondary-action" :disabled="loading||page===1" @click="navigate(page-1)">{{ $t('上一页') }}</button><span>{{ page }} / {{ count }}</span><button type="button" class="secondary-action" :disabled="loading||page>=count" @click="navigate(page+1)">{{ $t('下一页') }}</button></div></div><p v-if="loading" role="status">{{ $t('正在读取当前内容…') }}</p><p v-if="error" role="alert" class="identity-error">{{ $t(error) }}</p><canvas v-if="pdf" ref="canvas" :aria-label="$t('PDF 当前页')"></canvas><pre v-if="!pdf && text">{{ text }}</pre><div v-if="!pdf && images.length" class="document-preview-images"><img v-for="url in images" :key="url" :src="url" :alt="$t('课件图片')" /></div><p v-if="!loading&&!pdf&&!text&&!images.length" class="identity-muted">{{ $t('此页未提取到可展示内容，可下载原件查看。') }}</p><details v-if="pdf&&text"><summary>{{ $t('查看本页文本') }}</summary><pre>{{ text }}</pre></details><p v-if="!pdf" class="document-preview-note">{{ $t('Office 内容预览展示文字与图片，原始排版、字体和动画以下载原件为准。') }}</p></section></el-dialog></template>
<style scoped>
/* 预览使用系统主题；只渲染当前页，翻页和关闭立即释放图像地址及画布资源。 */
.private-document-preview{color:var(--rs-text);min-height:260px}.document-preview-toolbar{display:flex;justify-content:space-between;gap:16px;align-items:center;padding-bottom:16px;border-bottom:1px solid var(--rs-border);font-size:var(--rs-font-size-body)}.document-preview-toolbar>div{display:flex;gap:12px;align-items:center}.private-document-preview canvas{display:block;max-width:100%;height:auto;margin:16px auto;background:#fff}.private-document-preview pre{font-family:inherit;font-size:14px;line-height:1.9;white-space:pre-wrap;overflow-wrap:anywhere;margin:20px 0;padding:20px;background:var(--rs-surface-subtle);border-radius:8px;max-height:65vh;overflow:auto}.document-preview-images{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.document-preview-images img{max-width:100%;max-height:480px;object-fit:contain;background:var(--rs-surface-subtle);border-radius:6px}.document-preview-note{font-size:var(--rs-font-size-body);line-height:1.8;color:var(--rs-text-secondary)}@media(max-width:600px){.document-preview-toolbar{align-items:flex-start;flex-direction:column}.document-preview-images{grid-template-columns:1fr}}
</style>
