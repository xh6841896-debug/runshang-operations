<script setup lang="ts">
// 商用字库随站点分发，浏览器按需加载字形；许可全文放在 public/licenses/canvas-fonts。
import '@fontsource/zcool-xiaowei/400.css';
import '@fontsource/zcool-qingke-huangyou/400.css';
import '@fontsource/ma-shan-zheng/400.css';
import '@fontsource/zcool-kuaile/400.css';
import '@fontsource/noto-sans-sc/400.css';
import '@fontsource/noto-serif-sc/400.css';
import { Icon } from '@iconify/vue';
import boardIcon from '@iconify-icons/ri/artboard-2-line';
import back from '@iconify-icons/ri/arrow-left-line';
import undo from '@iconify-icons/ri/arrow-go-back-line';
import redo from '@iconify-icons/ri/arrow-go-forward-line';
import upload from '@iconify-icons/ri/image-add-line';
import typeIcon from '@iconify-icons/ri/text';
import rect from '@iconify-icons/ri/checkbox-blank-line';
import ellipse from '@iconify-icons/ri/checkbox-blank-circle-line';
import stack from '@iconify-icons/ri/stack-line';
import downloadIcon from '@iconify-icons/ri/download-line';
import photo from '@iconify-icons/ri/image-line';
import lockIcon from '@iconify-icons/ri/lock-line';
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { aiImages, type AiResult } from '../api/ai-images';
import CanvasFontPicker from './design/CanvasFontPicker.vue';
import { fontStack, loadFont } from './design/fonts';
import { createLayer as layer, fromLayout, layouts, readDraft, shapePath, shapes, validDimensions, type CanvasDraft, type Edge, type Layer, type Shape } from './design/model';

// 草稿显式保存到员工自己的文件；不把私有成图或签名地址存入共享浏览器缓存。
const props = defineProps<{ source: AiResult | null }>();
const emit = defineEmits<{ close: []; split: [item: AiResult] }>();
function blankPage(width=1920,height=1080):CanvasDraft {
  return {width,height,layers:[],background:''};
}
// 每一页有独立尺寸、底色和图层，编辑器的既有坐标与绘制逻辑只操作当前页。
const pages=ref<CanvasDraft[]>([blankPage()]);
const pageIndex=ref(0);
const currentPage=computed(()=>pages.value[pageIndex.value]!);
const layers=computed({get:()=>currentPage.value.layers,set:value=>{currentPage.value.layers=value;}});
const width=computed({get:()=>currentPage.value.width,set:value=>{currentPage.value.width=value;}});
const height=computed({get:()=>currentPage.value.height,set:value=>{currentPage.value.height=value;}});
const background=computed({get:()=>currentPage.value.background,set:value=>{currentPage.value.background=value;}});
const selected=ref<number[]>([]);
const active = computed(() => selected.value.length === 1 ? layers.value[selected.value[0]!] : undefined);
const board = ref<HTMLCanvasElement>(), dialog = ref<HTMLDialogElement>(), message = ref(''), busy = ref(false);
const bitmaps = new Map<string, HTMLImageElement>();
const multiMode = ref(false);
const selectedLayers = computed(() => selected.value.map(index => layers.value[index]!).filter(Boolean));
const movable = computed(() => selectedLayers.value.filter(item => !item.locked && !item.hidden));
const commonGroup = computed(() => {
  const group = selectedLayers.value[0]?.group;
  return group && selectedLayers.value.every(item => item.group === group) ? group : undefined;
});
function selectLast(){ selected.value = layers.value.length ? [layers.value.length - 1] : []; }
function selectIndices(indices: number[], additive = false) {
  const next = new Set(additive ? selected.value : []);
  for (const index of indices) {
    if (additive && next.has(index)) next.delete(index);
    else next.add(index);
  }
  selected.value = [...next].sort((a,b) => a-b);
}
function groupMembers(index: number) {
  const group = layers.value[index]?.group;
  return group ? layers.value.flatMap((item,i) => item.group === group ? [i] : []) : [index];
}
async function bitmap(url:string) {
  const image = new Image(); image.src=url; await image.decode(); bitmaps.set(url,image); return image;
}
// 同一份尺寸与坐标变换用于绘制、命中测试、对齐和选框。
function font(item:Layer){return item.size+'px '+fontStack(item.font);}
const edges:Record<Edge,string>={left:'左边',right:'右边',top:'上边',bottom:'下边'};
// 裁边只记录原图像素范围，绘制与选择都映射回同一张原始位图。
function sourceBox(item:Layer,image:HTMLImageElement){
  const left=item.crop?.left || 0,top=item.crop?.top || 0;
  return {left,top,w:image.naturalWidth-left-(item.crop?.right || 0),h:image.naturalHeight-top-(item.crop?.bottom || 0)};
}
function setCrop(edge?:Edge,event?:Event){
  const item=active.value,image=item?.png && bitmaps.get(item.png);
  if(!item || !image || item.locked)return;
  const old=sourceBox(item,image),next={...item.crop};
  if(edge && event){
    const input=event.target as HTMLInputElement;
    const max=(edge==='left'||edge==='right'?old.w:old.h)+(next[edge] || 0)-1;
    next[edge]=Math.max(0,Math.min(max,Math.round(Number(input.value)||0)));input.value=String(next[edge]);
    if(next[edge]===(item.crop?.[edge]||0))return;
  }
  beginEdit();item.crop=edge?next:undefined;
  const box=sourceBox(item,image),sx=item.width/old.w,sy=item.height/old.h;
  const nw=box.w*sx,nh=box.h*sy;
  // 移动裁框的中心，同时保留素材在画面中的旋转、翻转和原有像素位置。
  const dx=((box.left-old.left)*sx+(nw-item.width)/2)*(item.flip?-1:1);
  const dy=(box.top-old.top)*sy+(nh-item.height)/2,rad=(item.angle||0)*Math.PI/180;
  item.x+=(item.width-nw)/2+dx*Math.cos(rad)-dy*Math.sin(rad);
  item.y+=(item.height-nh)/2+dx*Math.sin(rad)+dy*Math.cos(rad);
  item.width=nw;item.height=nh;
}
function resizeField(key:'width'|'height',event:Event){
  const item=active.value;if(!item||item.locked)return;
  const input=event.target as HTMLInputElement,n=Math.max(1,Math.round(Number(input.value)||1));
  input.value=String(n);if(item[key]===n)return;
  beginEdit();const other=key==='width'?'height':'width';
  if(item.ratioLocked!==false)item[other]=Math.max(1,item[other]*n/item[key]);
  item[key]=n;
}
function textMetrics(ctx: CanvasRenderingContext2D | null | undefined, item: Layer) {
  if (ctx) {
    ctx.font = font(item);
    if ('letterSpacing' in ctx) ctx.letterSpacing = (item.letterSpacing || 0) + 'px';
  }
  const lines = (item.text || '').split('\n');
  const spacing = item.size * (item.lineHeight || 1.2);
  const slant = item.italic ? item.size * .23 : 0;
  return { lines, spacing, slant, w: lines.reduce((wide,line)=>Math.max(wide,(ctx?.measureText(line).width || 1)+slant),1), h: lines.length * spacing };
}
function bounds(item:Layer) {
  if (item.png || item.shape) return {w:item.width,h:item.height};
  return textMetrics(board.value?.getContext('2d'), item);
}
function paint(target = board.value, paper = background.value) {
  const ctx = target?.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0,0,width.value,height.value);
  if (paper) { ctx.fillStyle = paper; ctx.fillRect(0,0,width.value,height.value); }
  for (const item of layers.value) {
    if (item.hidden) continue;
    const {w,h} = bounds(item);
    ctx.save();
    ctx.translate(item.x+w/2,item.y+h/2);
    ctx.rotate((item.angle || 0)*Math.PI/180);
    ctx.scale(item.flip?-1:1,1);
    ctx.translate(-w/2,-h/2);
    ctx.globalAlpha=(item.opacity ?? 100)/100;
    if (item.shape) {
      ctx.fillStyle=item.color;
      ctx.scale(w,h);
      ctx.fill(shapePath(item.shape));
    } else if (item.png) {
      const image=bitmaps.get(item.png);
      if (image) {
        const box=sourceBox(item,image);
        ctx.drawImage(image,box.left,box.top,box.w,box.h,0,0,w,h);
      }
    } else {
      const {lines,spacing,slant} = textMetrics(ctx,item);
      ctx.fillStyle=item.color;
      ctx.textBaseline='top';
      ctx.textAlign=item.align || 'left';
      const x=item.align==='center'?(w-slant)/2:item.align==='right'?w-slant:0;
      const extraWeight=item.bold?Math.max(.75,item.size*.048):0;
      if (item.effect==='shadow') {
        ctx.shadowColor=item.effectColor || '#262d3d';
        ctx.shadowBlur=item.size*.08;
        ctx.shadowOffsetY=item.size*.06;
      }
      for (const [i,line] of lines.entries()) {
        ctx.save();
        ctx.translate(x,i*spacing);
        // 常规字重的中文、自带斜体字形和回退字形同样需要可见变化，所以将样式直接画入像素。
        if(slant)ctx.transform(1,0,-.23,1,slant,0);
        ctx.lineJoin='round';
        if (item.effect==='outline') {
          ctx.strokeStyle=item.effectColor || '#262d3d';
          ctx.lineWidth=Math.max(1,item.size*.055)+extraWeight;
          ctx.strokeText(line,0,0);
        }
        if(extraWeight){
          ctx.lineWidth=extraWeight;
          ctx.strokeStyle=item.color;
          ctx.strokeText(line,0,0);
        }
        ctx.fillText(line,0,0);
        if (item.underline) {
          const lineWidth=ctx.measureText(line).width;
          const left=item.align==='center'?-lineWidth/2:item.align==='right'?-lineWidth:0;
          ctx.fillRect(left,item.size*.98,lineWidth,Math.max(1,item.size*.045));
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
watch([layers,width,height,background],()=>paint(),{deep:true,flush:'post'});
async function imageLayer(blob:Blob,name:string) {
  const data = await new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(String(reader.result)); reader.onerror=reject; reader.readAsDataURL(blob);
  });
  const image=await bitmap(data);
  if(!validDimensions(image.naturalWidth,image.naturalHeight))throw new Error('图片超出画布尺寸');
  let png=data;
  // 来自图库的文件也可能使用通用 MIME，统一成可在本地草稿复原的格式。
  if(!/^data:image\/(?:png|jpeg|webp);base64,/.test(data)){
    const imageCanvas=document.createElement('canvas');
    imageCanvas.width=image.naturalWidth;imageCanvas.height=image.naturalHeight;
    imageCanvas.getContext('2d')!.drawImage(image,0,0);
    png=imageCanvas.toDataURL();
    bitmaps.delete(data);
    bitmaps.set(png,image);
  }
  return {...layer(name),png,width:image.naturalWidth,height:image.naturalHeight};
}
async function guarded(action:()=>Promise<void>) {
  busy.value=true;message.value='';
  try {await action();} catch {message.value='读取失败，请检查文件或重新打开成图。';} finally {busy.value=false;}
}
onMounted(async()=>{
  dialog.value?.showModal();
  const source=props.source; if(!source)return;
  await guarded(async()=>{
    const url=source.psd ? await aiImages.psd(source.id) : await aiImages.image(source.id);
    const response=await fetch(url,{credentials:'omit'}); if(!response.ok)throw Error();
    if(!source.psd){
      const image=await imageLayer(await response.blob(),'主视觉');
      width.value=image.width;height.value=image.height;layers.value=[image];selectLast();return;
    }
    // 按工作机 PSD 的真实像素、顺序与偏移复原，导入时不调用生成模型。
    const {readPsd}=await import('ag-psd');
    const psd=readPsd(await response.arrayBuffer(),{skipCompositeImageData:true});
    if(!validDimensions(psd.width,psd.height))throw new Error('PSD 画布尺寸错误');
    const restored:Layer[]=[];
    async function unpack(items:import('ag-psd').Layer[]) {
      for(const item of items){
        if(item.hidden)continue;
        if(item.children){await unpack(item.children);continue;}
        if(!item.canvas)continue;
        const png=item.canvas.toDataURL();await bitmap(png);
        restored.push({...layer(item.name || '素材'),png,x:item.left || 0,y:item.top || 0,width:item.canvas.width,height:item.canvas.height});
      }
    }
    await unpack(psd.children || []);if(!restored.length)throw Error();
    currentPage.value.width=psd.width;currentPage.value.height=psd.height;layers.value=restored;
    selectLast();
  });
  saved=snapshot();
});
// 选框单独覆盖在舞台上，导出的位图始终不带编辑标记。
const stage = ref<HTMLElement>();
const viewport = ref({w:0,h:0});
const zoom = ref(1);
const display = computed(()=>{
  const padding = viewport.value.w < 780 ? 12 : 28;
  const fit = Math.min(Math.max(1,viewport.value.w-padding*2)/width.value, Math.max(1,viewport.value.h-padding*2)/height.value);
  return {w:width.value*fit*zoom.value,h:height.value*fit*zoom.value,padding};
});
function setZoom(value:number) {
  zoom.value=Math.min(4,Math.max(.25,value));
  void nextTick(()=>{
    const el=stage.value;
    el?.scrollTo(Math.max(0,(el.scrollWidth-el.clientWidth)/2),Math.max(0,(el.scrollHeight-el.clientHeight)/2));
  });
}
let observer:ResizeObserver | undefined;
onMounted(()=>{
  if(!stage.value)return;
  observer=new ResizeObserver(([entry])=>{if(entry)viewport.value={w:entry.contentRect.width,h:entry.contentRect.height};});
  observer.observe(stage.value);
});
onBeforeUnmount(()=>observer?.disconnect());
const selection = computed(()=>{
  fontRevision.value;
  return selectedLayers.value.filter(item=>!item.hidden).map(item=>{
    const {w,h}=bounds(item),sx=display.value.w/width.value,sy=display.value.h/height.value;
    return {
      left:'calc(50% + '+(item.x-width.value/2)*sx+'px)',top:'calc(50% + '+(item.y-height.value/2)*sy+'px)',
      width:w*sx+'px',height:h*sy+'px',transform:'rotate('+(item.angle||0)+'deg)',
    };
  });
});
let resize:{distance:number,w:number,h:number,size:number,cx:number,cy:number}|undefined;
function beginResize(e:PointerEvent){
  const item=active.value;if(!item||item.locked)return;
  beginEdit();const {w,h}=bounds(item),p=point(e),cx=item.x+w/2,cy=item.y+h/2;
  resize={distance:Math.max(1,Math.hypot(p.x-cx,p.y-cy)),w,h,size:item.size,cx,cy};
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function scaleSelection(e:PointerEvent){
  const item=active.value;if(!resize||!item)return;
  const p=point(e),factor=Math.max(.01,Math.hypot(p.x-resize.cx,p.y-resize.cy)/resize.distance);
  if(item.png||item.shape){item.width=Math.max(1,Math.round(resize.w*factor));item.height=Math.max(1,Math.round(resize.h*factor));}
  else item.size=Math.max(1,Math.round(resize.size*factor));
  const {w,h}=bounds(item);item.x=Math.round(resize.cx-w/2);item.y=Math.round(resize.cy-h/2);
}
function point(e:PointerEvent){const r=board.value!.getBoundingClientRect();return {x:(e.clientX-r.left)*width.value/r.width,y:(e.clientY-r.top)*height.value/r.height};}
// 只在按下指针时读取一个源像素，透明空白不会挡住下层对象。
const sample=document.createElement('canvas');sample.width=sample.height=1;
const probe=sample.getContext('2d',{willReadFrequently:true})!;
type Point = {x:number;y:number};
type Drag = { origin:Point; items:{item:Layer;x:number;y:number}[]; moved:boolean };
let drag: Drag | undefined;
let marqueeStart: {point:Point;previous:number[];moved:boolean} | undefined;
const marquee = ref<{ a:Point; b:Point }>();
function hitLayer(p: Point) {
  for(let index=layers.value.length-1;index>=0;index--){
    const item=layers.value[index]!;
    if(item.hidden||item.locked||item.opacity===0)continue;
    const {w,h}=bounds(item), angle=-(item.angle||0)*Math.PI/180;
    const dx=p.x-item.x-w/2,dy=p.y-item.y-h/2;
    let u=(dx*Math.cos(angle)-dy*Math.sin(angle))/w+.5;
    const v=(dx*Math.sin(angle)+dy*Math.cos(angle))/h+.5;
    if(u<0||u>=1||v<0||v>=1)continue;
    if(item.flip)u=1-u;
    if(item.shape && !probe.isPointInPath(shapePath(item.shape),u,v))continue;
    if(item.png){
      const image=bitmaps.get(item.png);if(!image)continue;
      const box=sourceBox(item,image);
      probe.clearRect(0,0,1,1);probe.drawImage(image,box.left+Math.min(box.w-1,Math.floor(u*box.w)),box.top+Math.floor(v*box.h),1,1,0,0,1,1);
      if(probe.getImageData(0,0,1,1).data[3]===0)continue;
    }
    return index;
  }
  return -1;
}
function start(e:PointerEvent) {
  if(!e.isPrimary || e.button!==0)return;
  const canvas=board.value!, p=point(e), hit=hitLayer(p), additive=e.shiftKey||multiMode.value;
  canvas.focus({preventScroll:true});
  if(hit<0){
    const previous=additive ? selected.value : [];
    marqueeStart={point:p,previous,moved:false};
  }else{
    const indices=groupMembers(hit);
    if(additive)selectIndices(indices,true);
    else if(!indices.every(index=>selected.value.includes(index)))selectIndices(indices);
    if(!selected.value.includes(hit))return;
    drag={origin:p,items:movable.value.map(item=>({item,x:item.x,y:item.y})),moved:false};
  }
  canvas.setPointerCapture(e.pointerId);
}
const snapping=ref(true);
const guides=ref<{x?:number;y?:number}>({});
// 以旋转后的可见外框对齐，容差用屏幕像素计算，缩小预览时也能稳定捕捉。
function anchors(item:Layer,x=item.x,y=item.y){
  const {w,h}=bounds(item),angle=(item.angle||0)*Math.PI/180;
  const cos=Math.abs(Math.cos(angle)),sin=Math.abs(Math.sin(angle));
  const halfW=(w*cos+h*sin)/2,halfH=(w*sin+h*cos)/2;
  return {x:[x+w/2-halfW,x+w/2,x+w/2+halfW],y:[y+h/2-halfH,y+h/2,y+h/2+halfH]};
}
function closest(points:number[],targets:number[],threshold:number){
  let distance=threshold,delta=0,guide:number|undefined;
  for(const point of points)for(const target of targets){
    const offset=target-point;
    if(Math.abs(offset)<distance){distance=Math.abs(offset);delta=offset;guide=target;}
  }
  return {delta,guide};
}
// 移动多个图层时用整组选框吸附，各图层保持原相对位置。
function enclosing(items: {item:Layer;x:number;y:number}[]) {
  const boxes=items.map(({item,x,y})=>anchors(item,x,y));
  const left=Math.min(...boxes.map(box=>box.x[0]!)),right=Math.max(...boxes.map(box=>box.x[2]!));
  const top=Math.min(...boxes.map(box=>box.y[0]!)),bottom=Math.max(...boxes.map(box=>box.y[2]!));
  return {x:[left,(left+right)/2,right],y:[top,(top+bottom)/2,bottom]};
}
function move(e:PointerEvent) {
  if(!e.isPrimary || (!drag && !marqueeStart))return;
  const p=point(e), scale=display.value.w/width.value;
  if(marqueeStart){
    const a=marqueeStart.point;
    if(!marqueeStart.moved && Math.hypot(p.x-a.x,p.y-a.y)*scale<4)return;
    marqueeStart.moved=true;marquee.value={a,b:p};return;
  }
  if(!drag || !drag.items.length)return;
  let dx=Math.round(p.x-drag.origin.x),dy=Math.round(p.y-drag.origin.y);
  if(!drag.moved){
    if(Math.hypot(dx,dy)*scale<2)return;
    beginEdit();drag.moved=true;
  }
  guides.value={};
  if(snapping.value && !e.altKey){
    const targets={x:[0,width.value/2,width.value],y:[0,height.value/2,height.value]};
    const originals=new Set(drag.items.map(({item})=>item));
    for(const other of layers.value){
      if(originals.has(other) || other.hidden || other.opacity===0)continue;
      const box=anchors(other);targets.x.push(...box.x);targets.y.push(...box.y);
    }
    const box=enclosing(drag.items.map(({item,x,y})=>({item,x:x+dx,y:y+dy})));
    const horizontal=closest(box.x,targets.x,5/scale),vertical=closest(box.y,targets.y,5/scale);
    dx+=horizontal.delta;dy+=vertical.delta;
    guides.value={x:horizontal.guide,y:vertical.guide};
  }
  for(const {item,x,y} of drag.items){ item.x=x+dx;item.y=y+dy; }
}
const marqueeStyle=computed(()=>{
  if(!marquee.value)return;
  const {a,b}=marquee.value, sx=display.value.w/width.value, sy=display.value.h/height.value;
  return {
    left:'calc(50% + '+(Math.min(a.x,b.x)-width.value/2)*sx+'px)',
    top:'calc(50% + '+(Math.min(a.y,b.y)-height.value/2)*sy+'px)',
    width:Math.abs(a.x-b.x)*sx+'px',height:Math.abs(a.y-b.y)*sy+'px',
  };
});
function endDrag(event:PointerEvent) {
  if(!event.isPrimary)return;
  if(event.type==='pointerup' && marquee.value && marqueeStart){
    const {a,b}=marquee.value, indexes=new Set(marqueeStart.previous);
    for(const [index,item] of layers.value.entries()){
      if(item.hidden || item.locked || item.opacity===0)continue;
      const box=anchors(item);
      if(box.x[0]!>=Math.min(a.x,b.x) && box.x[2]!<=Math.max(a.x,b.x) && box.y[0]!>=Math.min(a.y,b.y) && box.y[2]!<=Math.max(a.y,b.y)){
        groupMembers(index).forEach(member=>indexes.add(member));
      }
    }
    selectIndices([...indexes]);
  }else if(event.type==='pointerup' && marqueeStart){
    selectIndices(marqueeStart.previous);
  }
  drag=undefined;marqueeStart=undefined;marquee.value=undefined;guides.value={};
}
function download(url:string,name:string){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
function moveLayer(step:number){
  const index=selected.value[0];
  if(index===undefined)return;
  const target=Math.min(layers.value.length-1,Math.max(0,index+step));
  if(target===index)return;
  beginEdit();
  const [item]=layers.value.splice(index,1);
  if(item)layers.value.splice(target,0,item);
  selectIndices([target]);
}
// 历史只复制图层属性，所有快照共享不可变的 PNG 字符串。拖动从按下到抬起只算一步。
type Snapshot={pages:CanvasDraft[],page:number,indices:number[]};
const sizeDialog=ref<HTMLDialogElement>(), draftWidth=ref(1920), draftHeight=ref(1080),sizeError=ref('');
function openDimensions(){
  draftWidth.value=width.value;draftHeight.value=height.value;sizeError.value='';
  sizeDialog.value?.showModal();
}
function applyDimensions(){
  const w=draftWidth.value,h=draftHeight.value;
  // 与草稿读入使用相同的总像素上限；改变画板边界不重采样素材。
  if(!validDimensions(w,h)){
    sizeError.value='请输入 1 到 16384 之间的整数，总像素不能超过 6400 万。';return;
  }
  if(w!==width.value||h!==height.value){beginEdit();width.value=w;height.value=h;}
  sizeDialog.value?.close();
}
const past=ref<Snapshot[]>([]),future=ref<Snapshot[]>([]);
function copyPage(page:CanvasDraft):CanvasDraft {return {...page,layers:page.layers.map(item=>({...item}))};}
function snapshot():Snapshot{return {pages:pages.value.map(copyPage),page:pageIndex.value,indices:[...selected.value]};}
function selectPage(index:number){
  pageIndex.value=index;selected.value=[];setZoom(1);
}
function insertPage(copy=false){
  beginEdit();
  const next=copy?copyPage(currentPage.value):blankPage(width.value,height.value);
  pages.value.splice(pageIndex.value+1,0,next);
  selectPage(pageIndex.value+1);
}
function removePage(){
  if(pages.value.length===1)return;
  beginEdit();
  pages.value.splice(pageIndex.value,1);
  selectPage(Math.min(pageIndex.value,pages.value.length-1));
}
function reorderPage(step:number){
  const next=pageIndex.value+step;
  if(next<0 || next>=pages.value.length)return;
  beginEdit();
  const [page]=pages.value.splice(pageIndex.value,1);
  pages.value.splice(next,0,page!);
  pageIndex.value=next;
}
function beginEdit(){past.value.push(snapshot());if(past.value.length>50)past.value.shift();future.value=[];}
function travel(redo=false){
  const from=redo?future:past,to=redo?past:future;
  const state=from.value.pop();if(!state)return;
  to.value.push(snapshot());pages.value=state.pages;pageIndex.value=state.page;selected.value=state.indices;
}
function duplicate(){
  if(!selectedLayers.value.length)return;
  beginEdit();
  const groups=new Map<string,string>(), start=layers.value.length;
  for(const item of selectedLayers.value){
    if(item.group && !groups.has(item.group))groups.set(item.group,crypto.randomUUID());
    layers.value.push({...item,name:item.name+' 副本',group:item.group?groups.get(item.group):undefined,locked:false,x:item.x+24,y:item.y+24});
  }
  selectIndices(layers.value.slice(start).map((_,i)=>start+i));
}
function addShape(shape:Shape){
  beginEdit();
  const unit=Math.min(1,width.value/600,height.value/400);
  layers.value.push({...layer(shapes[shape]),shape,x:80*unit,y:80*unit,width:300*unit,height:(shape==='line'?6:160)*unit,color:'#5384ef'});
  selectLast();
}
const canGroup=computed(()=>selected.value.length>1 && movable.value.length===selected.value.length &&
  selected.value.every(index=>groupMembers(index).every(member=>selected.value.includes(member))));
function groupSelection(){
  if(!canGroup.value || commonGroup.value)return;
  beginEdit();
  const group=crypto.randomUUID(), items=selectedLayers.value;
  const end=selected.value[selected.value.length-1]!, remove=new Set(selected.value);
  // 编组成员连续排列并保留相互叠放顺序，组放到原先最上方成员的位置。
  const retained=layers.value.filter((_,index)=>!remove.has(index));
  const position=end-items.length+1;
  items.forEach(item=>item.group=group);
  retained.splice(position,0,...items);layers.value=retained;
  selectIndices(items.map((_,i)=>position+i));
}
function ungroup(){
  if(!commonGroup.value)return;
  beginEdit();
  const group=commonGroup.value;
  for(const item of layers.value)if(item.group===group)delete item.group;
}
function alignObjects(axis:'x'|'y', edge:0|1|2){
  const items=movable.value;
  if(!items.length)return;
  const target=items.length===1 ? (axis==='x'?width.value:height.value)*edge/2
    : enclosing(items.map(item=>({item,x:item.x,y:item.y})))[axis][edge]!;
  beginEdit();
  for(const item of items)item[axis]+=target-anchors(item)[axis][edge]!;
}
function distribute(axis:'x'|'y') {
  if(movable.value.length<3)return;
  const boxes=movable.value.map(item=>({item, positions:anchors(item)[axis]})).sort((a,b)=>a.positions[0]!-b.positions[0]!);
  const start=boxes[0]!.positions[0]!, end=boxes[boxes.length-1]!.positions[2]!;
  const span=boxes.reduce((sum,{positions})=>sum+positions[2]!-positions[0]!,0);
  const gap=(end-start-span)/(boxes.length-1);
  beginEdit();
  let position=start;
  for(const {item,positions} of boxes){
    item[axis]+=position-positions[0]!;
    position+=positions[2]!-positions[0]!+gap;
  }
}
function removeLayer(){
  const removing=new Set(selected.value.filter(index=>!layers.value[index]?.locked));
  if(!removing.size)return;
  beginEdit();layers.value=layers.value.filter((_,index)=>!removing.has(index));selectLast();
}
function keydown(e:KeyboardEvent){
  if(busy.value || e.defaultPrevented || e.isComposing || (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]'))return;
  const mod=e.ctrlKey||e.metaKey, key=e.key.toLowerCase();
  if(mod && key==='z'){e.preventDefault();travel(e.shiftKey);}
  else if(mod && key==='y'){e.preventDefault();travel(true);}
  else if(mod && key==='d'){e.preventDefault();duplicate();}
  else if(mod && key==='a'){e.preventDefault();selectIndices(layers.value.flatMap((item,i)=>!item.locked&&!item.hidden?[i]:[]));}
  else if(mod && key==='g'){e.preventDefault();if(e.shiftKey)ungroup();else groupSelection();}
  else if(e.key==='Delete'){e.preventDefault();removeLayer();}
  else if(movable.value.length && ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();beginEdit();const step=e.shiftKey?10:1;
    for(const item of movable.value){
      if(e.key==='ArrowLeft')item.x-=step;if(e.key==='ArrowRight')item.x+=step;
      if(e.key==='ArrowUp')item.y-=step;if(e.key==='ArrowDown')item.y+=step;
    }
  }
}
// 保存草稿保留原图层、组合关系和纸面颜色；老草稿的透明纸面无需迁移。
let saved = snapshot();
const exitDialog = ref<HTMLDialogElement>();
const format = ref<'png'|'jpeg'>('png');
const fontRevision = ref(0);
const fontMessage = ref('');
function hasEdits() {
  return saved.pages.length!==pages.value.length || saved.pages.some((previous,i)=>{
    const next=pages.value[i]!;
    return previous.width!==next.width || previous.height!==next.height || previous.background!==next.background || previous.layers.length!==next.layers.length ||
      previous.layers.some((before,j)=>Object.entries({...before,...next.layers[j]}).some(([key])=>before[key as keyof Layer]!==next.layers[j]?.[key as keyof Layer]));
  });
}
function requestExit(){
  if(hasEdits())exitDialog.value?.showModal();else emit('close');
}
function downloadBlob(blob:Blob,name:string) {
  const url=URL.createObjectURL(blob);
  download(url,name);
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function save(){
  const draft=pages.value.length===1?currentPage.value:{version:2,pages:pages.value,activePage:pageIndex.value};
  downloadBlob(new Blob([JSON.stringify(draft)],{type:'application/json'}),'主视觉.design.json');
  saved=snapshot();
}
async function addImages(files: File[]) {
  if(!files.length || busy.value)return;
  const skipped:string[]=[];
  const accepted:Layer[]=[];
  busy.value=true;message.value='';
  try {
    for(const file of files){
      try {
        if(!/^image\/(?:png|jpeg|webp)$/.test(file.type) && !(!file.type && /\.(png|jpe?g|webp)$/i.test(file.name)))throw new Error('不支持的图像格式');
        accepted.push(await imageLayer(file,file.name));
      }catch{skipped.push(file.name);}
    }
    if(accepted.length){
      beginEdit();
      const start=layers.value.length;
      for(const [index,item] of accepted.entries()){
        const scale=Math.min(1,width.value/item.width,height.value/item.height);
        item.width*=scale;item.height*=scale;
        item.x=(width.value-item.width)/2+index*12;item.y=(height.value-item.height)/2+index*12;
        layers.value.push(item);
      }
      selectIndices(accepted.map((_,index)=>start+index));
    }
    if(skipped.length)message.value='以下图片无法读取，请检查格式和文件内容。'+skipped.join('、');
  } finally {busy.value=false;}
}
async function openFile(e:Event,draft=false){
  const input=e.target as HTMLInputElement, files=Array.from(input.files || []);
  input.value='';
  if(!files.length || busy.value)return;
  if(!draft){await addImages(files);return;}
  const file=files[0]!;
  if(hasEdits()){
    pendingDraft=file;
    openDraftDialog.value?.showModal();
  }else await loadDraft(file);
}
const openDraftDialog=ref<HTMLDialogElement>();
let pendingDraft: File | undefined;
function finishOpenDraft(open=false) {
  const file=pendingDraft;
  pendingDraft=undefined;
  openDraftDialog.value?.close();
  if(open && file)void loadDraft(file);
}
async function loadDraft(file:File){
  await guarded(async()=>{
    const data=JSON.parse(await file.text());
    const multi=data?.version===2;
    if(multi && (!Array.isArray(data.pages)||!data.pages.length))throw new Error('草稿缺少页面');
    const next:CanvasDraft[]=multi?data.pages.map(readDraft):[readDraft(data)];
    for(const item of next.flatMap(page=>page.layers)){
      if(!item.png)continue;
      const image=bitmaps.get(item.png) || await bitmap(item.png);
      const box=sourceBox(item,image);
      if(box.w<1 || box.h<1)throw new Error('裁剪范围超出原图');
    }
    past.value=[];future.value=[];
    pages.value=next;
    selectPage(multi && Number.isInteger(data.activePage) && data.activePage>=0 && data.activePage<next.length?data.activePage:0);
    selectLast();saved=snapshot();
  });
}
// 导出前等待可见文字所用的字体及中文回退字形，缺字库时给出处理方式。
async function ensureFonts() {
  const textLayers=layers.value.filter(item=>item.text && !item.hidden && item.opacity!==0);
  const families=new Set(textLayers.map(item=>item.font));
  await Promise.all([...families].map(loadFont));
  await Promise.all(textLayers.map(item=>document.fonts.load(font(item),item.text)));
}
let fontRequest=0;
function fontFailure() { return '部分字体未能加载。请重新选择字库，或在原浏览器打开使用本地字体的草稿。'; }
async function drawFonts(){
  const request=++fontRequest;
  try {
    await ensureFonts();
    if(request===fontRequest)fontMessage.value='';
  } catch {
    if(request===fontRequest)fontMessage.value=fontFailure();
  }
  if(request===fontRequest){fontRevision.value++;paint();}
}
watch(()=>layers.value.map(({font,size,text,bold,italic,hidden,opacity})=>[font,size,text,bold,italic,hidden,opacity===0]),drawFonts);
async function exportArtwork(){
  if(busy.value || !board.value)return;
  busy.value=true;message.value='';
  try {
    await ensureFonts();
    fontMessage.value='';
  } catch {
    fontMessage.value=fontFailure();busy.value=false;return;
  }
  try {
    const jpeg=format.value==='jpeg';
    // JPEG 需要不透明底色，单独绘制，避免把白底写入草稿或透明 PNG。
    const output=jpeg&&!background.value ? document.createElement('canvas') : board.value;
    if(output!==board.value){output.width=width.value;output.height=height.value;}
    paint(output,jpeg?(background.value||'#ffffff'):background.value);
    const blob=await new Promise<Blob|null>(resolve=>output.toBlob(resolve,jpeg?'image/jpeg':'image/png',.94));
    if(!blob)throw new Error('生成图片失败');
    const name=pages.value.length>1?'主视觉-第 '+(pageIndex.value+1)+' 页':'主视觉';
    downloadBlob(blob,name+(jpeg?'.jpg':'.png'));
  } catch {
    message.value='图片导出失败，请缩小画布尺寸后重试。';
  } finally {busy.value=false;}
}
function addText(){
  beginEdit();
  const unit=Math.min(1,width.value/600,height.value/400);
  layers.value.push({...layer('文字'),text:'活动标题',x:80*unit,y:80*unit,size:Math.max(1,Math.round(80*unit)),color:'#222936'});
  selectLast();
}
function setFont(value:string){
  if(!active.value || active.value.font===value)return;
  beginEdit();active.value.font=value;
}
function setBackground(value:string) {
  if(background.value===value)return;
  beginEdit();background.value=value;
}
function updateNumber(key:'x'|'y'|'angle'|'size'|'lineHeight'|'letterSpacing',event:Event,min=-Infinity,max=Infinity,fallback=0) {
  if(!active.value || active.value.locked)return;
  const input=event.target as HTMLInputElement,n=input.valueAsNumber;
  const value=Number.isFinite(n)?Math.min(max,Math.max(min,n)):active.value[key]??fallback;
  input.value=String(value);
  if(active.value[key]!==value){beginEdit();active.value[key]=value;}
}
const templateDialog=ref<HTMLDialogElement>(), shapeDialog=ref<HTMLDialogElement>();
function applyLayout(template:typeof layouts[number]) {
  const next=fromLayout(template);
  beginEdit();
  width.value=next.width;height.value=next.height;background.value=next.background;layers.value=next.layers;
  selectIndices([2]);setZoom(1);templateDialog.value?.close();
}
</script>
<template>
<dialog ref="dialog" aria-label="设计画布" @keydown="keydown" @cancel.self.prevent="requestExit">
<header>
  <button class="icon-btn" aria-label="返回" title="返回" :disabled="busy" @click="requestExit"><Icon :icon="back" width="17" aria-hidden="true" /></button>
  <strong class="brand"><i><Icon :icon="boardIcon" width="19" aria-hidden="true" /></i>设计画布</strong>
  <div class="history">
    <button class="icon-btn" aria-label="撤销" title="撤销" :disabled="busy || !past.length" @click="travel()"><Icon :icon="undo" width="17" aria-hidden="true" /></button>
    <button class="icon-btn" aria-label="重做" title="重做" :disabled="busy || !future.length" @click="travel(true)"><Icon :icon="redo" width="17" aria-hidden="true" /></button>
  </div>
  <div class="file-actions">
    <label tabindex="0" @keydown.enter.prevent="($event.currentTarget as HTMLElement).querySelector('input')?.click()" @keydown.space.prevent="($event.currentTarget as HTMLElement).querySelector('input')?.click()">打开草稿<input type="file" :disabled="busy" @cancel.stop accept=".json" @change="openFile($event,true)"></label>
    <button :disabled="busy" @click="save">保存草稿</button>
    <select v-model="format" aria-label="导出格式" :disabled="busy"><option value="png">PNG</option><option value="jpeg">JPG</option></select>
    <button class="export" :disabled="busy" @click="exportArtwork"><Icon :icon="downloadIcon" width="16" aria-hidden="true" />导出 {{ format==='png'?'PNG':'JPG' }}</button>
  </div>
</header>
<main>
  <aside :inert="busy">
    <h2>添加素材</h2>
    <div class="tool-grid">
      <label tabindex="0" @keydown.enter.prevent="($event.currentTarget as HTMLElement).querySelector('input')?.click()" @keydown.space.prevent="($event.currentTarget as HTMLElement).querySelector('input')?.click()">
        <Icon :icon="upload" width="20" aria-hidden="true" />上传素材<input type="file" multiple @cancel.stop accept="image/png,image/jpeg,image/webp" @change="openFile($event)">
      </label>
      <button @click="addText"><Icon :icon="typeIcon" width="20" aria-hidden="true" />添加文字</button>
      <button @click="addShape('rect')"><Icon :icon="rect" width="20" aria-hidden="true" />矩形</button>
      <button @click="addShape('ellipse')"><Icon :icon="ellipse" width="20" aria-hidden="true" />椭圆</button>
      <button class="extra-tool" @click="shapeDialog?.showModal()">更多形状</button>
      <button class="extra-tool" @click="templateDialog?.showModal()">版式模板</button>
    </div>
    <button v-if="source && !source.psd" class="split" @click="emit('split',source)">拆出原图元素</button>
    <div class="layer-head"><h2><Icon :icon="stack" width="17" aria-hidden="true" />图层</h2><span>{{ layers.length }}</span></div>
    <button v-if="layers.length" class="layer-multi" :aria-pressed="multiMode" title="也可按住 Shift 选取多个图层" @click="multiMode=!multiMode">多选</button>
    <div class="layer-list">
      <button v-for="(item,i) in [...layers].reverse()" :key="layers.length-1-i"
        :class="{chosen:selected.includes(layers.length-1-i),muted:item.hidden}"
        :aria-pressed="selected.includes(layers.length-1-i)"
        @click="selectIndices([layers.length-1-i],$event.shiftKey || multiMode)">
        <i><Icon :icon="item.png ? photo : item.shape === 'ellipse' ? ellipse : item.shape ? rect : typeIcon" width="15" aria-hidden="true" /></i>
        <span>{{ item.name }}</span>
        <Icon v-if="item.group" :icon="stack" width="13" aria-label="已编组" />
        <Icon v-if="item.locked" :icon="lockIcon" width="13" aria-label="已锁定" />
      </button>
    </div>
  </aside>

  <section aria-label="画布工作区">
    <p v-if="message || fontMessage || busy" class="canvas-status" role="status">{{ message || fontMessage || '正在处理画布…' }}</p>
    <div ref="stage" class="stage" :inert="busy" @dragover.prevent @drop.prevent="addImages(Array.from($event.dataTransfer?.files || []))">
      <!-- 外层处理滚动，内层与画布共享中心，参考线和选框随缩放与滚动同步。 -->
      <div class="desk" :style="{ width:'max(100%, '+(display.w+display.padding*2)+'px)', height:'max(100%, '+(display.h+display.padding*2)+'px)' }">
        <canvas ref="board" tabindex="0" aria-label="绘图区域" :width="width" :height="height" :style="{ width:display.w+'px',height:display.h+'px' }"
          @pointerdown="start" @pointermove="move" @pointerup="endDrag" @pointercancel="endDrag" @lostpointercapture="endDrag" />
        <i v-if="guides.x!==undefined" class="snap-line vertical" :style="{left:'calc(50% + '+(guides.x/width-.5)*display.w+'px)'}"></i>
        <i v-if="guides.y!==undefined" class="snap-line horizontal" :style="{top:'calc(50% + '+(guides.y/height-.5)*display.h+'px)'}"></i>
        <div v-if="marqueeStyle" class="marquee selection" :style="marqueeStyle"></div>
        <div v-for="(box,i) in selection" :key="i" class="selection" :style="box">
          <button v-if="active && !active.locked" class="handle" aria-label="拖动等比缩放" @pointerdown="beginResize" @pointermove="scaleSelection" @pointerup="resize=undefined" @pointercancel="resize=undefined" @lostpointercapture="resize=undefined"></button>
        </div>
      </div>
    </div>
    <div class="page-strip" :inert="busy" aria-label="画布页面">
      <label>页面<select aria-label="页面" :value="pageIndex" @change="selectPage(Number(($event.target as HTMLSelectElement).value))">
        <option v-for="(_,i) in pages" :key="i" :value="i">第 {{ i+1 }} 页 / 共 {{ pages.length }} 页</option>
      </select></label>
      <button class="snap-toggle" @click="insertPage()">新增页面</button>
      <button class="snap-toggle" @click="insertPage(true)">复制页面</button>
      <details class="page-actions" v-if="pages.length>1">
        <summary>页面操作</summary>
        <div>
          <button :disabled="pageIndex===0" @click="reorderPage(-1)">前移页面</button>
          <button :disabled="pageIndex===pages.length-1" @click="reorderPage(1)">后移页面</button>
          <button class="remove" @click="removePage">删除当前页</button>
        </div>
      </details>
    </div>
    <footer :inert="busy">
      <button class="snap-toggle" :aria-pressed="snapping" title="拖动时按住 Alt 可临时关闭" @click="snapping=!snapping">吸附 {{ snapping?'开':'关' }}</button>
      <div class="zoom-controls">
        <button class="snap-toggle" aria-label="缩小画布" :disabled="zoom<=.25" @click="setZoom(zoom-.25)">−</button>
        <button class="snap-toggle" aria-label="适应工作区" title="适应工作区" @click="setZoom(1)">{{ zoom===1?'适应':Math.round(zoom*100)+'%' }}</button>
        <button class="snap-toggle" aria-label="放大画布" :disabled="zoom>=4" @click="setZoom(zoom+.25)">+</button>
      </div>
      <button class="snap-toggle" aria-label="修改画布尺寸" @click="openDimensions">{{ width }} × {{ height }} px</button>
    </footer>
  </section>

  <nav class="inspector" aria-label="设计属性" :inert="busy">
    <template v-if="active">
      <h2>对象属性</h2>
      <label>名称<input v-model="active.name" @focus="beginEdit"></label>
      <div class="control-grid">
        <button @click="beginEdit();active.locked=!active.locked">{{ active.locked?'解锁':'锁定' }}</button>
        <button @click="beginEdit();active.hidden=!active.hidden">{{ active.hidden?'显示':'隐藏' }}</button>
      </div>
      <fieldset :disabled="active.locked">
        <legend>{{ active.png ? '图片' : active.shape ? '形状' : '文字排版' }}</legend>
        <template v-if="!active.png && !active.shape">
          <textarea v-model="active.text" aria-label="文字内容" @focus="beginEdit"></textarea>
          <div class="control-grid text-measures">
            <label>字号<input :value="active.size" type="number" min="1" :max="4096" aria-label="字号" @change="updateNumber('size',$event,1,4096,80)"></label>
            <label>行距<input :value="active.lineHeight ?? 1.2" type="number" step=".1" min=".5" max="5" @change="updateNumber('lineHeight',$event,.5,5,1.2)"></label>
            <label>字间距<input :value="active.letterSpacing ?? 0" type="number" step="1" min="-40" max="200" @change="updateNumber('letterSpacing',$event,-40,200)"></label>
          </div>
          <div class="control-grid typography">
            <button :aria-pressed="!!active.bold" @click="beginEdit();active.bold=!active.bold">粗体</button>
            <button :aria-pressed="!!active.italic" @click="beginEdit();active.italic=!active.italic">斜体</button>
            <button :aria-pressed="!!active.underline" @click="beginEdit();active.underline=!active.underline">下划线</button>
          </div>
          <CanvasFontPicker :model-value="active.font" :preview="active.text || ''" @change="setFont" />
          <label>对齐<select :value="active.align || 'left'" aria-label="段落对齐" @change="beginEdit();active.align=($event.target as HTMLSelectElement).value as Layer['align']"><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></label>
          <label>字色<input v-model="active.color" @focus="beginEdit" type="color" aria-label="字色"></label>
          <label>文字效果<select :value="active.effect || ''" @change="beginEdit();active.effect=(($event.target as HTMLSelectElement).value || undefined) as Layer['effect']">
            <option value="">无</option><option value="shadow">阴影</option><option value="outline">描边</option>
          </select></label>
          <label v-if="active.effect">效果颜色<input type="color" :value="active.effectColor || '#262d3d'" @focus="beginEdit" @input="active.effectColor=($event.target as HTMLInputElement).value"></label>
        </template>
        <template v-else>
          <label>宽 <input :value="Math.round(active.width)" @change="resizeField('width',$event)" type="number" min="1"></label>
          <label>高 <input :value="Math.round(active.height)" @change="resizeField('height',$event)" type="number" min="1"></label>
          <button :aria-pressed="active.ratioLocked!==false" @click="beginEdit();active.ratioLocked=active.ratioLocked===false">锁定宽高比</button>
          <details v-if="active.png"><summary>裁剪边缘</summary><label v-for="(title,edge) in edges" :key="edge">{{ title }} px<input type="number" min="0" :value="active.crop?.[edge] || 0" @change="setCrop(edge,$event)"></label><button :disabled="!active.crop" @click="setCrop()">还原裁剪</button></details>
          <label v-if="active.shape">填充<input type="color" v-model="active.color" @focus="beginEdit"></label>
        </template>
        <h3>变换</h3>
        <label>横坐标 X<input type="number" :value="active.x" @change="updateNumber('x',$event)"></label>
        <label>纵坐标 Y<input type="number" :value="active.y" @change="updateNumber('y',$event)"></label>
        <label>旋转 °<input type="number" :value="active.angle ?? 0" @change="updateNumber('angle',$event)"></label>
        <label>不透明度<input type="range" min="0" max="100" :value="active.opacity ?? 100" @focus="beginEdit" @input="active.opacity=Number(($event.target as HTMLInputElement).value)"></label>
        <button @click="beginEdit();active.flip=!active.flip">水平翻转</button>
        <button v-if="active.png" @click="download(active.png,/\.(png|jpe?g|webp)$/i.test(active.name)?active.name:active.name+(active.png.startsWith('data:image/jpeg')?'.jpg':active.png.startsWith('data:image/webp')?'.webp':'.png'))">下载素材</button>
        <div class="control-grid">
          <button :disabled="selected[0]===layers.length-1" @click="moveLayer(1)">上移一层</button>
          <button :disabled="selected[0]===0" @click="moveLayer(-1)">下移一层</button>
          <button :disabled="selected[0]===layers.length-1" @click="moveLayer(layers.length)">置于顶层</button>
          <button :disabled="selected[0]===0" @click="moveLayer(-layers.length)">置于底层</button>
        </div>
        <button class="remove" @click="removeLayer">移除图层</button>
      </fieldset>
      <button @click="duplicate">复制图层</button>
      <button v-if="commonGroup" @click="ungroup">取消编组</button>
    </template>
    <template v-else-if="selected.length>1">
      <h2>{{ selected.length }} 个图层已选中</h2>
      <div class="control-grid">
        <button v-if="commonGroup" @click="ungroup">取消编组</button>
        <button v-else :disabled="!canGroup" @click="groupSelection">编组</button>
        <button @click="duplicate">复制所选</button>
        <button class="remove" :disabled="selectedLayers.every(item=>item.locked)" @click="removeLayer">移除所选</button>
      </div>
    </template>
    <fieldset v-if="selected.length" class="align-panel" :disabled="!movable.length">
      <legend>{{ selected.length===1?'对齐到画布':'对齐所选对象' }}</legend>
      <div class="control-grid alignment">
        <button @click="alignObjects('x',0)">靠左</button><button @click="alignObjects('x',1)">水平居中</button><button @click="alignObjects('x',2)">靠右</button>
        <button @click="alignObjects('y',0)">靠上</button><button @click="alignObjects('y',1)">垂直居中</button><button @click="alignObjects('y',2)">靠下</button>
      </div>
      <div v-if="movable.length>2" class="control-grid"><button @click="distribute('x')">水平等距</button><button @click="distribute('y')">垂直等距</button></div>
    </fieldset>
    <fieldset>
      <legend>纸面</legend>
      <label>背景色<input type="color" :value="background || '#ffffff'" @change="setBackground(($event.target as HTMLInputElement).value)"></label>
      <button :disabled="!background" @click="setBackground('')">清除背景色</button>
    </fieldset>
  </nav>
</main>

<dialog ref="shapeDialog" class="dimensions" aria-label="添加形状" @keydown.stop @cancel.stop>
  <h2>添加形状</h2>
  <div class="shape-options">
    <button v-for="(title,kind) in shapes" :key="kind" @click="addShape(kind);shapeDialog?.close()">{{ title }}</button>
  </div>
  <div class="actions"><button @click="shapeDialog?.close()">关闭</button></div>
</dialog>
<dialog ref="templateDialog" class="dimensions templates" aria-label="选择版式模板" @keydown.stop @cancel.stop>
  <h2>版式模板</h2>
  <p v-if="layers.length || background">套用模板会替换当前画布，可以撤销。</p>
  <div class="template-grid">
    <button v-for="template in layouts" :key="template.id" @click="applyLayout(template)">
      <span class="template-thumb" :style="{background:template.background,color:template.ink,'--template-accent':template.accent}"><b>{{ template.title }}</b><i>{{ template.subtitle }}</i></span>
      <span class="template-title">{{ template.name }}</span><small>{{ template.format }}</small>
    </button>
  </div>
  <div class="actions"><button @click="templateDialog?.close()">关闭</button></div>
</dialog>
<dialog ref="openDraftDialog" class="dimensions" aria-label="打开其他草稿" @cancel.prevent.stop="finishOpenDraft()" @keydown.stop>
  <h2>打开其他草稿？</h2><p>当前草稿有未保存的修改。</p>
  <div class="actions"><button @click="finishOpenDraft()">取消</button><button @click="finishOpenDraft(true)">直接打开</button><button @click="save();finishOpenDraft(true)">保存并打开</button></div>
</dialog>
<dialog ref="exitDialog" class="dimensions" aria-label="保存草稿后退出" @cancel.stop @keydown.stop>
  <h2>退出前保存草稿？</h2><p>画布有未保存的修改。</p>
  <div class="actions"><button @click="exitDialog?.close()">继续编辑</button><button @click="emit('close')">放弃修改</button><button @click="save();emit('close')">保存并退出</button></div>
</dialog>
<dialog ref="sizeDialog" class="dimensions" aria-label="画布尺寸" @keydown.stop @cancel.stop>
  <form @submit.prevent="applyDimensions">
    <h2>画布尺寸</h2>
    <div class="presets"><button type="button" @click="draftWidth=1920;draftHeight=1080">横屏 16:9</button><button type="button" @click="draftWidth=1080;draftHeight=1920">竖屏 9:16</button><button type="button" @click="draftWidth=1080;draftHeight=1080">方形</button></div>
    <label>宽度（px）<input v-model.number="draftWidth" type="number" required min="1" max="16384"></label>
    <label>高度（px）<input v-model.number="draftHeight" type="number" required min="1" max="16384"></label>
    <p>图层大小和位置保留，画布外的部分不会导出。</p><p v-if="sizeError" role="alert">{{ sizeError }}</p>
    <div class="actions"><button type="button" @click="sizeDialog?.close()">取消</button><button type="submit">应用尺寸</button></div>
  </form>
</dialog>
</dialog>
</template>
<style scoped>
/* 编辑区统一控件高度与文字基线；标签列和输入列分别对齐，图标不参与文字换行。 */
dialog{--line:#e3e6ea;--ink:#222936;--accent:#405bd2;position:fixed;inset:0;margin:0;padding:0;width:100vw;height:100dvh;max-width:none;max-height:none;border:0;color:var(--ink);background:white;font:14px/1.45 "Noto Sans SC","Microsoft YaHei",sans-serif}
dialog[open]{display:flex;flex-direction:column}dialog *{box-sizing:border-box}button,label:has(input[type=file]),input,textarea,select{font:inherit;color:inherit}button,label:has(input[type=file]){display:inline-flex;align-items:center;justify-content:center;gap:8px;height:34px;padding:0 12px;border:1px solid var(--line);background:white;border-radius:7px;line-height:1;white-space:nowrap;cursor:pointer}button:disabled{opacity:.38;cursor:default}button:hover:not(:disabled),label:has(input[type=file]):hover{background:#f2f4fa}button:focus-visible,label:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #637fed;outline-offset:2px}input[type=file]{display:none}svg{flex:none}
header{min-height:60px;display:flex;align-items:center;gap:14px;padding:10px 20px;border-bottom:1px solid var(--line);background:white}.icon-btn{height:32px;width:32px;padding:0;border:0}.brand,.history,.file-actions,.brand i{display:flex;align-items:center}.brand{font-size:16px;gap:9px;letter-spacing:.02em}.brand i{color:white;background:#343e77;border-radius:8px;width:30px;height:30px;justify-content:center}.history{gap:2px;border-left:1px solid var(--line);padding-left:12px}.file-actions{margin-left:auto;gap:8px}.file-actions label{border-color:transparent}.file-actions .export{background:var(--accent);border-color:var(--accent);color:white}.file-actions .export:hover{background:#324ab7}
main{display:flex;flex:1;min-height:0}aside,.inspector{flex:none;background:white;overflow:auto;padding:20px 16px}aside{width:212px;border-right:1px solid var(--line)}h2,h3,legend{font-size:13px;font-weight:650;margin:0}h2{display:flex;align-items:center;gap:7px}.tool-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:14px}.tool-grid>*{height:57px!important;display:flex;flex-direction:column;gap:6px!important;font-size:12px!important;background:#f7f8fa!important;border:1px solid transparent!important}.tool-grid svg{color:#495366}.tool-grid>*:hover{border-color:#cbd4ea!important}.split{margin-top:9px;width:100%}.layer-head{display:flex;align-items:center;justify-content:space-between;border-top:1px solid var(--line);margin:22px -16px 6px;padding:16px 16px 4px}.layer-head span,footer{font-size:12px;color:#677084}.layer-list{display:grid;gap:3px}.layer-list button{justify-content:flex-start;width:100%;height:38px;padding:0 8px;border-color:transparent;text-align:left}.layer-list i{display:grid;place-items:center;width:24px;height:24px;background:#f2f3f6;border-radius:5px}.layer-list span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}.layer-list .chosen{background:#edf0ff;color:#374daa}.layer-list .muted{opacity:.55}
section{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column}.stage{position:relative;flex:1;min-height:0;display:grid;place-items:center;padding:4%;overflow:hidden;background-color:#eceef2;background-image:radial-gradient(#cbd0da .75px,transparent .75px);background-size:12px 12px}canvas{display:block;max-width:100%;max-height:100%;background:white;box-shadow:0 8px 22px #202c421c;touch-action:none}.selection{position:absolute;border:1.5px solid #6483ff;pointer-events:none}.handle{position:absolute;right:-6px;bottom:-6px;width:12px;height:12px;padding:0;border:2px solid #506de0;border-radius:3px;pointer-events:auto;touch-action:none;cursor:nwse-resize}footer{display:flex;align-items:center;justify-content:space-between;padding:0 16px;height:34px;border-top:1px solid var(--line);font-variant-numeric:tabular-nums}
.inspector{width:250px;display:flex;flex-direction:column;gap:12px;border-left:1px solid var(--line)}.inspector h2{margin-bottom:3px}.inspector label{display:grid;grid-template-columns:60px minmax(0,1fr);align-items:center;min-height:32px;color:#596274;font-size:13px}.inspector input,.inspector select,.inspector textarea{margin:0;width:100%;min-width:0;height:32px;border:1px solid var(--line);border-radius:6px;background:#f8f9fb;padding:4px 8px;color:var(--ink)}.inspector input[type=color]{padding:3px}.inspector input[type=range]{padding:0;accent-color:var(--accent)}.inspector textarea{min-height:55px;resize:vertical}.inspector fieldset{display:grid;gap:9px;min-width:0;margin:2px 0 0;padding:12px 0 0;border:0;border-top:1px solid var(--line)}legend{padding:0 9px 0 0}.inspector h3{border-top:1px solid var(--line);margin-top:4px;padding-top:12px}.inspector .control-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.inspector button{font-size:13px}.inspector [aria-pressed=true]{color:var(--accent);border-color:#c5cef9;background:#eff2ff}.remove{color:#9b3543}
@media(max-width:780px){header{min-height:48px;gap:4px;padding:7px 8px;flex-wrap:wrap}.brand{font-size:14px}.history{padding-left:4px}.file-actions{gap:3px}.file-actions>*{padding:0 7px;font-size:12px}main{flex-direction:column}aside{width:100%;padding:8px;display:flex;align-items:center;gap:8px;overflow:auto;border-right:0;border-bottom:1px solid var(--line)}aside h2,.layer-head{display:none}.tool-grid,.layer-list{display:flex;gap:4px;margin:0}.tool-grid>*{height:34px!important;flex-direction:row;padding:0 7px}.tool-grid svg{width:14px}.layer-list button{width:auto}.split{margin:0;width:auto;order:1}.stage{padding:12px}footer{height:25px}.inspector{width:100%;max-height:34dvh;padding:12px 16px;border-top:1px solid var(--line);border-left:0}.inspector label{grid-template-columns:76px minmax(0,1fr)}.inspector>*{flex:none}}
details{border-block:1px solid var(--line);padding-block:8px}summary{cursor:pointer;font-size:13px;font-weight:600}details[open]>label{margin-top:8px}details>button{width:100%;margin-top:8px}
.snap-line{position:absolute;pointer-events:none;background:#bc36a3}.snap-line.vertical{top:0;bottom:0;width:1px}.snap-line.horizontal{left:0;right:0;height:1px}.snap-toggle{height:23px;font-size:12px;padding:0 7px}.snap-toggle[aria-pressed=true]{color:#374daa;background:#eff2ff}
.dimensions{inset:0;margin:auto;width:min(360px,94vw);height:fit-content;padding:20px;border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 54px #1b254733}.dimensions::backdrop{background:#17233c55}.dimensions form{display:grid;gap:12px}.dimensions label,.dimensions .actions,.dimensions .presets{display:flex;align-items:center;justify-content:space-between;gap:6px}.dimensions input{width:65%;height:34px;padding:5px;border:1px solid var(--line);border-radius:6px}.dimensions p{margin:0;color:#586377;font-size:12px}.dimensions .actions{justify-content:flex-end}.dimensions button[type=submit]{background:var(--accent);color:white}

/* 放大后可滚动画面；窄屏把素材和属性留在上下两侧，工作区独立缩放。 */
.stage{display:block;padding:0;overflow:auto;min-height:80px}
.desk{position:relative;display:grid;place-items:center}
canvas{max-width:none;max-height:none;outline:none}
canvas:focus-visible{outline:2px solid var(--accent)}
.marquee{background:#6483ff27}
footer{flex:none;gap:4px;height:36px}
.canvas-status{margin:0;padding:7px 12px;background:#fff6d9;color:#65471c;font-size:13px}
.zoom-controls{display:flex;gap:3px}
.page-strip{flex:none;position:relative;display:flex;align-items:center;gap:5px;min-height:32px;padding:4px 8px;border-top:1px solid var(--line);font-size:12px}
.page-strip label{display:flex;align-items:center;gap:4px;white-space:nowrap}
.page-strip select{height:23px;border:1px solid var(--line);border-radius:5px;background:white}
.page-actions{margin-left:auto;border:0;padding:0;position:relative}
.page-actions summary{font-size:12px;white-space:nowrap}
.page-actions>div{position:absolute;z-index:2;bottom:19px;right:0;display:grid;gap:4px;padding:5px;background:white;border:1px solid var(--line);border-radius:6px;box-shadow:0 4px 16px #202c4222}
.page-actions button{height:28px;font-size:12px}
.file-actions select{height:34px;border:1px solid var(--line);border-radius:7px;padding:0 4px;background:white}
.layer-multi{height:29px;margin:0 0 6px}
.layer-multi[aria-pressed=true]{color:#374daa;background:#eff2ff;border-color:#c5cef9}
.tool-grid>.extra-tool{height:36px!important}
.inspector .typography,.inspector .text-measures,.inspector .alignment{grid-template-columns:repeat(3,minmax(0,1fr))}
.inspector .text-measures label{display:grid;grid-template-columns:1fr;gap:3px;font-size:12px}
.inspector .alignment button{font-size:12px;padding:0 4px}
.dimensions{gap:12px}
.shape-options,.template-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.templates{width:min(550px,94vw);max-height:92dvh;overflow:auto}
.template-grid>button{height:auto;padding:0 0 7px;overflow:hidden;display:grid;justify-content:stretch;text-align:left;gap:5px}
.template-thumb{min-width:0;position:relative;display:grid;align-content:center;justify-items:start;min-height:84px;padding:8px 12px;overflow:hidden}
.template-thumb:before{content:'';position:absolute;right:-12px;top:0;width:55%;aspect-ratio:1;background:var(--template-accent);opacity:.38;border-radius:100%;pointer-events:none}
.template-thumb b,.template-thumb i{z-index:1}
.template-thumb b{border-top:3px solid var(--template-accent);padding-top:7px;font-size:16px}
.template-thumb i{font-style:normal;font-size:11px;margin-top:4px}
.template-title,.template-grid small{padding-inline:8px}
.template-grid small{color:#596274}
@media(max-width:780px){
  .stage{padding:0}
  footer{padding:0 8px;height:33px}
  .inspector{max-height:36dvh}
  .layer-multi{margin:0}
}
@media(max-width:480px){
  header .file-actions{flex:1 0 100%;justify-content:flex-end}
  .file-actions select{font-size:12px}
  .file-actions .export{gap:4px}
}
</style>