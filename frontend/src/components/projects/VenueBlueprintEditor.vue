<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue";
import { calibrateBlueprint, distance, maxOutlinePoints, maxPlanWalls, outlineEdges, projectOnWall, validOutline, type PlanPoint, type VenueGeometry } from "../../venue/blueprint";
import { scaleRecognizedBlueprint, type BlueprintRecognition } from "../../venue/blueprint-recognition";
import { resolveBlueprintScale, type ModelBlueprint } from "../../venue/blueprint-model";
import { round, type VenueDocument } from "../../venue/layout";
import { ApiError } from "../../api/http";

// 本机识别不传原图；仅在用户选择 DeepSeek 时提交当前预览，确认后才把米制几何写入编辑文档。
const props = defineProps<{
  room: VenueDocument["room"]; hasObjects: boolean; disabled: boolean;
  recognizeWithDeepSeek?: (drawing:Blob,signal:AbortSignal) => Promise<ModelBlueprint>;
  deepSeekMessage?: string;
}>();
const emit = defineEmits<{ apply: [room: VenueDocument["room"]]; preview: [room?: VenueDocument["room"]] }>();
type Tool = "scale" | "outline" | "wall" | "opening" | "erase";
const tools = { outline:"描场地轮廓", wall:"画墙段", opening:"留门洞", erase:"移除墙段" } as const;
const hints = {
  scale:"在图纸上点击一段已知长度的两端，再填写实际距离。",
  outline:"沿地面边界依次点击各个拐点，完成后自动生成外围墙。重描轮廓会重建墙段。",
  wall:"点击墙段的起点和终点。墙高取底图中的层高。",
  opening:"沿同一段墙点击门洞两侧，保留门洞两边的墙。",
  erase:"点击要移除的墙段。"
};
const svg = ref<SVGSVGElement>(), tool = ref<Tool>("outline"), draft = ref<PlanPoint[]>([]);
const actual = ref<number>(), thickness = ref(.2), openingWall = ref<number>();
const reading = ref(false), error = ref(""), zoom = ref(1), anchor = ref<PlanPoint>();
const image = ref<{ url: string; name: string; width: number; length: number }>();
const scaled = ref<{ width: number; length: number }>();
const recognition = shallowRef<BlueprintRecognition>();
const drawingBlob = shallowRef<Blob>();
const deepSeekWorking = ref(false), deepSeekDraft = ref(false), modelRequestId = ref("");
// 识别依据保留在当前草稿中，用户确认前不修改方案、家具或共享底图。
const modelResult = shallowRef<ModelBlueprint>();
const scaleSource = ref<"model" | "manual">();
const scaleReview = computed(() => modelResult.value && image.value
  ? resolveBlueprintScale(modelResult.value.dimensions, image.value.width, image.value.length) : undefined);
let modelRequest:AbortController|undefined;
const pending = ref(false), verifiedScale = ref(false);
let disposed = false;
const awaitingScale = computed(() => Boolean(image.value && tool.value === "scale"));
const previewRoom = computed(() => {
  if (!pending.value || !recognition.value || !scaled.value) return;
  const geometry = scaleRecognizedBlueprint(recognition.value, scaled.value.width, scaled.value.length);
  if (geometry) return modelRoom(geometry, scaled.value);
});
watch(previewRoom, room => emit("preview", room));
const bounds = computed(() => {
  if (awaitingScale.value) return image.value!;
  if (scaled.value && !props.hasObjects && !props.room.geometry) return scaled.value;
  return {
    width: Math.max(props.room.width, scaled.value?.width ?? 0),
    length: Math.max(props.room.length, scaled.value?.length ?? 0)
  };
});
const frame = computed(() => {
  const {width, length} = bounds.value;
  const margin = Math.max(width, length) * .04;
  const center = anchor.value ?? {x:width / 2,y:length / 2};
  const w = (width + margin * 2) / zoom.value, h = (length + margin * 2) / zoom.value;
  return {x:center.x-w/2,y:center.y-h/2,w,h};
});
const viewBox = computed(() => Object.values(frame.value).join(" "));
const marker = computed(() => Math.max(frame.value.w,frame.value.h) * .006);
const points = (values: PlanPoint[]) => values.map(p => `${p.x},${p.y}`).join(" ");
const geometry = computed(() => awaitingScale.value ? undefined : previewRoom.value?.geometry ?? props.room.geometry);
const imageSize = computed(() => awaitingScale.value ? image.value : scaled.value ?? image.value);

function useTool(next: Tool) {
  tool.value = next; draft.value = []; openingWall.value = undefined; error.value = "";
}
function fit() { zoom.value = 1; anchor.value = undefined; }
function zoomAt(event: WheelEvent) {
  const point = cursor(event);
  const next = Math.min(16, Math.max(1, zoom.value * (event.deltaY < 0 ? 1.25 : .8)));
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

async function readDrawing(event: Event) {
  const input = event.target as HTMLInputElement, file = input.files?.[0];
  input.value = "";
  if (!file || reading.value || deepSeekWorking.value) return;
  reading.value = true; error.value = "";
  try {
    if (file.size > 20 * 1024 ** 2 || !/\.(pdf|png|jpe?g)$/i.test(file.name)) throw Error("请选择不超过 20 MB 的 PDF、PNG 或 JPG 图纸。");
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
    const preview = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve));
    if (!preview) throw Error("无法生成图纸预览。");
    if (disposed) return;
    if (image.value) URL.revokeObjectURL(image.value.url);
    image.value = {url:URL.createObjectURL(preview),name:file.name,width:canvas.width,length:canvas.height};
    drawingBlob.value=preview; deepSeekDraft.value=false; modelResult.value=undefined; scaleSource.value=undefined;
    recognition.value=undefined; pending.value=false; verifiedScale.value=false;
    scaled.value=undefined; actual.value=undefined; fit(); useTool("scale");
    const detected=await recognize(canvas);
    if (disposed) return;
    if (!detected) { error.value="未识别到闭合场地。可更换清晰图纸，或校准后手动描图。"; return; }
    recognition.value=detected;
    const width=detected.width*detected.metresPerPixel;
    scaled.value={width,length:width*canvas.height/canvas.width};
    pending.value=true; useTool("wall");
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : "图纸读取失败。";
  } finally { reading.value = false; }
}

/** 用户主动提交后才访问模型。失败时保留已有本机草稿，生成结果仍需应用确认。 */
async function analyzeWithDeepSeek() {
  if (!props.recognizeWithDeepSeek || !drawingBlob.value || !image.value || deepSeekWorking.value || props.disabled) return;
  const {width,length}=image.value;
  const controller=new AbortController();
  modelRequest=controller; deepSeekWorking.value=true; error.value="";modelRequestId.value="";
  try {
    const analysis=await props.recognizeWithDeepSeek(drawingBlob.value,controller.signal);
    if (disposed || controller.signal.aborted) return;
    const factor=30/Math.max(width,length);
    const review=resolveBlueprintScale(analysis.dimensions,width,length);
    // 用户手动标定优先；无标定时使用一致的图上尺寸，不再把本机估算冒作识图得到的真实尺寸。
    const automatic=scaleSource.value!=="manual" && review.width!==undefined && review.length!==undefined;
    const size=automatic ? {width:review.width!,length:review.length!} : scaled.value??{width:width*factor,length:length*factor};
    const result:BlueprintRecognition={width:100,length:100,metresPerPixel:size.width/100,geometry:analysis.geometry};
    if(!scaleRecognizedBlueprint(result,size.width,size.length)) throw Error("DeepSeek 未返回可预览的场地轮廓。");
    recognition.value=result; scaled.value=size; deepSeekDraft.value=true; modelResult.value=analysis;
    if(scaleSource.value!=="manual") { verifiedScale.value=automatic && review.rejected.length===0; scaleSource.value=automatic?"model":undefined; }
    pending.value=true; fit(); useTool("wall");
  } catch (cause) {
    if (!controller.signal.aborted) error.value=cause instanceof Error?cause.message:"DeepSeek 识图失败。";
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
  scaled.value=result; verifiedScale.value=true; scaleSource.value="manual"; fit(); useTool(pending.value?"wall":"outline");
}
function modelRoom(geometry: VenueGeometry, size: {width:number; length:number}) {
  // 现有家具保持原米制坐标，采用至少与既有摆放范围相同的画布边界。
  const width=Math.max(1,size.width,props.hasObjects?props.room.width:0), length=Math.max(1,size.length,props.hasObjects?props.room.length:0);
  return {...props.room,width:Math.ceil(width*1000)/1000,length:Math.ceil(length*1000)/1000,
    // 模型层高只在草稿预览与应用时采用，后续手动编辑不能被旧识别结果反复覆盖。
    height:pending.value?(modelResult.value?.height?.metres??props.room.height):props.room.height,
    estimated: image.value ? !verifiedScale.value : props.room.estimated, geometry};
}
/** 校对线使用与底图相同的变换，只做叠图提示，不会生成三维墙。 */
function annotationPoint(point:PlanPoint) {
  const size=awaitingScale.value?image.value:scaled.value;
  return {x:point.x*(size?.width??100)/100,y:point.y*(size?.length??100)/100};
}
function confirmRecognition() {
  if (!previewRoom.value) return;
  emit("apply",previewRoom.value);
  pending.value=false; useTool("wall");
}
function useManual() {
  pending.value=false; useTool("outline");
}
function apply(next: VenueGeometry) {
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
  if (props.disabled || reading.value || deepSeekWorking.value || (pending.value && !awaitingScale.value)) return;
  const position = cursor(event), {width,length} = bounds.value;
  if (position.x < 0 || position.y < 0 || position.x > width || position.y > length) return;
  const point = awaitingScale.value ? position : {x:Math.min(width,round(position.x)),y:Math.min(length,round(position.y))};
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
  if (!wall) { error.value = "请点击要操作的墙段。"; return; }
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
</script>

<template>
  <section class="blueprint" :aria-label="$t('图纸建模')">
    <fieldset class="blueprint-controls" :disabled="disabled || reading || deepSeekWorking">
      <div class="blueprint-file">
        <!-- 文件选择器会重置以支持重复选择，当前图纸名称由已解码的本机预览状态提供。 -->
        <label class="secondary-action blueprint-upload">
          {{ image ? $t("更换图纸") : $t("导入平面图") }}
          <input type="file" :aria-label="$t('导入平面图')" accept=".pdf,.png,.jpg,.jpeg" @change="readDrawing" />
        </label>
        <small aria-live="polite">{{ reading ? $t("正在识别图纸…") : image?.name || $t("导入 PDF 首页、PNG 或 JPG 后自动生成三维草稿") }}</small>
      </div>
      <div class="blueprint-actions blueprint-file">
        <button class="primary-action" type="button" :disabled="!recognizeWithDeepSeek || !image" @click="analyzeWithDeepSeek">{{ $t(deepSeekWorking?'DeepSeek 正在识图…':'用 DeepSeek 识图') }}</button>
        <small role="status">{{ $t(deepSeekWorking ? '复杂图纸可能需要数分钟，请保持页面打开，完成后会生成待核对草稿。' : !recognizeWithDeepSeek ? deepSeekMessage||'DeepSeek 识图尚未配置，请联系管理员。' : !image ? '先导入平面图，再点击识图。' : '点击后将当前图纸预览发送给 DeepSeek，核对草稿后再应用。') }}</small>
      </div>
      <div v-if="awaitingScale" class="blueprint-actions">
        <label class="editor-label">
          {{ $t("两点实际距离（米）") }}
          <input v-model.number="actual" type="number" min=".01" max="300" step=".01" :placeholder="$t('例如 28')" @input="error = ''" />
        </label>
        <button class="primary-action" type="button" :disabled="draft.length !== 2 || !(Number(actual) >= .01 && Number(actual) <= 300)" @click="calibrate">{{ $t("校准比例") }}</button>
        <button v-if="pending" class="secondary-action" type="button" @click="fit(); useTool('wall')">{{ $t("返回识别结果") }}</button>
      </div>
      <div v-else-if="pending" class="blueprint-actions">
        <button class="primary-action" type="button" :disabled="!previewRoom" @click="confirmRecognition">{{ $t("应用识别模型") }}</button>
        <button class="secondary-action" type="button" @click="fit(); useTool('scale')">{{ $t("校准实际尺寸") }}</button>
        <button class="secondary-action" type="button" @click="useManual">{{ $t("改为手动描图") }}</button>
      </div>
      <template v-else>
        <div class="blueprint-actions">
          <button v-for="(label, name) in tools" :key="name" class="secondary-action" type="button" :aria-pressed="tool === name" :disabled="name !== 'outline' && !geometry" @click="useTool(name)">{{ $t(label) }}</button>
          <button v-if="scaled" class="secondary-action" type="button" @click="fit(); useTool('scale')">{{ $t("重新校准") }}</button>
        </div>
        <div class="blueprint-actions" v-if="tool === 'outline' || tool === 'wall'">
          <label class="editor-label">{{ $t("墙厚（米）") }}<input v-model.number="thickness" type="number" min=".02" max="2" step=".01" /></label>
          <button v-if="tool === 'outline'" class="primary-action" type="button" :disabled="draft.length < 3" @click="finishOutline">{{ $t("完成轮廓") }}</button>
        </div>
      </template>
      <div class="blueprint-status">
        <small aria-live="polite" v-if="pending && !awaitingScale">
          <strong v-if="deepSeekDraft">{{ $t("DeepSeek 草稿") }} · </strong>
          {{ verifiedScale ? $t("比例已校准，请对照原图核对轮廓、墙段和开口。") : $t("已生成识别草稿，当前使用估算比例。可先校准实际尺寸，再应用模型。") }}
          <template v-if="recognition?.inferredBoundary">{{ $t("大开口处的地面边界根据相邻墙线补全，请核对。") }}</template>
        </small>
        <small aria-live="polite" v-else>{{ awaitingScale && draft.length === 2 ? $t("已选两点，请填写这段尺寸线标注的实际米数。") : $t(hints[tool === 'scale' && !image ? 'outline' : tool]) }}</small>
        <button v-if="draft.length" class="secondary-action" type="button" @click="draft.pop(); openingWall = undefined">{{ $t("撤回上一点") }}</button>
        <button class="secondary-action" type="button" @click="fit">{{ $t("适合画布") }}</button>
      </div>
      <section v-if="modelResult" class="blueprint-review" :aria-label="$t('识图校对')">
        <p>{{ $t(scaleSource==='manual'?'已手动校准':scaleSource==='model'?'已按主要标注换算':'尺寸尚未校准') }} · {{ $t('画布范围包含图纸留白，不等于厅内净尺寸。') }}</p>
        <p>{{ modelResult.height ? $t('图纸层高：{0} 米',[modelResult.height.metres]) : $t('未识别到明确层高，沿用当前输入，请核对。') }}</p>
        <p v-if="scaleReview?.issue" role="status">{{ $t(scaleReview.issue) }}</p>
        <ul>
          <li v-for="(dimension,index) in modelResult.dimensions" :key="index" :data-dimension-status="scaleReview?.matched.includes(index)?'matched':'review'">
            {{ dimension.scope }}：{{ dimension.text }} · {{ dimension.metres }} m · {{ $t(scaleReview?.matched.includes(index)?'比例一致':'待核对') }}
          </li>
          <li v-for="(item,index) in modelResult.uncertain" :key="`uncertain-${index}`">{{ $t('待确认，未生成墙：') }}{{ item.label }}</li>
        </ul>
        <small>{{ $t('蓝色为实体墙，橙色虚线为尺寸依据，紫色虚线为待确认构件；核对后再应用。') }}</small>
      </section>
      <p v-if="error" class="editor-error" role="alert">{{ $t(error) }}</p>
      <small v-if="error && modelRequestId">{{ $t('请求编号：') }}{{ modelRequestId }}</small>
    </fieldset>
    <svg ref="svg" class="blueprint-svg" :viewBox="viewBox" :aria-label="$t('场地图纸描绘画布')" role="img" @click="pick" @wheel.prevent="zoomAt">
      <rect :width="bounds.width" :height="bounds.length" fill="white" />
      <image v-if="image && imageSize" :href="image.url" :width="imageSize.width" :height="imageSize.length" opacity=".85" />
      <polygon v-if="geometry" :points="points(geometry.outline)" fill="#4e82a119" stroke="#0073d4" stroke-width="1" vector-effect="non-scaling-stroke" />
      <line v-for="(wall, index) in geometry?.walls" :key="index" :x1="wall.start.x" :y1="wall.start.y" :x2="wall.end.x" :y2="wall.end.y"
        :stroke="openingWall === index ? '#e28c23' : '#235171'" :stroke-width="wall.thickness" opacity=".78" />
      <template v-if="modelResult">
        <line v-for="(dimension,index) in modelResult.dimensions" :key="`dimension-${index}`" :x1="annotationPoint(dimension.start).x" :y1="annotationPoint(dimension.start).y" :x2="annotationPoint(dimension.end).x" :y2="annotationPoint(dimension.end).y" stroke="#b96312" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"><title>{{ dimension.scope }}：{{ dimension.text }}</title></line>
        <line v-for="(item,index) in modelResult.uncertain" :key="`uncertain-${index}`" :x1="annotationPoint(item.start).x" :y1="annotationPoint(item.start).y" :x2="annotationPoint(item.end).x" :y2="annotationPoint(item.end).y" stroke="#8545a3" stroke-width="2" stroke-dasharray="3 4" vector-effect="non-scaling-stroke"><title>{{ item.label }}</title></line>
      </template>
      <polyline :points="points(draft)" fill="none" stroke="#0073d4" stroke-width="2" vector-effect="non-scaling-stroke" />
      <circle v-for="(point, i) in draft" :key="i" :cx="point.x" :cy="point.y" :r="marker" fill="#0073d4" stroke="white" stroke-width="1.5" vector-effect="non-scaling-stroke" />
    </svg>
  </section>
</template>

<style scoped>
/* 参考图保持等比例；滚轮对准指针放大尺寸线和小门洞。 */
.blueprint { min-width:0; background:var(--rs-surface, #fff); }
.blueprint-controls { padding:12px 16px; margin:0; border:0; display:grid; gap:10px; }
.blueprint-review { padding:10px;border:1px solid var(--rs-border,#d9e1ec);font-size:var(--rs-font-size-body); }
.blueprint-review p { margin:0 0 6px; }
.blueprint-review ul { margin:6px 0;padding-left:20px;max-height:150px;overflow:auto; }
.blueprint-review [data-dimension-status=review] { color:var(--rs-text-secondary,#506375); }
.blueprint-file,.blueprint-actions,.blueprint-status { display:flex; flex-wrap:wrap; align-items:end; gap:8px 12px; }
.blueprint-controls .editor-label { margin:0; max-width:100%; }
.blueprint-controls input[type=number] { width:148px; max-width:100%; border:1px solid var(--rs-border-strong,#9cabb9); }
.blueprint-controls input[type=number]::placeholder { color:var(--rs-text-secondary,#506375); opacity:1; }
.blueprint-upload { position:relative; cursor:pointer; font-size:var(--rs-font-size-body); padding:6px 10px; }
.blueprint-upload input { position:absolute; inset:0; width:100%; height:100%; opacity:0; cursor:pointer; }
.blueprint-upload:focus-within { outline:2px solid var(--rs-primary,#0073d4); outline-offset:2px; }
.blueprint-file { align-items:center; }
.blueprint-controls button { font-size:var(--rs-font-size-body); padding:6px 10px; }
.blueprint-controls button[aria-pressed=true] { border-color:#0073d4; color:#005d9c; }
.blueprint-status { align-items:center; }
.blueprint-controls small { color:var(--rs-text-secondary); overflow-wrap:anywhere; }
.blueprint-svg { display:block; width:100%; height:clamp(420px,62vh,680px); background:#e7edf2; cursor:crosshair; }
</style>
