<script setup lang="ts">
// 建模与摆放采用相同滚轮步幅和倍率限制，避免切换页面后手感突变。
import { clampViewScale, wheelZoomFactor } from "../../venue/navigation";
import { useVenueProgress } from '../../venue/progress';
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { calibrateBlueprint, distance, maxOutlinePoints, maxPlanWalls, outlineEdges, projectOnWall, validOutline, type PlanPoint, type VenueGeometry } from "../../venue/blueprint";
import { scaleRecognizedBlueprint, type BlueprintRecognition } from "../../venue/blueprint-recognition";
import { blueprintColumns, resolveBlueprintScale, type ModelBlueprint } from "../../venue/blueprint-model";
import { copyDocument, isStructure, round, type VenueDocument, type VenueObject } from "../../venue/layout";
import { segmentInside,buildingDistances,moveWall,placeOpening,editBuildingItem,reshapeBuilding } from '../../venue/building';
import { mountOpening } from '../../venue/structure';
import { createObject } from '../../venue/layout';
import { ApiError } from "../../api/http";
import type { ModelDraft } from '../../venue/model-draft';

// 本机识别不传原图；仅在用户选择 DeepSeek 时提交当前预览，确认后才把米制几何写入编辑文档。
const progress=useVenueProgress();
const props = defineProps<{
  manual?:boolean;document?:VenueDocument;manualPlacement?:Partial<VenueObject>;referenceEdge?:number;selectedId?:string;
  room: VenueDocument["room"]; hasObjects: boolean; disabled: boolean;
  recognizeWithDeepSeek?: (drawing:Blob,signal:AbortSignal) => Promise<ModelBlueprint>;
  deepSeekMessage?: string;
  controlsTarget?: HTMLElement;
  wallControlsTarget?:HTMLElement;
  embedded?:boolean;
  objects?:VenueObject[];
  placing?:VenueObject;
  restore?:ModelDraft;
  saveDrawing?:(image:Blob)=>Promise<{id:string}>;
  loadDrawing?:(id:string)=>Promise<{url:string}>;
}>();
const emit = defineEmits<{ edit:[document:VenueDocument];manualPreview:[document?:VenueDocument];manualPick:[point:PlanPoint,wall?:number];reference:[offset:PlanPoint,scale?:number]; needPlan:[]; apply: [room: VenueDocument["room"], columns?:VenueObject[]]; preview: [room?: VenueDocument["room"],columns?:VenueObject[]];ready:[value:boolean];wall:[index:number|undefined];select:[ids:string[]];place:[x:number,y:number];draft:[value:ModelDraft] }>();
// 只显示当前步骤需要的动作；识别出的闭合线必须经过员工确认，尺寸文字不等于已校准几何。
const modelSteps=['确认轮廓','校准尺寸','校对结构'];
const modelStep=ref(props.room.geometry&&!props.room.estimated?2:0),completedStep=ref(modelStep.value);
function goStep(index:number){modelStep.value=index;if(index===1&&image.value){fit();useTool('scale');}else useTool(index===0?'outline':'inspect');nodesVisible.value=false;}
function nextModelStep(){completedStep.value=Math.max(completedStep.value,modelStep.value+1);goStep(modelStep.value+1);}
type Tool = "scale" | "outline" | "wall" | "opening" | "erase" | "inspect";
const tools = { inspect:'选择墙与构件',outline:"描场地轮廓", wall:"画墙段", opening:"留门洞", erase:"移除墙段" } as const;
const hints = {
  inspect:'点击墙段可输入长度与墙厚，点击固定构件可修改尺寸。',
  scale:"在图纸上点击一段已知长度的两端，再填写实际距离。",
  outline:"沿地面边界依次点击各个拐点，完成后自动生成外围墙。重描轮廓会重建墙段。",
  wall:"点击墙段的起点和终点。墙高取底图中的层高。",
  opening:"沿同一段墙点击门洞两侧，保留门洞两边的墙。",
  erase:"点击要移除的墙段。"
};
const svg = ref<SVGSVGElement>(), tool = ref<Tool>(props.room.geometry&&!props.room.estimated?"inspect":"outline"), draft = ref<PlanPoint[]>([]);
const pickedWall=ref<number>(),wallLength=ref(0),wallThickness=ref(.2);
/** 选中墙后直接按米输入，几何仍由原有应用与撤销流程保存，不建立另一套建筑数据。 */
function updateWall(){
  if(pickedWall.value===undefined||!geometry.value)return;
  if(!Number.isFinite(wallLength.value)||wallLength.value<.05||!Number.isFinite(wallThickness.value)||wallThickness.value<.02||wallThickness.value>2){error.value='请填写有效的墙长和墙厚。';return;}
  const next=copyDocument(geometry.value),wall=next.walls[pickedWall.value]!;const ratio=wallLength.value/distance(wall.start,wall.end);
  wall.end={x:round(wall.start.x+(wall.end.x-wall.start.x)*ratio),y:round(wall.start.y+(wall.end.y-wall.start.y)*ratio)};wall.thickness=wallThickness.value;
  if(wall.end.x<0||wall.end.y<0||wall.end.x>bounds.value.width||wall.end.y>bounds.value.length){error.value='墙段不能超出场地范围。';return;}
  apply(next);
}
const actual = ref<number>(), thickness = ref(.2), openingWall = ref<number>();
const reading = ref(false), error = ref(""), zoom = ref(1), anchor = ref<PlanPoint>();
const image = ref<{ url: string; name: string; width: number; length: number }>();
const drawingId=ref<string>();
const scaled = ref<{ width: number; length: number }>();
const recognition = shallowRef<BlueprintRecognition>();
const drawingBlob = shallowRef<Blob>();
const deepSeekWorking = ref(false), deepSeekDraft = ref(false), modelRequestId = ref("");
// 识别依据保留在当前草稿中，用户确认前不修改方案、家具或共享底图。
const modelResult = shallowRef<ModelBlueprint>();
const reviewOpen=ref(false),selectedUncertain=ref<number>();
// 柱子复用正式物品契约，坐标和层高跟随同一比例，应用前仅在三维草稿中预览。
const columns=computed(()=>modelResult.value && scaled.value ? blueprintColumns(modelResult.value,scaled.value.width,scaled.value.length,modelResult.value.height?.metres??props.room.height):[]);
const scaleSource = ref<"model" | "manual">();
const scaleReview = computed(() => modelResult.value && image.value
  ? resolveBlueprintScale(modelResult.value.dimensions, image.value.width, image.value.length) : undefined);
let modelRequest:AbortController|undefined;
const pending = ref(false), verifiedScale = ref(false),nodesVisible=ref(false);
// 最后一步直接校对构件并使用工作台唯一的保存按钮，取消重复的“确认模型”子步骤。
watch(()=>modelStep.value===2&&!pending.value&&!!props.room.geometry&&!props.room.estimated,value=>emit('ready',value),{immediate:true});
watch(()=>({image:image.value&&drawingId.value?{id:drawingId.value,name:image.value.name,width:image.value.width,length:image.value.length}:undefined,scaled:scaled.value,recognition:recognition.value,modelResult:modelResult.value,draft:draft.value,tool:tool.value,actual:actual.value,thickness:thickness.value,step:modelStep.value,completed:completedStep.value,pending:pending.value,verified:verifiedScale.value,deepSeek:deepSeekDraft.value,source:scaleSource.value}),value=>{if(!reading.value)emit('draft',value);},{deep:true});
watch(()=>props.restore,async value=>{
  if(!value)return;
  reading.value=true;error.value='';
  try{
    if(value.image&&props.loadDrawing){
      const asset=await props.loadDrawing(value.image.id);if(disposed)return;
      if(image.value)URL.revokeObjectURL(image.value.url);
      drawingBlob.value=await (await fetch(asset.url)).blob();drawingId.value=value.image.id;
      image.value={...value.image,url:URL.createObjectURL(drawingBlob.value)};
    }
    scaled.value=value.scaled;recognition.value=value.recognition;modelResult.value=value.modelResult;
    draft.value=value.draft;tool.value=value.tool;actual.value=value.actual;thickness.value=value.thickness;
    modelStep.value=Math.min(2,value.step);completedStep.value=Math.min(2,value.completed);pending.value=value.pending;
    verifiedScale.value=value.verified;deepSeekDraft.value=value.deepSeek;scaleSource.value=value.source;fit();
  }catch{error.value='图纸草稿未完整恢复，请重试恢复；正式底图未改变。';}
  finally{reading.value=false;}
},{immediate:true});
const workingGeometry=shallowRef<VenueGeometry>();
let nodeDrag:{kind:"outline"|"start"|"end";index:number;base:VenueGeometry;origin:PlanPoint}|undefined;
let disposed = false;
const awaitingScale = computed(() => Boolean(image.value && tool.value === "scale"));
const previewRoom = computed(() => {
  if(workingGeometry.value)return modelRoom(workingGeometry.value,bounds.value);
  if (!pending.value || !recognition.value || !scaled.value) return;
  const geometry = scaleRecognizedBlueprint(recognition.value, scaled.value.width, scaled.value.length);
  if (geometry) return modelRoom(geometry, scaled.value);
});
watch([previewRoom,columns],([room,items])=>emit("preview",room,room && modelResult.value?items:undefined));
const bounds = computed(() => {
  if (awaitingScale.value) return image.value!;
  if (scaled.value && !props.hasObjects && !props.room.geometry) return scaled.value;
  return {
    width: Math.max(props.room.width, scaled.value?.width ?? 0),
    length: Math.max(props.room.length, scaled.value?.length ?? 0)
  };
});
const interactionFrame=ref<{x:number;y:number;w:number;h:number}>();
const frame = computed(() => {
  if(interactionFrame.value)return interactionFrame.value;
  const {width, length} = bounds.value;
  const margin = Math.max(width, length) * .04;
  const center = anchor.value ?? {x:width / 2,y:length / 2};
  const w = (width + margin * 2) / zoom.value, h = (length + margin * 2) / zoom.value;
  return {x:center.x-w/2,y:center.y-h/2,w,h};
});
const viewBox = computed(() => Object.values(frame.value).join(" "));
// 米制坐标中的文字保持约11像素，缩放或切换分栏后仍可读。
const canvasSize=ref({width:500,height:600});let canvasObserver:ResizeObserver|undefined;
onMounted(()=>{if(svg.value){canvasObserver=new ResizeObserver(([entry])=>{if(entry)canvasSize.value={width:entry.contentRect.width,height:entry.contentRect.height};});canvasObserver.observe(svg.value);}});
onBeforeUnmount(()=>canvasObserver?.disconnect());
const screenUnit=computed(()=>Math.max(frame.value.w/Math.max(1,canvasSize.value.width),frame.value.h/Math.max(1,canvasSize.value.height)));
const marker = computed(() => Math.max(frame.value.w,frame.value.h) * .006);
const points = (values: PlanPoint[]) => values.map(p => `${p.x},${p.y}`).join(" ");
const manualWorking=shallowRef<VenueDocument>();
const geometry = computed(() => manualWorking.value?.room.geometry??(awaitingScale.value ? undefined : previewRoom.value?.geometry ?? props.room.geometry));
const imageSize = computed(() => awaitingScale.value ? image.value : scaled.value ?? image.value);

function useTool(next: Tool) {
  tool.value = next; draft.value = [];pickedWall.value=undefined;emit('wall',undefined); openingWall.value = undefined; error.value = "";
}
// 进入需要图上点选的工具时通知父页回到平面；三维预览本身仍可自由查看。
watch(tool,value=>{if(['outline','wall','scale'].includes(value))emit('needPlan');});
function fit() { zoom.value = 1; anchor.value = undefined; }
function zoomAt(event: WheelEvent) {
  const point = cursor(event);
  const next = clampViewScale(zoom.value * wheelZoomFactor(event));
  const center = anchor.value ?? {x:bounds.value.width/2,y:bounds.value.length/2};
  anchor.value = next === 1 ? undefined : {
    x:point.x + (center.x-point.x)*zoom.value/next,
    y:point.y + (center.y-point.y)*zoom.value/next
  };
  zoom.value = next;
}
watch(() => props.room.geometry, () => {
  // 撤销、重做和模板载入后，旧的墙段索引不能继续用于切门洞。
  draft.value = []; openingWall.value = undefined;
});
onBeforeUnmount(() => { disposed = true; modelRequest?.abort(); emit("preview"); if (image.value) URL.revokeObjectURL(image.value.url); });

/** 识别以固定上限采样，原图仍保留用于放大校对；工作线程退出后即可释放像素。 */
async function recognize(canvas: HTMLCanvasElement) {
  const analysis=document.createElement("canvas"), factor=Math.min(1,900/Math.max(canvas.width,canvas.height));
  analysis.width=Math.max(1,Math.round(canvas.width*factor)); analysis.height=Math.max(1,Math.round(canvas.height*factor));
  const ctx=analysis.getContext("2d")!;
  ctx.fillStyle="#fff"; ctx.fillRect(0,0,analysis.width,analysis.height);
  ctx.drawImage(canvas,0,0,analysis.width,analysis.height);
  const raster=ctx.getImageData(0,0,analysis.width,analysis.height);
  const worker=new Worker(new URL("../../venue/blueprint-recognition.worker.ts",import.meta.url),{type:"module"});
  try {
    return await new Promise<BlueprintRecognition | undefined>((resolve,reject)=>{
      worker.onmessage=event=>resolve(event.data);
      worker.onerror=()=>reject(new Error("识别暂不可用，可继续手动描图。"));
      worker.postMessage(raster,[raster.data.buffer]);
    });
  } finally { worker.terminate(); }
}

async function readDrawing(event: Event) {referenceVisible.value=true;referenceUnlocked.value=false;
  const input = event.target as HTMLInputElement, file = input.files?.[0];
  input.value = "";
  if (!file || reading.value || deepSeekWorking.value) return;
  const operation=progress?.start('导入平面图',['读取图纸','生成预览','保存工作底图','本机提取轮廓']);
  reading.value = true; error.value = "";
  try {
    await operation?.step(0);if (file.size > 20 * 1024 ** 2 || !/\.(pdf|png|jpe?g)$/i.test(file.name)) throw Error("请选择不超过 20 MB 的 PDF、PNG 或 JPG 图纸。");
    const canvas = document.createElement("canvas");
    if (/\.pdf$/i.test(file.name)) {
      const { loadPdf } = await import("../../files/archive-documents");
      const pdf = await loadPdf(file);
      try {
        const page = await pdf.getPage(1);
        const size = page.getViewport({scale:1});
        const viewport = page.getViewport({scale:2400/Math.max(size.width,size.height)});
        canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
        await page.render({canvas, viewport, annotationMode:0}).promise;
      } finally { await pdf.loadingTask.destroy(); }
    } else {
      const { archiveImageDimensions } = await import("../../files/archive-photos");
      const size = await archiveImageDimensions(file, 24_000_000);
      const scale = Math.min(1, 2400 / Math.max(size.width, size.height));
      const bitmap = await createImageBitmap(file, {resizeWidth:Math.max(1,Math.round(size.width*scale)),resizeHeight:Math.max(1,Math.round(size.height*scale))});
      try {
        canvas.width = bitmap.width; canvas.height = bitmap.height;
        canvas.getContext("2d")!.drawImage(bitmap,0,0);
      } finally { bitmap.close(); }
    }
    await operation?.step(1);const preview = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
    if (!preview) throw Error("无法生成图纸预览。");
    // 自动恢复只引用经过服务端扫描的私有图片；以有界JPEG保存工作底图，原始预览继续用于本次读图。
    await operation?.step(2);if(props.saveDrawing){
      const recovery=document.createElement('canvas'),ratio=Math.min(1,1600/Math.max(canvas.width,canvas.height));
      recovery.width=Math.round(canvas.width*ratio);recovery.height=Math.round(canvas.height*ratio);
      const ctx=recovery.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,recovery.width,recovery.height);ctx.drawImage(canvas,0,0,recovery.width,recovery.height);
      const bytes=await new Promise<Blob|null>(resolve=>recovery.toBlob(resolve,'image/jpeg',.88));
      if(!bytes||bytes.size>1_000_000)throw Error('图纸草稿超过1MB，请裁剪图纸后重新导入。');
      drawingId.value=(await props.saveDrawing(bytes)).id;
    }
    if (disposed) return;
    if (image.value) URL.revokeObjectURL(image.value.url);
    image.value = {url:URL.createObjectURL(preview),name:file.name,width:canvas.width,length:canvas.height};
    drawingBlob.value=preview; selectedUncertain.value=undefined;deepSeekDraft.value=false; modelResult.value=undefined; scaleSource.value=undefined;
    recognition.value=undefined; pending.value=false; verifiedScale.value=false;
    scaled.value=undefined; actual.value=undefined;modelStep.value=0;completedStep.value=0; fit(); useTool("outline");
    await operation?.step(3);const detected=await recognize(canvas);
    if (disposed) return;
    if (!detected) { error.value="未识别到闭合场地。可更换清晰图纸，或校准后手动描图。";operation?.finish("图纸已导入，请手动描图"); return; }
    recognition.value=detected;
    const width=detected.width*detected.metresPerPixel;
    scaled.value={width,length:width*canvas.height/canvas.width};
    pending.value=true; useTool("wall");operation?.finish("图纸已导入，轮廓待校对");
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "图纸读取失败。";operation?.fail(error.value);
  } finally { reading.value = false;draft.value=[...draft.value]; }
}

/** 用户主动提交后才访问模型。失败时保留已有本机草稿，生成结果仍需应用确认。 */
async function analyzeWithDeepSeek() {
  if (!props.recognizeWithDeepSeek || !drawingBlob.value || !image.value || deepSeekWorking.value || props.disabled) return;
  const {width,length}=image.value;
  const operation=progress?.start("DeepSeek 辅助识图",["准备图纸","等待识图服务","整理校对结果"]);
  const controller=new AbortController();
  modelRequest=controller; deepSeekWorking.value=true; error.value="";modelRequestId.value="";
  try {
    await operation?.step(0);
    // 恢复底图以JPEG压缩存储；识图接口只接受PNG，提交前转换真实字节而非仅修改文件名。
    if(drawingBlob.value.type!=="image/png") {
      const bitmap=await createImageBitmap(drawingBlob.value);
      try {
        const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
        canvas.getContext("2d")!.drawImage(bitmap,0,0);
        const png=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/png"));
        if(!png)throw Error("底图转换失败，请重新导入图纸。");
        drawingBlob.value=png;
      } finally { bitmap.close(); }
    }
    if(disposed || controller.signal.aborted)return;
    await operation?.step(1,"已提交识图，等待服务返回；耗时不固定");
    const analysis=await props.recognizeWithDeepSeek(drawingBlob.value,controller.signal);
    if (disposed || controller.signal.aborted) return;
    await operation?.step(2);
    if(!pending.value&&props.room.geometry) {
      // 已应用并修整的结构只补充读图依据，不能再用旧本机草稿覆盖手工校对结果。
      modelResult.value=analysis;selectedUncertain.value=undefined;reviewOpen.value=true;operation?.finish("识图结果已返回，请校对");return;
    }
    const factor=30/Math.max(width,length);
    const review=resolveBlueprintScale(analysis.dimensions,width,length);
    // 用户手动标定优先；无标定时使用一致的图上尺寸，不再把本机估算冒作识图得到的真实尺寸。
    const automatic=scaleSource.value!=="manual" && review.width!==undefined && review.length!==undefined;
    const size=automatic ? {width:review.width!,length:review.length!} : scaled.value??{width:width*factor,length:length*factor};
    // 保留本机线条结果和手工修正；DeepSeek默认辅助读取尺寸，不能覆盖更可靠的现有轮廓。
    const result:BlueprintRecognition=recognition.value??{width:100,length:100,metresPerPixel:size.width/100,geometry:analysis.geometry};
    if(!scaleRecognizedBlueprint(result,size.width,size.length)) throw Error("DeepSeek 未返回可预览的场地轮廓。");
    deepSeekDraft.value=!recognition.value;recognition.value=result; scaled.value=size;selectedUncertain.value=undefined; modelResult.value=analysis;
    if(scaleSource.value!=="manual") { verifiedScale.value=false;scaleSource.value=undefined; }
    pending.value=true;modelStep.value=0;completedStep.value=0; fit(); useTool("wall");operation?.finish("识图结果已返回，请校对");
  } catch (cause) {
    if (!controller.signal.aborted) error.value=cause instanceof Error?cause.message:"DeepSeek 识图失败。";
    operation?.fail(controller.signal.aborted?"识图已取消":error.value);
    // 请求编号只用于管理员关联本次失败；不展示模型原文、图纸内容或内部推理。
    if(cause instanceof ApiError)modelRequestId.value=cause.requestId||"";
  } finally {
    modelRequest=undefined; deepSeekWorking.value=false;
  }
}

function cursor(event: MouseEvent | WheelEvent): PlanPoint {
  const canvas = svg.value!, point = canvas.createSVGPoint();
  point.x = event.clientX; point.y = event.clientY;
  const result = point.matrixTransform(canvas.getScreenCTM()!.inverse());
  return { x:result.x, y:result.y };
}
function calibrate() {
  if (!image.value || draft.value.length !== 2) return;
  const result = calibrateBlueprint(draft.value[0]!,draft.value[1]!,actual.value ?? 0,image.value.width,image.value.length);
  if (!result) { error.value = "请填写有效距离，并选一段较长的尺寸线。图纸范围需在 300 米内。"; return; }
  if (pending.value && recognition.value && !scaleRecognizedBlueprint(recognition.value,result.width,result.length)) {
    error.value="校准后的模型过小，请核对尺寸线的实际距离。"; return;
  }
  if(!pending.value&&props.room.geometry) {
    // 先描轮廓再标尺寸时，已描线也必须随图纸缩放；既有家具仍保留其原米制位置。
    const sx=result.width/(scaled.value?.width??image.value.width),sy=result.length/(scaled.value?.length??image.value.length);
    const p=(v:PlanPoint)=>({x:round(v.x*sx),y:round(v.y*sy)});
    const previous=props.room.geometry;
    emit('apply',{...modelRoom({outline:previous.outline.map(p),walls:previous.walls.map(w=>({...w,start:p(w.start),end:p(w.end)}))},result),estimated:false});
  }
  scaled.value=result; verifiedScale.value=true; scaleSource.value="manual"; fit(); useTool(pending.value?"wall":"outline");
  completedStep.value=Math.max(2,completedStep.value);goStep(2);
}
/** 一致的图纸标注可由员工一次确认采用；冲突标注仍须选两点校准，禁止静默套用比例。 */
function useReadScale(){
  const review=scaleReview.value;if(!review?.width||!review.length)return;
  scaled.value={width:review.width,length:review.length};verifiedScale.value=true;scaleSource.value='model';fit();completedStep.value=2;goStep(2);
}
function modelRoom(geometry: VenueGeometry, size: {width:number; length:number}) {
  // 现有家具保持原米制坐标，采用至少与既有摆放范围相同的画布边界。
  const width=Math.max(1,size.width,props.hasObjects?props.room.width:0), length=Math.max(1,size.length,props.hasObjects?props.room.length:0);
  return {...props.room,...(pending.value?{planOffset:{x:0,y:0},planScale:1}:{}),width:Math.ceil(width*1000)/1000,length:Math.ceil(length*1000)/1000,
    // 模型层高只在草稿预览与应用时采用，后续手动编辑不能被旧识别结果反复覆盖。
    height:pending.value?(modelResult.value?.height?.metres??props.room.height):props.room.height,
    estimated: props.manual?props.room.estimated:image.value ? !verifiedScale.value : props.room.estimated, geometry};
}
/** 校对线使用与底图相同的变换，只做叠图提示，不会生成三维墙。 */
function annotationPoint(point:PlanPoint) {
  const size=awaitingScale.value?image.value:scaled.value;
  const scale=awaitingScale.value||pending.value?1:props.room.planScale??1;return {x:point.x*(size?.width??100)/100*scale+referencePosition.value.x,y:point.y*(size?.length??100)/100*scale+referencePosition.value.y};
}
function confirmRecognition() {
  if (!previewRoom.value) return;
  emit("apply",previewRoom.value,modelResult.value?columns.value:undefined);
  pending.value=false; useTool("wall");
}
/** 待确认线可直接定位并处理；只有员工明确确认的墙才进入模型，不把不确定文字当作已完成建模。 */
function resolveUncertain(asWall:boolean) {
  const index=selectedUncertain.value,item=index===undefined?undefined:modelResult.value?.uncertain[index];
  if(!item || !modelResult.value)return;
  if(asWall) {
    if(!scaled.value || !verifiedScale.value) {error.value="请先校准实际尺寸，再确认墙段。";return;}
    const start=annotationPoint(item.start);
    const end=annotationPoint(item.end);
    if(distance(start,end)<.05) {error.value="这段标记过短，无法生成墙，请在原图上重新描绘。";return;}
    if(pending.value && recognition.value) {
      const width=recognition.value.width,length=recognition.value.length;
      const p=(point:PlanPoint)=>({x:point.x*width/100,y:point.y*length/100});
      recognition.value={...recognition.value,geometry:{...recognition.value.geometry,walls:[...recognition.value.geometry.walls,{start:p(item.start),end:p(item.end),thickness:thickness.value/scaled.value.width*width}]}};
    } else if(geometry.value) apply({...geometry.value,walls:[...geometry.value.walls,{start,end,thickness:thickness.value}]});
  }
  modelResult.value={...modelResult.value,uncertain:modelResult.value.uncertain.filter((_,i)=>i!==index)};
  selectedUncertain.value=undefined;
}
function locateUncertain(index:number) {selectedUncertain.value=index;reviewOpen.value=true;fit();}
/** 拖动只更新当前预览，结束时一次提交；已应用方案进入共用撤销栈，关联墙端点随轮廓角移动。 */
function beginNode(kind:"outline"|"start"|"end",index:number) {
  if(!geometry.value || props.disabled || deepSeekWorking.value)return;
  const base=copyDocument(geometry.value),origin=kind==="outline"?base.outline[index]!:base.walls[index]![kind];
  nodeDrag={kind,index,base,origin};workingGeometry.value=base;
}
function moveNode(point:PlanPoint) {
  if(!nodeDrag)return;
  const next=copyDocument(nodeDrag.base),position={x:round(Math.max(0,Math.min(bounds.value.width,point.x))),y:round(Math.max(0,Math.min(bounds.value.length,point.y)))};
  if(nodeDrag.kind==="outline") {
    next.outline[nodeDrag.index]=position;
    for(const wall of next.walls) for(const end of ["start","end"] as const) if(distance(wall[end],nodeDrag.origin)<.001)wall[end]=position;
  } else next.walls[nodeDrag.index]![nodeDrag.kind]=position;
  workingGeometry.value=next;
}
function finishNode() {
  const next=workingGeometry.value;if(!nodeDrag || !next)return;
  nodeDrag=undefined;
  if(!validOutline(next.outline) || next.walls.some(wall=>distance(wall.start,wall.end)<.05)) {workingGeometry.value=undefined;error.value="轮廓不能交叉，墙段不能短于0.05米。";return;}
  if(props.manual&&props.document){try{emit('edit',reshapeBuilding(props.document,next));workingGeometry.value=undefined;error.value='';}catch(cause){workingGeometry.value=undefined;error.value=(cause as Error).message;}return;}
  if(pending.value && recognition.value && scaled.value) {
    const x=recognition.value.width/scaled.value.width,y=recognition.value.length/scaled.value.length;
    const point=(p:PlanPoint)=>({x:p.x*x,y:p.y*y});
    recognition.value={...recognition.value,geometry:{outline:next.outline.map(point),walls:next.walls.map(wall=>({start:point(wall.start),end:point(wall.end),thickness:wall.thickness*x}))}};
  } else emit("apply",modelRoom(next,bounds.value));
  workingGeometry.value=undefined;
}
function pointerNode(event:PointerEvent,kind:"outline"|"start"|"end",index:number) {event.preventDefault();beginNode(kind,index);if(nodeDrag)(event.currentTarget as SVGElement).setPointerCapture(event.pointerId);}
function keyNode(event:KeyboardEvent,kind:"outline"|"start"|"end",index:number) {
  if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key))return;
  event.preventDefault();beginNode(kind,index);if(!nodeDrag)return;
  const step=event.shiftKey?1:.1;
  moveNode({x:nodeDrag.origin.x+(event.key==="ArrowLeft"?-step:event.key==="ArrowRight"?step:0),y:nodeDrag.origin.y+(event.key==="ArrowUp"?-step:event.key==="ArrowDown"?step:0)});finishNode();
}
function useManual() {
  pending.value=false;completedStep.value=0;modelStep.value=0; useTool("outline");
}
function apply(next: VenueGeometry) {
  completedStep.value=Math.min(completedStep.value,modelStep.value===0?0:2);
  if (next.walls.length > maxPlanWalls) { error.value = "场地最多可绘制 240 段墙。"; return; }
  emit("apply", modelRoom(next,bounds.value));
  draft.value = []; openingWall.value = undefined; error.value = "";
}
function finishOutline() {
  if (!validOutline(draft.value)) { error.value = "请描出至少三个不同拐点，轮廓线不能相交或折回。"; return; }
  if (!Number.isFinite(thickness.value) || thickness.value < .02 || thickness.value > 2) { error.value = "墙厚请输入 0.02 至 2 米。"; return; }
  apply({outline:draft.value, walls:outlineEdges(draft.value).map(edge => ({...edge,thickness:thickness.value}))});
  useTool("wall");
}
function pick(event: MouseEvent) {
  if(skipPick){skipPick=false;return;}
  if(props.manual&&referenceUnlocked.value&&!awaitingScale.value)return;
  if(props.manual&&props.manualPlacement&&!awaitingScale.value&&!props.disabled){const p=cursor(event);emit('manualPick',p,nearestWall(p));return;}
  if(props.placing&&!props.disabled&&!pending.value){const point=cursor(event);emit('place',round(point.x),round(point.y));return;}
  if (props.disabled || reading.value || deepSeekWorking.value || (pending.value && !awaitingScale.value)) return;
  const position = cursor(event), {width,length} = bounds.value;
  if (position.x < 0 || position.y < 0 || position.x > width || position.y > length) return;
  const point = awaitingScale.value ? position : snapPoint(position,event.altKey);
  if(props.manual&&tool.value==='outline'&&draft.value.length>=3&&distance(position,draft.value[0]!)<marker.value*2){finishOutline();return;}
  error.value = "";
  if (tool.value === "scale") { draft.value = draft.value.length === 1 ? [...draft.value,point] : [point]; return; }
  if (tool.value === "outline") {
    if (draft.value.length < maxOutlinePoints) draft.value = [...draft.value,point];
    return;
  }
  const current = geometry.value;
  if (!current) return;
  if (tool.value === "wall") {
    const start = draft.value[0];
    if (!start) { draft.value = [point]; return; }
    if (distance(start,point) < .05) { error.value = "墙段至少需要 0.05 米。"; return; }
    if (!Number.isFinite(thickness.value) || thickness.value < .02 || thickness.value > 2) { error.value = "墙厚请输入 0.02 至 2 米。"; return; }
    if(props.manual&&!segmentInside(start,point,current.outline)){error.value='隔墙超出地面或穿过凹口，请调整端点';return;}
    apply({...current,walls:[...current.walls,{start,end:point,thickness:thickness.value}]});
    return;
  }
  // 墙段按画布上的指针容差选取，放大后仍能区分相邻的墙。
  let index = openingWall.value ?? -1, nearest = Infinity;
  if (index < 0) current.walls.forEach((wall, i) => {
    const gap = distance(point,projectOnWall(point,wall));
    if (gap <= Math.max(wall.thickness/2,marker.value*2) && gap < nearest) { nearest = gap; index = i; }
  });
  const wall = current.walls[index];
  if (!wall) { if(props.manual&&tool.value==='inspect'){pickWall(undefined);emit('select',[]);return;}error.value = "请点击要操作的墙段。"; return; }
  if(tool.value==='inspect'){emit('select',[]);pickedWall.value=index;emit('wall',index);wallLength.value=round(distance(wall.start,wall.end));wallThickness.value=wall.thickness;return;}
  if (tool.value === "erase") { apply({...current,walls:current.walls.filter((_,i) => i !== index)}); return; }
  const end = projectOnWall(point,wall), start = draft.value[0];
  if (distance(point,end) > Math.max(wall.thickness/2,marker.value*2)) { error.value = "请沿同一墙段选取门洞的另一端。"; return; }
  if (!start) { draft.value = [end]; openingWall.value = index; return; }
  if (distance(start,end) < .15) { error.value = "门洞至少需要 0.15 米。"; return; }
  const edges = [projectOnWall(start,wall),end].sort((a,b) => a.offset-b.offset);
  const [left,right] = edges.map(p => ({x:p.x,y:p.y})) as [PlanPoint,PlanPoint];
  const remaining = [{...wall,end:left},{...wall,start:right}].filter(part => distance(part.start,part.end) >= .05);
  apply({...current,walls:current.walls.flatMap((part,i) => i === index ? remaining : [part])});
}
// 手工交互的中间结果只用于二维/三维预览，抬起鼠标才写一次模型，取消或失败恢复原文档。
const referenceCalibrating=ref(false);
const pointer=ref<PlanPoint>(),showDetailedDimensions=ref(false),referenceVisible=ref(true),referenceOpacity=ref(.5),referenceUnlocked=ref(false);
let skipPick=false,manualDrag:{kind:'wall'|'object'|'reference';start:PlanPoint;index?:number;id?:string;source:VenueDocument;offset:PlanPoint}|undefined;
const referenceOffset=ref<PlanPoint>();
const referencePosition=computed(()=>referenceOffset.value??(pending.value||awaitingScale.value?{x:0,y:0}:props.room.planOffset??{x:0,y:0}));
const selectedGuides=computed(()=>{const item=props.objects?.find(o=>o.id===props.selectedId&&o.type==='OBSTACLE');return item&&props.document?buildingDistances(props.document,item):[];});
type DimensionLabel={text:string;x:number;y:number;angle:number;box:{left:number;right:number;top:number;bottom:number}};
/** 标注以屏幕字号估算占位，包含描边留白；把完整文字约束在画布内，避免边缘裁字。 */
function dimensionLabel(text:string,point:PlanPoint,angle=0,clamp=false):DimensionLabel|undefined{
  const u=screenUnit.value,f=frame.value;
  if(!clamp&&(point.x<f.x||point.x>f.x+f.w||point.y<f.y||point.y>f.y+f.h))return;
  const width=([...text].reduce((n,c)=>n+(c.charCodeAt(0)>255?11:6.5),12))*u,height=17*u,radians=angle*Math.PI/180;
  const halfX=(Math.abs(Math.cos(radians))*width+Math.abs(Math.sin(radians))*height)/2,halfY=(Math.abs(Math.sin(radians))*width+Math.abs(Math.cos(radians))*height)/2;
  if(halfX*2+4*u>f.w||halfY*2+4*u>f.h)return;
  const x=Math.max(f.x+halfX+2*u,Math.min(f.x+f.w-halfX-2*u,point.x)),y=Math.max(f.y+halfY+2*u,Math.min(f.y+f.h-halfY-2*u,point.y));
  return {text,x,y,angle,box:{left:x-halfX,right:x+halfX,top:y-halfY,bottom:y+halfY}};
}
function overlapsDimension(a:DimensionLabel,b:DimensionLabel){return a.box.left<b.box.right&&a.box.right>b.box.left&&a.box.top<b.box.bottom&&a.box.bottom>b.box.top;}
/** 总尺寸取实际地面轮廓，不能使用含图纸留白的画布范围；左侧总深竖排节省横向空间。 */
const totalDimensions=computed(()=>{
  if(!props.manual||awaitingScale.value||!geometry.value?.outline.length)return [];
  const points=geometry.value.outline,left=Math.min(...points.map(p=>p.x)),right=Math.max(...points.map(p=>p.x)),top=Math.min(...points.map(p=>p.y)),bottom=Math.max(...points.map(p=>p.y)),u=screenUnit.value;
  return [dimensionLabel(`总宽 ${(right-left).toFixed(2)} m`,{x:(left+right)/2,y:top-20*u},0,true),dimensionLabel(`总深 ${(bottom-top).toFixed(2)} m`,{x:left-20*u,y:(top+bottom)/2},-90,true)].filter((d):d is DimensionLabel=>!!d);
});
const objectDimension=computed(()=>{
  const item=(manualWorking.value?.objects??props.objects)?.find(o=>o.id===props.selectedId&&isStructure(o));if(!props.manual||awaitingScale.value||!item)return;
  const angle=item.rotation*Math.PI/180,halfDepth=(Math.abs(Math.sin(angle))*item.width+Math.abs(Math.cos(angle))*item.length)/2;
  return dimensionLabel(`宽 ${item.width.toFixed(2)} m · ${item.opening?'高':'深'} ${(item.opening?item.height:item.length).toFixed(2)} m`,{x:item.x,y:item.y-halfDepth-18*screenUnit.value},0,true);
});
/** 选中墙段优先显示；详细模式仅加入能放下文字且不与已有标注重叠的墙段，不再按墙段数量一刀切。 */
const wallDimensions=computed(()=>{
  if(!props.manual||awaitingScale.value||!geometry.value)return [];
  const walls=geometry.value.walls,selected=props.selectedId?undefined:pickedWall.value,occupied=[...totalDimensions.value,...(objectDimension.value?[objectDimension.value]:[])],result:(DimensionLabel&{index:number})[]=[],u=screenUnit.value;
  const indices=[...(selected!==undefined&&walls[selected]?[selected]:[]),...(showDetailedDimensions.value?walls.map((_,i)=>i).filter(i=>i!==selected):[])];
  for(const index of indices){
    const wall=walls[index]!,span=distance(wall.start,wall.end),text=`${span.toFixed(2)} m`;
    if(span===0||(index!==selected&&span/u<text.length*6.5+32))continue;
    const dx=wall.end.x-wall.start.x,dy=wall.end.y-wall.start.y,mid={x:(wall.start.x+wall.end.x)/2,y:(wall.start.y+wall.end.y)/2};
    let angle=Math.atan2(dy,dx)*180/Math.PI;if(angle>=90)angle-=180;if(angle< -90)angle+=180;
    let label:DimensionLabel|undefined;
    for(const offset of [16,-16,32,-32]){
      const candidate=dimensionLabel(text,{x:mid.x-dy/span*offset*u,y:mid.y+dx/span*offset*u},angle);
      if(candidate&&(index===selected||!occupied.some(d=>overlapsDimension(d,candidate)))){label=candidate;break;}
    }
    if(!label)continue;
    occupied.push(label);result.push({...label,index});
  }
  return result;
});
// 远景中总尺寸与当前编辑尺寸相遇时，总尺寸让位；不能为避免重叠而隐藏用户正编辑的墙段。
const visibleTotalDimensions=computed(()=>totalDimensions.value.filter(label=>!wallDimensions.value.some(wall=>overlapsDimension(label,wall))&&(!objectDimension.value||!overlapsDimension(label,objectDimension.value))));
const boundary=computed(()=>props.referenceEdge===undefined?undefined:outlineEdges(geometry.value?.outline??[])[props.referenceEdge]);
const ghost=computed(()=>{if(!pointer.value||!props.manualPlacement||!geometry.value)return;const type=props.manualPlacement.type;if(!type)return;const item=createObject(type,pointer.value.x,pointer.value.y,props.manualPlacement);return ['DOOR','WINDOW'].includes(type)&&props.document?mountOpening(item,props.document):item;});
function snapPoint(p:PlanPoint,free=false){
  let x=round(p.x),y=round(p.y);const last=draft.value.at(-1);
  if(props.manual&&last&&!free&&['outline','wall'].includes(tool.value)){if(Math.abs(x-last.x)>Math.abs(y-last.y))y=last.y;else x=last.x;}
  return {x:Math.max(0,Math.min(bounds.value.width,x)),y:Math.max(0,Math.min(bounds.value.length,y))};
}
function nearestWall(p:PlanPoint){let index:number|undefined,best=.9;geometry.value?.walls.forEach((wall,i)=>{const gap=distance(p,projectOnWall(p,wall));if(gap<best){best=gap;index=i;}});return index;}
function pickWall(index?:number){pickedWall.value=index;emit('wall',index);if(index!==undefined){const wall=geometry.value?.walls[index];if(wall){wallLength.value=distance(wall.start,wall.end);wallThickness.value=wall.thickness;}}}
function discardRecognition(){pending.value=false;modelResult.value=undefined;recognition.value=undefined;draft.value=[];workingGeometry.value=undefined;emit('preview',undefined);modelStep.value=props.room.geometry?2:0;completedStep.value=modelStep.value;useTool(props.room.geometry?'inspect':'outline');}
/** 两点只换算参考图显示比例，不缩放已经建立的场地、门窗或柱子。 */
function startReferenceScale(){referenceCalibrating.value=true;referenceUnlocked.value=false;actual.value=undefined;useTool('scale');fit();}
function calibrateReference(){
  if(!image.value||draft.value.length!==2)return;
  const size=calibrateBlueprint(draft.value[0]!,draft.value[1]!,actual.value??0,image.value.width,image.value.length);
  if(!size){error.value='请选择足够长的标注，填写有效米数，参考图范围不超过300米';return;}
  emit('reference',props.room.planOffset??{x:0,y:0},size.width/(scaled.value?.width??image.value.width));referenceCalibrating.value=false;useTool('inspect');fit();
}
function cancelAction(){referenceCalibrating.value=false;draft.value=[];manualWorking.value=undefined;interactionFrame.value=undefined;manualDrag=undefined;emit('manualPreview',undefined);if(!pending.value)useTool('inspect');}
function startCanvas(event:PointerEvent,id?:string){
  if(!props.manual||props.disabled||!props.document||event.button!==0||nodeDrag||props.manualPlacement)return;
  const start=cursor(event),source=copyDocument(props.document);
  if(referenceUnlocked.value&&image.value&&!awaitingScale.value)manualDrag={kind:'reference',start,source,offset:{...referencePosition.value}};
  else if(id){emit('select',[id]);manualDrag={kind:'object',start,id,source,offset:{x:0,y:0}};}
  else if(tool.value==='inspect'){const index=nearestWall(start);if(index===undefined)return;emit('select',[]);pickWall(index);manualDrag={kind:'wall',start,index,source,offset:{x:0,y:0}};}
  else return;
  interactionFrame.value={...frame.value};event.preventDefault();svg.value?.setPointerCapture(event.pointerId);
}
function moveCanvas(event:PointerEvent){
  const p=cursor(event);pointer.value=snapPoint(p,event.altKey);if(nodeDrag){moveNode(p);return;}if(!manualDrag)return;
  const drag=manualDrag,delta={x:p.x-drag.start.x,y:p.y-drag.start.y};
  if(drag.kind==='reference'){referenceOffset.value={x:round(Math.max(-300,Math.min(300,drag.offset.x+delta.x))),y:round(Math.max(-300,Math.min(300,drag.offset.y+delta.y)))};return;}
  try{
    if(drag.kind==='wall')manualWorking.value=moveWall(drag.source,drag.index!,delta);
    else{const item=drag.source.objects.find(o=>o.id===drag.id)!;const moved={x:round(item.x+delta.x),y:round(item.y+delta.y)};
      if(item.opening&&!item.model){const index=nearestWall(moved);if(index===undefined)throw Error('请沿墙移动门窗');const wall=drag.source.room.geometry!.walls[index]!,offset=projectOnWall(moved,wall).offset*distance(wall.start,wall.end)-item.width/2;manualWorking.value=placeOpening(drag.source,index,{kind:item.opening.kind,offset,width:item.width,height:item.height,bottom:item.bottom??0,angle:item.opening.angle,needsReview:!!item.needsReview},item.id);}
      else manualWorking.value=editBuildingItem(drag.source,item.id,moved);
    }
    error.value='';emit('manualPreview',manualWorking.value);
  }catch(cause){manualWorking.value=undefined;emit('manualPreview',undefined);error.value=(cause as Error).message;}
}
function finishCanvas(event:PointerEvent){
  if(nodeDrag){if(event.type==='pointercancel'){nodeDrag=undefined;workingGeometry.value=undefined;}else finishNode();return;}if(!manualDrag)return;const drag=manualDrag;manualDrag=undefined;skipPick=true;
  if(event.type!=='pointercancel'){
    if(drag.kind==='reference'&&referenceOffset.value)emit('reference',referenceOffset.value);
    else if(manualWorking.value&&JSON.stringify(manualWorking.value)!==JSON.stringify(drag.source))emit('edit',manualWorking.value);
  }
  manualWorking.value=undefined;referenceOffset.value=undefined;interactionFrame.value=undefined;emit('manualPreview',undefined);if(svg.value?.hasPointerCapture(event.pointerId))svg.value.releasePointerCapture(event.pointerId);
}
function selectObject(event:MouseEvent,id:string){if(skipPick){skipPick=false;return;}if(props.manualPlacement)pick(event);else emit('select',[id]);}
// 建筑分类面板直接选择工具；导入与校准仍进入原有草稿确认流程。
function selectTool(next:Tool){if(props.manual){modelStep.value=props.room.geometry?2:0;useTool(next);return;}goStep(next==='outline'?0:2);useTool(next);}
function zoomBy(factor:number){zoom.value=clampViewScale(zoom.value*factor);}
// 新手建模没有重复确认步骤；图纸识别仍保留原来的校准和采用草稿边界。
watch([()=>props.manual,()=>!!props.room.geometry],([manual,hasGeometry])=>{if(manual&&hasGeometry&&!pending.value){modelStep.value=2;completedStep.value=2;if(!draft.value.length)useTool('inspect');}},{immediate:true});
defineExpose({fit,zoom:zoomBy,scale:zoom,selectTool,readDrawing,pickWall,discardRecognition,cancelAction});
</script>

<template>
  <section class="blueprint" :aria-label="$t('图纸描绘区')">
    <Teleport :to="controlsTarget || 'body'" :disabled="!controlsTarget">
      <fieldset class="blueprint-controls" :disabled="disabled || reading || deepSeekWorking">
        <div v-if="manual" class="blueprint-manual-tools"><button class="secondary-action" :aria-pressed="tool==='inspect'" @click="useTool('inspect')">选择墙与构件</button><button class="secondary-action" :aria-pressed="nodesVisible" @click="nodesVisible=!nodesVisible">调整节点</button><template v-if="image"><label><input v-model="referenceVisible" type="checkbox" />显示参考图</label><label>透明度<input v-model.number="referenceOpacity" type="range" min="0" max="1" step=".05" /></label><button class="secondary-action" :aria-pressed="!referenceUnlocked" @click="referenceUnlocked=!referenceUnlocked">{{ referenceUnlocked?'锁定参考图':'解锁移动参考图' }}</button><button class="secondary-action" :disabled="!!manualPlacement" @click="startReferenceScale">两点校准参考图</button><template v-if="referenceCalibrating"><span>在图上点选已知长度的两个端点</span><label>参考线实际距离(m)<input v-model.number="actual" type="number" min=".01" max="300" step=".1" /></label><button class="primary-action" :disabled="draft.length!==2||!(actual&&actual>0)" @click="calibrateReference">仅校准参考图</button><button class="secondary-action" @click="cancelAction">取消参考校准</button></template></template></div>
        <template v-else>
        <nav class="model-steps" :aria-label="$t('建模确认步骤')"><button v-for="(label,index) in modelSteps" :key="label" type="button" :disabled="index>completedStep" :aria-current="modelStep===index?'step':undefined" @click="goStep(index)">{{ index+1 }} · {{ $t(label) }}</button></nav>
        <div class="blueprint-mainbar">
          <template v-if="modelStep===0"><label v-if="!embedded" class="secondary-action blueprint-upload">{{ $t(image?'更换图纸':'导入平面图') }}<input type="file" :aria-label="$t('导入平面图')" accept=".pdf,.png,.jpg,.jpeg" @change="readDrawing" /></label><button v-if="image" class="secondary-action" :disabled="!recognizeWithDeepSeek" type="button" @click="analyzeWithDeepSeek">{{ $t(deepSeekWorking?'正在读取…':'DeepSeek 辅助读图') }}</button><button v-if="pending" class="secondary-action" @click="useManual">{{ $t('轮廓不对，重新描绘') }}</button><button class="primary-action" type="button" :disabled="!geometry" @click="nextModelStep">{{ $t('确认轮廓 → 校准尺寸') }}</button></template>
          <template v-if="modelStep===1 && !image"><span>{{ $t('当前使用场地设置中的米制尺寸。请核对长宽和层高。') }}</span><button class="primary-action" :disabled="room.estimated||!room.geometry" @click="nextModelStep">{{ $t('尺寸已核对 → 校对结构') }}</button></template>
          <template v-if="modelStep===2"><button v-if="pending" class="secondary-action" :disabled="!previewRoom" @click="confirmRecognition">{{ $t('采用草稿并细调') }}</button><button class="secondary-action" :aria-pressed="nodesVisible" @click="nodesVisible=!nodesVisible">{{ $t('调整节点') }}</button><span>{{ $t('核对门窗与柱子后，可保存方案或切换到场地布置。') }}</span></template>

          <span class="blueprint-spacer" /><slot name="history" />
        </div>
        <p v-if="modelStep===0" class="blueprint-service">{{ $t('只圈选需要建模的地面边界；尺寸箭头、文字和移动设备不属于墙。轮廓不对时可沿原图依次点击拐点，点击“闭合轮廓”。') }}</p>
        <p v-if="deepSeekWorking || (modelStep===0 && !recognizeWithDeepSeek)" class="blueprint-service" role="status">{{ $t(deepSeekWorking?'正在读取图纸尺寸，请稍等。':deepSeekMessage||'DeepSeek 暂不可用，可继续本机识别和手动描图。') }}</p>
        <div v-if="awaitingScale && modelStep===1" class="blueprint-toolrow">
          <button v-if="scaleReview?.width" class="primary-action" type="button" @click="useReadScale">采用已核对的图纸标注</button>
          <span>{{ $t(draft.length===2?'已选两点，填写实际距离':'点击已知尺寸线的两个端点') }}</span><label>{{ $t('两点实际距离（米）') }}<input v-model.number="actual" type="number" min=".01" max="300" step=".01" :placeholder="$t('例如 49.3')" @input="error=''" /></label><button class="primary-action" type="button" :disabled="draft.length!==2 || !(Number(actual)>=.01 && Number(actual)<=300)" @click="calibrate">{{ $t('校准比例并继续') }}</button>
        </div>
        <div v-else-if="!pending && (modelStep===0||modelStep===2)" class="blueprint-toolrow">
          <button v-if="modelStep===0" class="secondary-action" :aria-pressed="tool==='outline'" @click="useTool('outline')">{{ $t('描场地轮廓') }}</button><template v-if="modelStep===2"><button v-for="(label,name) in tools" v-show="name!=='outline'" :key="name" class="secondary-action" type="button" :aria-pressed="tool===name" :disabled="!geometry" @click="useTool(name)">{{ $t(label) }}</button></template>
          <label v-if="tool==='outline'||tool==='wall'">{{ $t('墙厚（米）') }}<input v-model.number="thickness" type="number" min=".02" max="2" step=".01" /></label><button v-if="tool==='outline'" class="primary-action" type="button" :disabled="draft.length<3" @click="finishOutline">{{ $t('闭合轮廓') }}</button><button v-if="draft.length" class="secondary-action" type="button" @click="draft.pop();openingWall=undefined">{{ $t('撤回上一点') }}</button>
        </div>
        <!-- 墙段仍由本组件维护，独立工作页将精确参数投影到右侧上下文属性。 -->
        <Teleport :to="wallControlsTarget||'body'" :disabled="!wallControlsTarget"><div v-if="modelStep===2&&pickedWall!==undefined&&tool==='inspect'" class="blueprint-toolrow"><strong>墙段 {{ pickedWall+1 }}</strong><label>墙长(m)<input v-model.number="wallLength" type="number" min=".05" max="300" step=".05" @change="updateWall" /></label><label>墙厚(m)<input v-model.number="wallThickness" type="number" min=".02" max="2" step=".01" @change="updateWall" /></label></div></Teleport>
        <details v-if="modelResult && modelStep<=2" class="blueprint-review" :open="reviewOpen" @toggle="reviewOpen=($event.target as HTMLDetailsElement).open">
          <summary>{{ $t('校对识别结果') }} · {{ $t('{0}根固定柱',[columns.length]) }} · {{ $t('{0}处待确认',[modelResult.uncertain.length]) }}</summary>
          <div class="blueprint-review-content">
            <section :aria-label="$t('待确认位置')">
              <p v-if="!modelResult.uncertain.length">{{ $t('没有待确认标记。请对照原图核对模型。') }}</p>
              <button v-for="(item,index) in modelResult.uncertain" :key="index" class="blueprint-candidate" :aria-pressed="selectedUncertain===index" type="button" @click="locateUncertain(index)">{{ index+1 }}. {{ item.label }}</button>
              <div v-if="selectedUncertain!==undefined" class="blueprint-toolrow"><button class="primary-action" type="button" :disabled="!verifiedScale" @click="resolveUncertain(true)">{{ $t('确认是墙，加入模型') }}</button><button class="secondary-action" type="button" @click="resolveUncertain(false)">{{ $t('只是标注，忽略') }}</button></div>
            </section>
            <section :aria-label="$t('识图尺寸依据')"><p>{{ modelResult.height?$t('层高：{0} 米',[modelResult.height.metres]):$t('层高使用场地设置') }}</p><p v-if="scaleReview?.issue">{{ $t(scaleReview.issue) }}</p><ul><li v-for="(dimension,index) in modelResult.dimensions" :key="index" :data-dimension-status="scaleReview?.matched.includes(index)?'matched':'review'">{{ dimension.scope }} · {{ dimension.metres }} m · {{ $t(scaleReview?.matched.includes(index)?'比例一致':'待核对') }}</li></ul></section>
          </div>
        </details>
        <p v-if="error" class="editor-error" role="alert">{{ $t(error) }}<small v-if="modelRequestId">{{ $t('请求编号：') }}{{ modelRequestId }}</small></p>
        </template>
      </fieldset>
    </Teleport>
    <div v-if="!embedded" class="blueprint-heading"><strong>{{ $t('原图与建模') }}</strong><span :title="image?.name">{{ image?.name || $t('可导入 PDF、PNG、JPG，或直接描图') }}</span><button class="secondary-action" type="button" @click="fit">{{ $t('适合画布') }}</button></div>
    <svg ref="svg" class="blueprint-svg" :viewBox="viewBox" :aria-label="$t('场地图纸描绘画布')" role="img" @click="pick" @pointerdown="startCanvas($event)" @pointermove="moveCanvas" @pointerup="finishCanvas" @pointercancel="finishCanvas" @wheel.prevent="zoomAt">
      <rect :width="bounds.width" :height="bounds.length" fill="white" />
      <image v-if="image && imageSize && referenceVisible" :href="image.url" :width="imageSize.width*(awaitingScale||pending?1:room.planScale??1)" :height="imageSize.length*(awaitingScale||pending?1:room.planScale??1)" :x="referencePosition.x" :y="referencePosition.y" :opacity="manual?referenceOpacity:.85" />
      <polygon v-if="geometry" :points="points(geometry.outline)" fill="#4e82a119" stroke="#0073d4" stroke-width="1" vector-effect="non-scaling-stroke" />
      <line v-for="(wall,index) in geometry?.walls" :key="index" :x1="wall.start.x" :y1="wall.start.y" :x2="wall.end.x" :y2="wall.end.y" :stroke="openingWall===index||pickedWall===index?'#e28c23':'#235171'" :stroke-width="wall.thickness" opacity=".78" />
      <g v-if="boundary"><line :x1="boundary.start.x" :y1="boundary.start.y" :x2="boundary.end.x" :y2="boundary.end.y" stroke="#e28c23" stroke-width="4" vector-effect="non-scaling-stroke" /><text :x="boundary.start.x+marker" :y="boundary.start.y+marker*3" :font-size="screenUnit*12">A</text><text :x="boundary.end.x+marker" :y="boundary.end.y+marker*3" :font-size="screenUnit*12">B</text></g>
      <g v-for="(guide,index) in selectedGuides" :key="'guide-'+index" class="blueprint-distance-guide" pointer-events="none"><line :x1="guide.from[0]" :y1="guide.from[1]" :x2="guide.to[0]" :y2="guide.to[1]" stroke="#d7802b" stroke-width="1" vector-effect="non-scaling-stroke"/><text :x="(guide.from[0]+guide.to[0])/2" :y="(guide.from[1]+guide.to[1])/2-marker" :font-size="screenUnit*11" fill="#ad6018">{{ index+1 }} · {{ guide.distance.toFixed(2) }} m</text></g>
      <g v-if="ghost" :transform="`translate(${ghost.x} ${ghost.y}) rotate(${ghost.rotation})`" pointer-events="none" opacity=".6"><ellipse v-if="ghost.shape==='cylinder'" :rx="ghost.width/2" :ry="ghost.length/2" fill="#497ec1" /><rect v-else :x="-ghost.width/2" :y="-ghost.length/2" :width="ghost.width" :height="ghost.length" fill="#497ec1" stroke="#164d96" stroke-width="1" vector-effect="non-scaling-stroke" /></g>
      <template v-if="modelResult">
        <line v-for="(dimension,index) in modelResult.dimensions" :key="'dimension-'+index" :x1="annotationPoint(dimension.start).x" :y1="annotationPoint(dimension.start).y" :x2="annotationPoint(dimension.end).x" :y2="annotationPoint(dimension.end).y" stroke="#b96312" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"><title>{{ dimension.scope }}：{{ dimension.text }}</title></line>
        <line v-for="(item,index) in modelResult.uncertain" :key="'uncertain-'+index" class="blueprint-uncertain" :x1="annotationPoint(item.start).x" :y1="annotationPoint(item.start).y" :x2="annotationPoint(item.end).x" :y2="annotationPoint(item.end).y" :stroke="selectedUncertain===index?'#df7b13':'#8545a3'" :stroke-width="selectedUncertain===index?6:3" stroke-dasharray="6 4" vector-effect="non-scaling-stroke" @click.stop="locateUncertain(index)"><title>{{ index+1 }}. {{ item.label }}</title></line>
      </template>
      <rect v-for="column in pending?columns:[]" :key="column.id" :x="column.x-column.width/2" :y="column.y-column.length/2" :width="column.width" :height="column.length" fill="#1267a7" opacity=".75"><title>{{ column.label }}</title></rect>
      <g v-for="o in awaitingScale?[]:(objects??[]).filter(isStructure)" :key="o.id" :transform="`translate(${o.x} ${o.y}) rotate(${o.rotation})`" role="button" tabindex="0" :aria-label="o.label" @pointerdown.stop="startCanvas($event,o.id)" @click.stop="selectObject($event,o.id)" @keydown.enter.stop="emit('select',[o.id])"><ellipse v-if="o.shape==='cylinder'" :rx="o.width/2" :ry="o.length/2" :fill="o.color" opacity=".8"><title>{{ o.label }}</title></ellipse><rect v-else :x="-o.width/2" :y="-o.length/2" :width="o.width" :height="o.length" :fill="o.type==='DOOR'?'#6fa68c':o.color" opacity=".8"><title>{{ o.label }}</title></rect></g>
      <g v-for="label in visibleTotalDimensions" :key="label.text" class="blueprint-total-dimension" pointer-events="none"><text :x="label.x" :y="label.y" :transform="`rotate(${label.angle} ${label.x} ${label.y})`" text-anchor="middle" dominant-baseline="central" :font-size="screenUnit*11" fill="#394e68" stroke="white" :stroke-width="screenUnit*3" paint-order="stroke">{{ label.text }}</text></g>
      <g v-for="label in wallDimensions" :key="'length-'+label.index" class="blueprint-wall-dimension" role="button" tabindex="0" :aria-label="'墙段'+(label.index+1)+'长度'+distance(geometry!.walls[label.index]!.start,geometry!.walls[label.index]!.end).toFixed(2)+'米，编辑尺寸'" @pointerdown.stop @click.stop="pickWall(label.index)" @keydown.enter.prevent="pickWall(label.index)"><text :x="label.x" :y="label.y" :transform="`rotate(${label.angle} ${label.x} ${label.y})`" text-anchor="middle" dominant-baseline="central" :font-size="screenUnit*11" fill="#394e68" stroke="white" :stroke-width="screenUnit*3" paint-order="stroke">{{ label.text }}</text></g>
      <g v-if="objectDimension" class="blueprint-object-dimension" pointer-events="none"><text :x="objectDimension.x" :y="objectDimension.y" text-anchor="middle" dominant-baseline="central" :font-size="screenUnit*11" fill="#ad6018" stroke="white" :stroke-width="screenUnit*3" paint-order="stroke">{{ objectDimension.text }}</text></g>
      <template v-if="nodesVisible && geometry && !awaitingScale">
        <circle v-for="(point,index) in geometry.outline" :key="'node-'+index" class="blueprint-node" :cx="point.x" :cy="point.y" :r="marker*1.4" role="button" tabindex="0" :aria-label="$t('轮廓节点{0}',[index+1])" @click.stop @pointerdown.stop="pointerNode($event,'outline',index)" @keydown.stop="keyNode($event,'outline',index)" />
        <template v-for="(wall,index) in geometry.walls" :key="'wall-node-'+index"><circle v-for="end in ['start','end'] as const" :key="end" class="blueprint-node wall-node" :cx="wall[end].x" :cy="wall[end].y" :r="marker" role="button" tabindex="0" :aria-label="$t('墙段{0}端点{1}',[index+1,end])" @click.stop @pointerdown.stop="pointerNode($event,end,index)" @keydown.stop="keyNode($event,end,index)" /></template>
      </template>
      <g v-if="manual&&draft.length&&pointer" pointer-events="none"><line :x1="draft.at(-1)!.x" :y1="draft.at(-1)!.y" :x2="pointer.x" :y2="pointer.y" stroke="#0073d4" stroke-dasharray="4 3" vector-effect="non-scaling-stroke" /><text :x="pointer.x+marker" :y="pointer.y-marker" :font-size="screenUnit*11">{{ distance(draft.at(-1)!,pointer).toFixed(2) }} m</text></g>
      <polyline :points="points(draft)" fill="none" stroke="#0073d4" stroke-width="2" vector-effect="non-scaling-stroke" />
      <circle v-for="(point,i) in draft" :key="i" :cx="point.x" :cy="point.y" :r="marker" fill="#0073d4" stroke="white" stroke-width="1.5" vector-effect="non-scaling-stroke" />
    </svg>
    <div v-if="manual" class="blueprint-manual-status"><p v-if="error" role="alert">{{ error }}</p><template v-if="tool==='outline'"><span>依次点击拐点 · 默认直角 · Alt绘制斜线 · 点回起点闭合</span><button :disabled="draft.length<3" @click="finishOutline">闭合轮廓</button><button v-if="draft.length" @click="draft.pop()">撤回上一点</button></template><span v-else-if="tool==='wall'">点击隔墙起点、终点 · Alt绘制斜墙 · Esc结束</span><span v-else-if="referenceCalibrating">点击参考线两端，在左侧填写实际距离；场地模型保持原尺寸</span><span v-else-if="manualPlacement">{{ manualPlacement.type==='OBSTACLE'?'点击地面放置柱子':'靠近墙线，点击安装门窗' }} · Esc取消</span><span v-else-if="referenceUnlocked">拖动参考图对齐 · 锁定后编辑建筑</span><span v-else>点墙或尺寸数字编辑 · 拖动墙线和构件调整位置</span><label v-if="geometry&&!awaitingScale" class="blueprint-dimension-toggle"><input v-model="showDetailedDimensions" type="checkbox" />详细尺寸</label></div>
    <small v-if="!embedded && nodesVisible && modelStep===2" class="blueprint-canvas-hint">{{ $t('拖动节点贴合原图，方向键微调；修改会同步到三维。') }}</small><small v-else-if="!embedded && !pending && modelStep<=2" class="blueprint-canvas-hint">{{ $t(hints[tool==='scale'&&!image?'outline':tool]) }}</small>
  </section>
</template>

<style scoped>
/* 工具在整幅工作区上方展开，原图与三维同排；没有限高的工具滚动框，校对细节按需展开。 */
.blueprint{position:relative;min-width:0;background:var(--rs-surface,#fff)}
.blueprint-controls{padding:12px 16px;margin:0;border:0;min-width:0;display:grid;gap:10px}
.model-steps{display:flex;gap:8px;border-bottom:1px solid var(--rs-border);padding-bottom:10px;overflow:auto}.model-steps button{flex:1;white-space:nowrap;border:0;background:transparent;color:var(--rs-text-secondary);font:inherit;cursor:pointer}.model-steps [aria-current=step]{color:var(--rs-primary);background:var(--rs-primary-soft);border-radius:4px}.blueprint-mainbar,.blueprint-toolrow{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.blueprint-spacer{flex:1}.blueprint-upload{position:relative;cursor:pointer}.blueprint-upload input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}
.blueprint-upload:focus-within{outline:2px solid var(--rs-primary);outline-offset:2px}
.blueprint-toolrow label{display:flex;align-items:center;gap:8px;font-size:13px}.blueprint-toolrow input{width:100px;padding:7px;border:1px solid var(--rs-border-strong);border-radius:5px;font:inherit}
.blueprint-toolrow button[aria-pressed=true],.blueprint-candidate[aria-pressed=true]{color:var(--rs-primary);border-color:var(--rs-primary);background:var(--rs-primary-soft)}
.blueprint-controls button,.blueprint-upload{font-size:13px;padding:7px 10px}.blueprint-service{margin:0;color:var(--rs-text-secondary);font-size:13px}
.blueprint-review{border-top:1px solid var(--rs-border);padding-top:10px;font-size:13px}.blueprint-review summary{cursor:pointer;color:var(--rs-text);font-weight:600}
.blueprint-review-content{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;padding-top:10px}
.blueprint-review-content p{margin:4px 0 8px}.blueprint-review-content ul{margin:0;padding-left:18px;line-height:1.9}.blueprint-candidate{display:block;width:100%;margin:0 0 6px;text-align:left;border:1px solid var(--rs-border);border-radius:5px;background:var(--rs-surface,#fff);color:var(--rs-text);font:inherit;cursor:pointer}
.blueprint-heading{display:flex;gap:12px;align-items:center;min-height:74px;box-sizing:border-box;padding:10px 12px;font-size:13px}
.blueprint-heading>span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--rs-text-secondary)}.blueprint-heading button{flex-shrink:0;font-size:12px}
.blueprint-node{fill:#fff;stroke:#1267a7;stroke-width:1.5;vector-effect:non-scaling-stroke;cursor:move}.wall-node{fill:#1267a7;stroke:#fff}.blueprint-svg{touch-action:none;display:block;width:100%;height:clamp(420px,62vh,680px);background:#edf1f5;cursor:crosshair}.blueprint-uncertain{cursor:pointer}
.blueprint-manual-tools{display:grid;gap:8px}.blueprint-manual-tools label{font-size:11px}.blueprint-manual-status{position:absolute;z-index:3;left:12px;bottom:12px;right:12px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 10px;border-radius:5px;background:#fffffff2;color:#64748b;font-size:11px;pointer-events:none}.blueprint-manual-status button{pointer-events:auto;padding:5px 8px;border:1px solid #ddd;background:#fff;border-radius:4px;font:inherit}.blueprint-manual-status p{width:100%;margin:0;color:#b73131}
/* 详细尺寸开关留在画布旁，避免用户滚动到侧栏底部；它只改变显示，不修改或保存模型。 */
.blueprint-dimension-toggle{display:inline-flex;align-items:center;gap:4px;margin-left:auto;white-space:nowrap;pointer-events:auto;cursor:pointer}.blueprint-dimension-toggle input{margin:0}.blueprint-wall-dimension{cursor:pointer}
.blueprint-canvas-hint{display:block;padding:8px 12px;color:var(--rs-text-secondary);font-size:12px;line-height:1.6}.editor-error small{display:block}
@media(max-width:650px){.blueprint-review-content{grid-template-columns:minmax(0,1fr)}.blueprint-spacer{display:none}.blueprint-heading{min-height:70px}.blueprint-heading>span{display:none}}
</style>
