<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { translateUi } from "../locales";
// 语言只作用于日期和操作提示，不改变业务状态值、记录正文或提交数据。

import { activityLocation, sectionLabels, useWorkspaceTrail, workspaceReturn, workspaceSection } from "../composables/useWorkspaceNavigation";
import { computed, nextTick, provide, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { ElMessageBox } from "element-plus";
import { ApiError, apiRequest } from "../api/http";
import { projectApi } from "../api/projects";
import { activityApi } from "../api/activities";
import { toggleArtTheme } from "../composables/useArtTheme";
import { venueLayoutApi, type VenueLayoutView } from "../api/venue-layouts";
import { useAuthStore } from "../stores/auth";
import { useEditorDraft } from "../composables/useEditorDraft";
import { useFormDraft } from "../composables/useFormDraft";
import ArtIcon from "../components/art/ArtIcon.vue";
import FormDraftNotice from "../components/FormDraftNotice.vue";
import ResourcePicker from "../components/projects/ResourcePicker.vue";
import VenueAssetGlyph from "../components/projects/VenueAssetGlyph.vue";
import { createVenueProgress, venueProgressKey } from "../venue/progress";
import VenueOperationProgress from "../components/projects/VenueOperationProgress.vue";
import VenueEditPanel from "../components/projects/VenueEditPanel.vue";
import { alignToReference, arrayCopies, assemblyDocument, expandGroups, placeAssembly, replaceObjects, selectionBounds, syncMaterials, type Alignment, type ArrayOptions, type EditScope } from "../venue/editing";
import VenueSelectionTools from "../components/projects/VenueSelectionTools.vue";
import VenuePlanCanvas from "../components/projects/VenuePlanCanvas.vue";
import VenueBuildingPanel from "../components/projects/VenueBuildingPanel.vue";
import type { PlanPoint } from "../venue/blueprint";
import VenueBlueprintEditor from "../components/projects/VenueBlueprintEditor.vue";
import VenueRenderPanel from "../components/projects/VenueRenderPanel.vue";
import { MIN_VIEW_SCALE, MAX_VIEW_SCALE } from "../venue/navigation";
import { outlineArea } from "../venue/blueprint";
import type { VenueDocument, VenueDragPose } from "../venue/layout";
import type { VenueCamera } from "../venue/camera";
import { copyDocument, createObject, isStructure, csvValue, downloadBlob, escapeXml, generateBatch, inventory, layoutIssues, layoutSvg, newDocument, newId, objectPresets, outside, patternLabels, round, type BatchOptions, type ObjectType, type VenueObject } from "../venue/layout";
import { venuePlanPng } from "../venue/export";
import { parseObj } from "../venue/model";
import { distribute, type VenueModel } from "../venue/layout";
import { mountOpening } from "../venue/structure";
import type { ModelDraft } from '../venue/model-draft';
import { supportHeight, type DistanceGuide } from "../venue/measurement";
import { footprintDepth, MAX_SCREEN_CURVE } from "../venue/screen-curve";
import "../styles/editors.css";
import "../styles/venue-studio.css";

/** 场地底图和活动方案沿用各自权限；所有编辑修改同一文档，导出在本机生成而不上传个人桌签。 */
const ThreePreview = defineAsyncComponent(() => import("../components/projects/VenueThreePreview.vue"));
// 阶段仅组织界面，二维、三维和云端提交始终使用同一份业务方案。
type Stage = "venue" | "model" | "place" | "render" | "export";
const stage=ref<Stage>("venue");
const progress=createVenueProgress();provide(venueProgressKey,progress);
// 独立工作页默认以二维为主；小窗三维与主视图共享同一份方案，不重新创建模型。
const studio=ref<HTMLElement>(),focusMode=ref(false),viewMode=ref<'both'|'plan'|'three'>('plan'),split=ref(58);
const compactMedia=window.matchMedia('(max-width:760px)');
const miniPreview=ref(true),inspectorOpen=ref(!compactMedia.matches),miniPreviewTarget=ref<HTMLElement>();
// 布置模式把小窗停靠到属性栏，避免三维预览挡住二维放置区域。
const miniDocked=computed(()=>miniPreview.value&&viewMode.value==='plan'&&inspectorOpen.value&&['place','venue'].includes(stage.value));
const libraryOpen=ref(true),itemSearch=ref(''),objectSearch=ref(''),measuring=ref(false),placing=ref(false),transformMode=ref<'translate'|'rotate'>('translate'),elevationOnly=ref(false),placementRotation=ref(0),repeatPlacement=ref(false),placementBottom=ref<number>(),placementPose=ref<{x:number;y:number;bottom:number}>();
let draggingAsset=false,assetDropped=false;
// 编辑显示状态不进入方案、个人草稿或导出；保存/撤销仍只处理业务文档。
const hiddenIds=ref<string[]>([]),isolatedIds=ref<string[]>([]),referenceId=ref('');
const inspectorMode=ref<'properties'|'arrange'|'replace'|'material'|'assembly'>('properties');
const operationTitles={properties:'物品属性',arrange:'对齐与阵列',replace:'同类物品替换',material:'材质同步',assembly:'保存组合素材'};
const arrayPreview=ref<VenueObject[]>([]),assemblySource=ref<VenueObject[]>([]);

// 主分类各有明确职责，搜索只覆盖当前分类，舞台设备不再重复出现在家具布置里。
const catalogCategories=computed(()=>studioCategory.value==='stage'?['舞台设备']:['常用家具','其他']);
const visibleTypes=computed(()=>{
  const categories=stage.value==='model'?['固定设施']:itemSearch.value.trim()?catalogCategories.value:[itemCategory.value];
  return categories.flatMap(category=>itemCategories[category]??[]).filter(type=>objectPresets[type].label.includes(itemSearch.value.trim()));
});
const placingObject=computed(()=>placing.value?createObject(itemType.value,0,0,{width:itemWidth.value,length:itemLength.value,height:itemHeight.value,color:itemColor.value,rotation:placementRotation.value,screenCurve:itemTemplate.value?.screenCurve,...(placementBottom.value!==undefined?{bottom:placementBottom.value}:itemTemplate.value?.bottom!==undefined?{bottom:itemTemplate.value.bottom}:{})}):undefined);
// 分类导航只改变工作面板，二维与三维始终编辑同一文档；常用工具不再占据多行工具栏。
type StudioCategory='building'|'furniture'|'stage'|'arrange'|'mine';
const studioCategory=ref<StudioCategory>('building'),leftPanelOpen=ref(true),buildingTask=ref(false),arrangeMode=ref<'batch'|'names'>('batch'),drawingName=ref('');
const buildingPanel=ref<{pick:(point:PlanPoint,wall?:number)=>void;escape:()=>void}>(),buildingPreview=ref<VenueDocument>(),buildingPreviewActive=ref(false),buildingPlacement=ref<Partial<VenueObject>>(),buildingBoundary=ref<number>();
const selectedWall=ref<number>(),wallControlsTarget=ref<HTMLElement>(),exportPreviewTarget=ref<HTMLElement>();
const planEditor=ref<{fit:()=>void;zoom:(factor:number)=>void;setScale:(value:number)=>void;focus:()=>void;dragPreview:(event:DragEvent)=>void;dropAt:(event:DragEvent)=>void;scale:number}>();
const blueprintEditor=ref<{fit:()=>void;zoom:(factor:number)=>void;scale:number;pickWall:(index?:number)=>void;discardRecognition:()=>void;cancelAction:()=>void;selectTool:(tool:'outline'|'wall'|'inspect')=>void;readDrawing:(event:Event)=>Promise<void>}>();
// 手机的资源与属性共用底部位置，一次只展开一个；窗口变窄时同步收起属性卡片。
function studioMediaChanged(event:MediaQueryListEvent){inspectorOpen.value=!event.matches;}
// 保存按钮短暂禁用会使焦点落到body；仍接收编辑器快捷键，但不拦截外部弹窗的键盘事件。
function editorKey(event:KeyboardEvent){if(event.target===window.document.body||studio.value?.contains(event.target as Node))key(event);}
onMounted(()=>{compactMedia.addEventListener('change',studioMediaChanged);window.addEventListener('keydown',editorKey);});
onBeforeUnmount(()=>{compactMedia.removeEventListener('change',studioMediaChanged);window.removeEventListener('keydown',editorKey);});
watch(inspectorOpen,value=>{if(value&&compactMedia.matches)leftPanelOpen.value=false;});
watch(leftPanelOpen,value=>{if(value&&compactMedia.matches)inspectorOpen.value=false;});
const editorStage=ref<'model'|'place'>('model');
const canvasScale=computed(()=>Math.round((viewMode.value==='three'?threePreview.value?.scale??1:stage.value==='model'?blueprintEditor.value?.scale??1:planEditor.value?.scale??1)*100));
watch(stage,value=>{if(value==='model'||value==='place')editorStage.value=value;});
function openCategory(value:StudioCategory){
  const leavingModel=stage.value==='model'&&value!=='building';studioCategory.value=value;leftPanelOpen.value=true;buildingTask.value=false;
  openStage(value==='building'?'model':'place');if(value==='building')viewMode.value=compactMedia.matches?'plan':'both';else if(leavingModel)viewMode.value='plan';
  itemSearch.value='';itemCategory.value=value==='stage'?'舞台设备':value==='building'?'固定设施':'常用家具';
  libraryOpen.value=value==='furniture'||value==='stage';if(compactMedia.matches)inspectorOpen.value=false;
}
async function buildingTool(tool:'outline'|'wall'|'inspect'){
  if(!canEdit.value||busy.value)return;openCategory('building');buildingTask.value=false;await nextTick();blueprintEditor.value?.selectTool(tool);
}
async function importDrawing(event:Event){buildingPanel.value?.escape();buildingPreview.value=undefined;buildingPreviewActive.value=false;buildingPlacement.value=undefined;viewMode.value='plan';drawingName.value=(event.target as HTMLInputElement).files?.[0]?.name||'';openCategory('building');buildingTask.value=true;await nextTick();await blueprintEditor.value?.readDrawing(event);}
function zoomCanvas(factor:number){(viewMode.value==='three'?threePreview.value:stage.value==='model'?blueprintEditor.value:planEditor.value)?.zoom(factor);}
// 绝对倍率交给各画布处理，连续拖动滑杆不会与进行中的镜头动画叠乘。
function setCanvasScale(value:number){if(viewMode.value==='three')threePreview.value?.setScale(value/100);else if(stage.value==='model')blueprintEditor.value?.zoom(value/canvasScale.value);else planEditor.value?.setScale(value/100);}
function fitCanvas(){(viewMode.value==='three'?threePreview.value:stage.value==='model'?blueprintEditor.value:planEditor.value)?.fit();}
function closeOutput(){openStage(editorStage.value);}
// 原生菜单保持单个展开；选中操作、点外部或按Esc后收起，不挡住后续画布操作。
function closeMenus(event?:MouseEvent){
  const target=event?.target as HTMLElement|undefined,summary=target?.closest('summary'),active=summary?.closest('details.studio-menu');
  if(target?.closest('.studio-menu input,.studio-menu select,.studio-menu label'))return;
  studio.value?.querySelectorAll('details.studio-menu[open]').forEach(menu=>{if(menu!==active)menu.removeAttribute('open');});
}
async function fullscreen(view:'both'|'plan'|'three') {
  viewMode.value=view;focusMode.value=true;
  try {if(!window.document.fullscreenElement)await studio.value?.requestFullscreen?.();}catch{/* 浏览器限制全屏时仍保留铺满窗口的工作台。 */}
}
function leaveFullscreen(){focusMode.value=false;if(window.document.fullscreenElement===studio.value)void window.document.exitFullscreen();}
function fullscreenChanged(){if(!window.document.fullscreenElement)focusMode.value=false;}
function resizeSplit(event:PointerEvent){
  const handle=event.currentTarget as HTMLElement,rect=handle.parentElement!.getBoundingClientRect();
  handle.setPointerCapture(event.pointerId);
  const move=(e:PointerEvent)=>{split.value=Math.max(25,Math.min(75,Math.round((e.clientX-rect.left)/rect.width*100)));};
  const end=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',end);handle.removeEventListener('pointercancel',end);};
  handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',end);handle.addEventListener('pointercancel',end);
}
function startPlace(type:ObjectType){if(!canEdit.value||busy.value)return;if(compactMedia.matches){leftPanelOpen.value=false;inspectorOpen.value=false;}if(stage.value==='model')viewMode.value='plan';preset(type);placementRotation.value=0;placementBottom.value=undefined;placementPose.value=undefined;placing.value=true;measuring.value=false;panel.value='object';if(!compactMedia.matches)inspectorOpen.value=true;void nextTick(()=>studio.value?.focus({preventScroll:true}));}
function placeAt(x:number,y:number,bottom?:number,repeat=false){
  if(!Number.isInteger(quantity.value)||quantity.value<1||quantity.value>300||!itemName.value.trim()||itemName.value.trim().length>100||!Number.isInteger(itemSeats.value)||itemSeats.value<0||itemSeats.value>100||![itemWidth.value,itemLength.value,itemHeight.value].every(v=>Number.isFinite(v)&&v>=.02)){error.value='请检查物品名称、尺寸和数量（1至300件）。';return;}
  const w=itemWidth.value,l=itemType.value==='ROUND_TABLE'?w:itemLength.value;
  // 普通构件保留类型默认窗台与门扇；只有明确选中预设才覆盖这些结构参数。
  let items=Array.from({length:quantity.value},(_,i)=>createObject(itemType.value,round(x+i*(w+.3)),y,{width:w,length:l,height:itemHeight.value,rotation:placementRotation.value,...(itemTemplate.value?{bottom:itemTemplate.value.bottom,opening:itemTemplate.value.opening?copyDocument(itemTemplate.value.opening):undefined}:{}),visual:itemTemplate.value?.visual?copyDocument(itemTemplate.value.visual):undefined,screenCurve:itemTemplate.value?.screenCurve,label:itemName.value,definitionName:itemName.value,color:itemColor.value,seats:itemSeats.value,shape:itemShape.value,model:itemModel.value?copyDocument(itemModel.value):undefined}));
  // 新摆放的小物品可自动落在完整承托的桌台上；已有悬挂高度不在平移时重算。
  if(!['DOOR','WINDOW'].includes(itemType.value))items.forEach(item=>{item.bottom=placementBottom.value??bottom??itemTemplate.value?.bottom??(snap.value?supportHeight(item,document.value.objects):0);});
  if(['DOOR','WINDOW'].includes(itemType.value)){
    const mounted=items.map(item=>mountOpening(item,document.value));
    if(mounted.some(item=>!item)){error.value='请靠近一段足够宽的墙放置门窗。';return;}
    items.splice(0,items.length,...mounted as VenueObject[]);
  }
  if(assemblySource.value.length)items=Array.from({length:quantity.value},(_,i)=>placeAssembly(assemblySource.value,x+i*(w+.3),y,placementRotation.value,placementBottom.value??bottom??0)).flat();
  if(append(items)){inspectorMode.value='properties';placing.value=repeat||repeatPlacement.value;panel.value='object';inspectorOpen.value=!placing.value;if(compactMedia.matches)leftPanelOpen.value=false;}
}
/** 拖动期间不展开侧栏或改变画布尺寸，避免目标在指针下面漂移；松手后再联动属性。
 * 拖入、点击摆放共用预设和吸附路径；移动中的预览不写文档，放下才产生一次可撤销修改。 */
function beginAssetDrag(event:DragEvent,type:ObjectType){
  if(!canEdit.value||busy.value){event.preventDefault();return;}
  preset(type);placementRotation.value=0;placementBottom.value=undefined;placementPose.value=undefined;placing.value=true;draggingAsset=true;assetDropped=false;
  event.dataTransfer?.setData('application/x-runshang-venue-object',type);if(event.dataTransfer)event.dataTransfer.effectAllowed='copy';
}
function dragAssetOver(event:DragEvent){
  if(!draggingAsset)return;const target=event.target as HTMLElement;
  if(!target.closest('.plan-svg,.three-host canvas'))return;event.preventDefault();if(event.dataTransfer)event.dataTransfer.dropEffect='copy';
  if(viewMode.value==='three')threePreview.value?.dragPreview(event);else planEditor.value?.dragPreview(event);
}
function dropAsset(event:DragEvent){
  if(!draggingAsset||!(event.target as HTMLElement).closest('.plan-svg,.three-host canvas'))return;event.preventDefault();assetDropped=true;
  if(viewMode.value==='three')threePreview.value?.dropAt(event);else planEditor.value?.dropAt(event);
}
function endAssetDrag(){if(draggingAsset&&!assetDropped)placing.value=false;draggingAsset=false;}
function focusSelection(){(viewMode.value==='three'?threePreview.value:planEditor.value)?.focus();}
function selectionAction(action:'move'|'rotate'|'elevate'|'copy'|'delete'|'lock'|'focus'|'arrange'|'replace'|'material'|'assembly'|'hide'|'isolate'){
  if(action==='focus'){focusSelection();return;}if(action==='hide'){hideSelection();return;}if(action==='isolate'){isolateSelection();return;}if(['arrange','replace','material','assembly'].includes(action)){openOperation(action as 'arrange'|'replace'|'material'|'assembly');return;}if(!canEdit.value||busy.value||!selected.value||stage.value==='place'&&isStructure(selected.value))return;
  if(action==='copy')duplicate();else if(action==='delete')remove();else if(action==='lock'){const locked=!selected.value.locked;mutate(()=>selectedObjects.value.forEach(o=>o.locked=locked));}
  else if(action==='rotate'){measuring.value=false;selectionMode.value=true;placing.value=false;if(viewMode.value==='three'){transformMode.value='rotate';elevationOnly.value=false;}else rotate(90);}
  else{measuring.value=false;selectionMode.value=true;placing.value=false;transformMode.value='translate';elevationOnly.value=action==='elevate';if(elevationOnly.value)viewMode.value='three';}
}
async function changeDistance(guide:DistanceGuide){
  if(!canEdit.value||!selected.value||selected.value.locked)return;
  try {
    const result=await ElMessageBox.prompt(`${guide.label}（边缘净距，米）`,'设置距离',{inputValue:guide.distance.toFixed(2),inputValidator:v=>/^(?:\d+\.?\d*|\.\d+)$/.test(v.trim())&&Number(v)>=0&&Number(v)<=300||'请输入0至300米',confirmButtonText:'应用',cancelButtonText:'取消'});
    const delta=guide.direction*(guide.distance-Number(result.value)),normal=guide.normal??(guide.axis==='x'?[1,0]:[0,1]);
    const items=selectedObjects.value.filter(o=>!o.locked).map(o=>({...o,x:round(o.x+normal[0]!*delta),y:round(o.y+normal[1]!*delta)}));
    if(items.some(o=>outside(o,document.value))){error.value='调整后会超出场地，请减少距离。';return;}
    mutate(()=>{const positions=new Map(items.map(o=>[o.id,o]));document.value.objects.forEach(o=>{const p=positions.get(o.id);if(p){o.x=p.x;o.y=p.y;}});});
  }catch{/* 取消输入不改变位置。 */}
}
const modelReady=ref(false),renderCamera=ref<VenueCamera|null>(null);
const modelComplete=computed(()=>(!buildingTask.value||modelReady.value)&&!blueprintPreview.value&&!document.value.room.estimated&&!!document.value.room.geometry&&!issues.value.some(i=>i.blocking));
// 模式切换不再强制先保存；未校准轮廓和未应用草稿仍由统一保存、渲染校验阻断。
function reuseModel(){if(document.value.room.geometry&&!document.value.room.estimated){modelReady.value=true;openCategory('furniture');}}
const blueprintOpen=computed(()=>stage.value==="model");
// 切换阶段清理上一步的完成提示，避免旧成功条一直挤占工作区。
function openStage(value:Stage) {if(value!=='model'){buildingPanel.value?.escape();buildingPreviewActive.value=false;buildingPreview.value=undefined;buildingPlacement.value=undefined;}if(value!=='place')measuring.value=false;if(value!=='model')selectedWall.value=undefined;message.value="";placing.value=false;libraryOpen.value=false;if(value!=="place"){previewItems.value=[];arrayPreview.value=[];}inspectorMode.value='properties';stage.value=value;if(value==="model"){panel.value="room";selectedIds.value=[];}if(value==="place")panel.value="object";if(value==="export")panel.value="inventory";}

// 自动识别仅更新预览；确认时才写入方案，沿用原有撤销和保存流程。
const blueprintPreview = ref<VenueDocument["room"]>();
const blueprintObjects=ref<VenueObject[]>([]),replaceBlueprintColumns=ref(false);
const deepSeekAvailable=ref(false),deepSeekMessage=ref("正在检查 DeepSeek 识图服务…");
const route = useRoute(), auth = useAuthStore(), project = String(route.params.project || ""), activity = String(route.params.activity || ""), resourceId = String(route.params.id || "");
const activityMode = Boolean(project), document = ref(newDocument()), state = ref<VenueLayoutView>();
const selectedIds = ref<string[]>([]), busy = ref(false), loading = ref(true), error = ref(""), message = ref(""), canEdit = ref(false), activityName = ref("");
const switchingVenue=ref(false);
// 只读员工不触发识图；能力检查失败时保留入口和原因，允许主动重查。
async function checkDeepSeek() {
  deepSeekAvailable.value=false;
  if(!canEdit.value) {deepSeekMessage.value="当前方案只读，不能提交图纸识别。";return;}
  deepSeekMessage.value="正在检查 DeepSeek 识图服务…";
  try {deepSeekAvailable.value=await venueLayoutApi.deepSeekAvailable();deepSeekMessage.value=deepSeekAvailable.value?"导入图纸后可用 DeepSeek 识图，核对草稿后再应用。":"DeepSeek 识图尚未配置，请联系管理员；仍可手动建模。";}
  catch {deepSeekMessage.value="暂时无法读取识图服务状态，请重新检查；仍可手动建模。";}
}
watch(canEdit,checkDeepSeek);
const panel = ref<"room" | "library" | "object" | "batch" | "names" | "inventory">("room"), selectionMode = ref(true), snap = ref(true), labels = ref(true), chosenVenue = ref<string | null>(null), templateId = ref("");
// 从添加切到属性时回到工具栏顶部，避免复用旧滚动位置后把名称和页签藏在上方。
const tools=ref<HTMLElement>(),modelControls=ref<HTMLElement>(),renderPreviewTarget=ref<HTMLElement>();
// 只在方案或建模预览变化时重建三维投影，缩放与面板动画不触发整场对象重建。
const threeDocument=computed(() => buildingPreview.value??({...document.value,room:blueprintOpen.value && blueprintPreview.value ? blueprintPreview.value : document.value.room,objects:[...document.value.objects.filter(item=>!blueprintOpen.value || !blueprintPreview.value || !replaceBlueprintColumns.value || item.definitionName!=='图纸识别固定柱'),...previewObjects.value,...(blueprintOpen.value?blueprintObjects.value:[])]}));
const threePreview=ref<{exportImage:()=>Promise<void>;fit:()=>void;zoom:(factor:number)=>void;setScale:(value:number)=>void;focus:()=>void;dragPreview:(event:DragEvent)=>void;dropAt:(event:DragEvent)=>void;scale:number}>();
// 分类只组织已有物品，不改变添加、排布和活动快照的数据规则。
const itemCategory=ref("常用家具");
const itemCategories:Record<string,ObjectType[]>={"常用家具":["TABLE","ROUND_TABLE","CHAIR","SOFA","COFFEE_TABLE"],"舞台设备":["STAGE","LECTERN","SCREEN","SPEAKER","BOOTH","CHECKIN","BACKDROP","TRUSS"],"固定设施":["OBSTACLE","DOOR","WINDOW","EXIT"],"其他":["NAMEPLATE","EXIT","CUSTOM"]};
watch([stage,panel],()=>{if(tools.value)tools.value.scrollTop=0;},{flush:"post"});
const area = ref(216), ratio = ref(1.5), names = ref(""), namePrefix = ref("嘉宾"), nameWidth = ref(.25), nameLength = ref(.1), nameHeight = ref(.12), nameColor = ref("#e1bb62");
const itemName=ref("长桌"), itemShape=ref<"box"|"cylinder"|"ellipsoid">("box"), itemColor=ref("#b8a48a"), itemSeats=ref(0), itemModel=ref<VenueModel>();
const rosterRows=ref<{id:string;name:string}[]>([]), rosterSource=ref("");
const assetUrls=ref<Record<string,string>>({}),visualError=ref('');let visualVersion=0;
async function refreshVisuals(){
  const version=++visualVersion,venue=chosenVenue.value;visualError.value='';if(!venue)return;
  for(const id of new Set(document.value.objects.flatMap(o=>o.visual?[o.visual.assetId]:[]))) {
    if(assetUrls.value[id])continue;
    try{const result=await venueLayoutApi.visual(id,venue,project,activity);if(version!==visualVersion)return;assetUrls.value[id]=result.url;}
    catch{if(version===visualVersion)visualError.value='主视觉暂未读取，请重试。';}
  }
}
watch(()=>`${chosenVenue.value}:${document.value.objects.map(o=>o.visual?.assetId||'').join(',')}`,()=>void refreshVisuals());
// 描图恢复沿用同一私有素材接口，草稿仅保留标识，读取时重新检查场地和活动权限。
async function saveDrawing(image:Blob){return venueLayoutApi.uploadVisual(chosenVenue.value!,project,activity,new File([image],'drawing.jpg',{type:'image/jpeg'}));}
async function loadDrawing(id:string){return venueLayoutApi.visual(id,chosenVenue.value!,project,activity);}
async function uploadVisual(event:Event){
  const input=event.target as HTMLInputElement,file=input.files?.[0],id=selected.value?.id,venue=chosenVenue.value;
  if(!file||!id||!venue||!canEdit.value)return;
  visualError.value='';
  if(file.size>30*1024*1024){visualError.value='请选择不超过30MB的PNG或JPG主视觉';input.value='';return;}
  await run(async()=>{const operation=progress.start('上传主视觉',['传输并安全处理图片','生成场地预览']);try{await operation.step(0);const asset=await venueLayoutApi.uploadVisual(venue,project,activity,file);await operation.step(1);const target=document.value.objects.find(o=>o.id===id);if(!target||chosenVenue.value!==venue)return;mutateVisual(target,asset);operation.finish('主视觉已上传');}catch(cause){operation.fail(cause instanceof Error?cause.message:'主视觉上传失败');throw cause;}},false);input.value='';
}
/** 弧度只改选中屏幕；占地越界时保留原形状，合法值可随方案保存和撤销。 */
function changeScreenCurve(input:HTMLInputElement){
  const item=selected.value;
  if(!item||item.type!=='SCREEN'||!canEdit.value||busy.value)return;
  const value=input.valueAsNumber,previous=item.screenCurve??0;
  if(!Number.isFinite(value)||Math.abs(value)>MAX_SCREEN_CURVE){
    error.value='屏幕弧度请输入 -120 至 120 度。';input.value=String(previous);return;
  }
  if(outside({...item,screenCurve:value},document.value)){
    error.value='弧形屏幕会超出场地边界，请移动屏幕或减小弧度。';input.value=String(previous);return;
  }
  error.value='';
  if(previous!==value)mutate(()=>{if(value)item.screenCurve=value;else delete item.screenCurve;});
}
function mutateVisual(target:VenueObject,asset:{id:string;url:string}){
  // 上传期间其它控件禁用；素材落入同一次可撤销的文档修改，旧图保留为私有不可变版本。
  checkpoint();target.visual={assetId:asset.id,fit:'contain',brightness:target.type==='SCREEN'?1:0};assetUrls.value[asset.id]=asset.url;
}
const previewItems=ref<VenueObject[]>([]);
// 已保存物品沿用主视觉和门窗属性，复用时只生成新对象ID与摆放坐标。
const itemTemplate=ref<VenueObject>();
const savedItems=computed(()=>state.value?.templates.filter(t=>t.name.startsWith('物品：')&&t.name.includes(itemSearch.value.trim())&&(stage.value!=='model'||t.document.objects.every(isStructure)))??[]);
const itemType = ref<ObjectType>("TABLE"), quantity = ref(1), itemWidth = ref(1.8), itemLength = ref(.6), itemHeight = ref(.75);
const batchByPeople=ref(false),batchPeople=ref(80),stageDirection=ref('top');
const batch = ref<BatchOptions>({ pattern:"CLASSROOM",rows:4,columns:3,startX:2,startY:3,gapX:1,gapY:1.3,width:1.8,length:.6,height:.75,chairs:3,gapMode:"seating",aisleWidth:1.2 });
watch(batch,()=>{previewItems.value=[];},{deep:true});
const undoStack = ref<string[]>([]), redoStack = ref<string[]>([]);
const dragPoses=shallowRef<ReadonlyMap<string,VenueDragPose>>();
let dragDocument:VenueDocument|undefined;
const { dirty, reset, confirmDiscard } = useEditorDraft(() => ({venueId:chosenVenue.value,document:document.value}));
// 自动存储的是本人的可恢复草稿；只有明确保存才更新共享底图或活动正式方案。
const modelingDraft=ref<ModelDraft>(),modelingRestore=ref<ModelDraft>();
const personalDraft=useFormDraft({
  key:()=>`venue-layout:${chosenVenue.value}${activityMode?`:${project}:${activity}`:''}`,
  value:()=>({venueId:chosenVenue.value,document:document.value,modeling:modelingDraft.value,baseRevision:state.value?.revision??0}),
  apply:value=>{checkpoint();document.value=copyDocument(value.document);modelingDraft.value=value.modeling;modelingRestore.value=value.modeling?copyDocument(value.modeling):undefined;if(value.modeling){openStage('model');studioCategory.value='building';buildingTask.value=true;leftPanelOpen.value=true;}chosenVenue.value=value.venueId;if(state.value)state.value.revision=value.baseRevision;selectedIds.value=[];modelReady.value=!!value.document.room.geometry&&!value.document.room.estimated;},
});
const structureCount=computed(()=>document.value.objects.filter(isStructure).length);
const sceneGroups=computed(()=>[{name:'固定建筑',items:document.value.objects.filter(isStructure)},{name:'活动布置',items:document.value.objects.filter(o=>!isStructure(o))}].map(g=>({...g,items:g.items.filter(o=>o.label.includes(objectSearch.value.trim()))})));
const hiddenForView=computed(()=>document.value.objects.filter(o=>hiddenIds.value.includes(o.id)||isolatedIds.value.length>0&&!isolatedIds.value.includes(o.id)).map(o=>o.id));
const activeReference=computed(()=>selectedIds.value.includes(referenceId.value)?referenceId.value:selectedIds.value[0]||'');
const assemblyTemplates=computed(()=>state.value?.templates.filter(t=>t.name.startsWith('组合：')&&t.document.objects.length>=2&&t.name.includes(itemSearch.value.trim()))||[]);
const previewObjects=computed(()=>[...previewItems.value,...arrayPreview.value]);
const assemblyLocal=computed(()=>assemblySource.value.length?placeAssembly(assemblySource.value,0,0,0,0,false):[]);
// 仅清理实际失效的状态；点选或松手时避免空预览和不变的隐藏列表触发三维重建。
watch(selectedIds,()=>{if(arrayPreview.value.length)arrayPreview.value=[];if(!selectedIds.value.length)inspectorMode.value='properties';});
watch(document,()=>{
  if(arrayPreview.value.length)arrayPreview.value=[];
  if(!hiddenIds.value.length&&!isolatedIds.value.length)return;
  const ids=new Set(document.value.objects.map(o=>o.id));
  const hidden=hiddenIds.value.filter(id=>ids.has(id)),isolated=isolatedIds.value.filter(id=>ids.has(id));
  if(hidden.length!==hiddenIds.value.length)hiddenIds.value=hidden;
  if(isolated.length!==isolatedIds.value.length)isolatedIds.value=isolated;
},{deep:true});
const selected = computed(() => document.value.objects.find(o => o.id === selectedIds.value[0]));
const selectedObjects = computed(() => document.value.objects.filter(o => selectedIds.value.includes(o.id)));
const canTransformSelection=computed(()=>canEdit.value&&!busy.value&&!loading.value&&!blueprintPreview.value&&!!selected.value&&!selected.value.locked&&!isStructure(selected.value));
const activeCanvasTool=computed(()=>measuring.value?'measure':!selectionMode.value?'pan':viewMode.value==='three'&&transformMode.value==='rotate'?'rotate':'select');
/** 顶部工具与就近工具共用实际动作；二维旋转直接转90度，三维显示旋转环，测距返回二维。 */
function activateCanvasTool(tool:'select'|'pan'|'measure'|'rotate'){
  if(!chosenVenue.value||!validRoom.value||busy.value||loading.value||tool==='rotate'&&!canTransformSelection.value)return;
  openStage('place');measuring.value=tool==='measure';selectionMode.value=tool!=='pan';placing.value=false;elevationOnly.value=false;
  transformMode.value=tool==='rotate'?'rotate':'translate';
  if(tool==='measure')viewMode.value='plan';
  if(tool==='rotate')selectionAction('rotate');
}
// 普通操作反馈短暂显示；未完成草稿与字段错误仍留在对应操作处，避免丢失恢复入口。
watch(message,(value,_previous,onCleanup)=>{if(!value)return;const timer=setTimeout(()=>{message.value='';},3000);onCleanup(()=>clearTimeout(timer));});

const issues = computed(() => layoutIssues(document.value)), materials = computed(() => inventory(document.value));
const seats = computed(() => document.value.objects.reduce((n,o) => n+o.seats,0)), nameplates = computed(() => document.value.objects.filter(o => o.type === "NAMEPLATE"));
const hasModelWork=computed(()=>!!modelingDraft.value?.pending||!!modelingDraft.value?.draft.length);
const canSave = computed(() => !dragPoses.value&&!buildingPreviewActive.value&&!buildingPreview.value&&canEdit.value && !!state.value && !!chosenVenue.value && !busy.value && !loading.value&&!switchingVenue.value&&!hasModelWork.value&&(stage.value!=='model'||modelComplete.value));
const validRoom = computed(() => [document.value.room.width,document.value.room.length,document.value.room.height].every((v,i)=>Number.isFinite(v) && v>=1 && v<=(i===2?50:300)));
const roomArea = computed(() => round(document.value.room.geometry ? outlineArea(document.value.room.geometry.outline) : document.value.room.width*document.value.room.length));
// 描图和其他场地编辑使用同一个撤销栈，保存活动方案时随活动快照写入。
/** 新手建模每次提交一个完整结果，预览独立于正式文档，既有场地与活动权限仍由原保存接口校验。 */
function applyBuilding(value:VenueDocument,id?:string){
  if(!canEdit.value||busy.value)return;const oldIds=new Set(document.value.objects.map(o=>o.id)),resize=value.room.width!==document.value.room.width||value.room.length!==document.value.room.length;
  mutate(()=>{document.value=value;});buildingPreview.value=undefined;buildingPreviewActive.value=false;buildingPlacement.value=undefined;modelReady.value=true;
  const selectedId=id??value.objects.find(o=>!oldIds.has(o.id))?.id;if(selectedId)selectedWall.value=undefined;selectedIds.value=selectedId?[selectedId]:selectedIds.value.filter(id=>value.objects.some(o=>o.id===id));
  if(selectedWall.value!==undefined&&selectedWall.value>=(value.room.geometry?.walls.length??0))selectedWall.value=undefined;
  if(resize)void nextTick(()=>{blueprintEditor.value?.fit();threePreview.value?.fit();});
}
function chooseBuildingWall(index?:number){selectWall(index);blueprintEditor.value?.pickWall(index);}
function discardBuildingDraft(){blueprintEditor.value?.discardRecognition();blueprintPreview.value=undefined;blueprintObjects.value=[];buildingTask.value=false;}
function moveReference(offset:PlanPoint,scale?:number){mutate(()=>{document.value.room.planOffset=offset;if(scale!==undefined)document.value.room.planScale=scale;});}
function applyBlueprint(room: VenueDocument["room"],columns?:VenueObject[]) {
  modelReady.value=false;
  // 重识图只替换先前自动识别的建筑构件，手动添加的物品和柱子保留。
  mutate(()=>{document.value.room=room;if(columns)document.value.objects=[...document.value.objects.filter(item=>!/^图纸识别(固定柱|门窗)$/.test(item.definitionName??'')),...columns];selectedIds.value=[];});
}
function previewBlueprint(room?:VenueDocument["room"],columns?:VenueObject[]) {blueprintPreview.value=room;blueprintObjects.value=columns??[];replaceBlueprintColumns.value=columns!==undefined;}
function analyzeVenueDrawing(drawing:Blob,signal:AbortSignal) {
  return venueLayoutApi.analyzeWithDeepSeek(chosenVenue.value!,project,activity,drawing,signal);
}
function checkpoint() { message.value="";undoStack.value.push(JSON.stringify(document.value)); if(undoStack.value.length>50) undoStack.value.shift(); redoStack.value=[]; }
function mutate(work:()=>void) { if(!canEdit.value || busy.value) return; checkpoint(); work(); }
// 两个画布共享轻量位姿预览；松手才写文档，草稿、校验和撤销各按一次业务编辑处理。
function beginDrag() {
  if(!canEdit.value||busy.value||stage.value!=='place')return;
  message.value="";dragDocument=document.value;
}
function drag(positions:VenueDragPose[]) {
  if(dragDocument!==document.value||!canEdit.value||busy.value||stage.value!=='place')return;
  dragPoses.value=new Map(positions.map(p=>[p.id,p]));
}
function endDrag() {
  const poses=dragPoses.value,sameDocument=dragDocument===document.value;
  dragPoses.value=undefined;dragDocument=undefined;
  if(poses&&sameDocument&&canEdit.value&&!busy.value&&stage.value==='place'){
    const changed=document.value.objects.flatMap(item=>{
      const pose=poses.get(item.id);
      if(!pose||item.locked)return [];
      const {x,y,rotation,bottom}=pose;
      const next={x,y,...(rotation!==undefined?{rotation}:{}),...(bottom!==undefined?{bottom}:{})};
      const moved=x!==item.x||y!==item.y||rotation!==undefined&&rotation!==item.rotation||bottom!==undefined&&bottom!==item.bottom;
      return moved?[{item,next}]:[];
    });
    if(changed.length){
      checkpoint();
      for(const {item,next} of changed)Object.assign(item,next);
    }
  }
  if(selectedIds.value.length)inspectorOpen.value=true;
}
function undo() { if(!canEdit.value || busy.value) return; const value=undoStack.value.pop(); if(value) { redoStack.value.push(JSON.stringify(document.value)); document.value=JSON.parse(value); selectedIds.value=selectedIds.value.filter(id=>document.value.objects.some(o=>o.id===id)); } }
function redo() { if(!canEdit.value || busy.value) return; const value=redoStack.value.pop(); if(value) { undoStack.value.push(JSON.stringify(document.value)); document.value=JSON.parse(value); } }
function accept(view:VenueLayoutView,keepEditing=false) { const changed=chosenVenue.value!==view.venueId;state.value=view; chosenVenue.value=view.venueId; document.value=copyDocument(view.document);if(changed){modelReady.value=!!view.document.room.geometry&&!view.document.room.estimated;} selectedIds.value=keepEditing?selectedIds.value.filter(id=>document.value.objects.some(o=>o.id===id)):[];if(!keepEditing){undoStack.value=[];redoStack.value=[];hiddenIds.value=[];isolatedIds.value=[];inspectorMode.value='properties';} if(changed){modelingDraft.value=undefined;modelingRestore.value=undefined;} }
async function load() {
  const operation=progress.start('读取场地方案',['读取保存版本','恢复编辑上下文']);
  loading.value=true;error.value="";let loaded=false;
  try {
    await operation.step(0);
    if(activityMode){
      const [view,p,activities]=await Promise.all([venueLayoutApi.activity(project,activity),projectApi.detail(project),activityApi.list(project)]);
      // 读取成功才停旧草稿，失败后当前画布和草稿修订号仍可继续使用。
      personalDraft.pause();accept(view);
      const a=activities.find(a=>a.id===activity);
      activityName.value=a?.name||"活动";
      canEdit.value=p.canManage&&p.status==="ACTIVE"&&a?.status==="PLANNED";
    }else{
      const view=await venueLayoutApi.get(resourceId);
      personalDraft.pause();accept(view);canEdit.value=auth.can("resource:manage");
    }
    reset();loaded=true;
    await operation.step(1);operation.finish('场地方案已读取');
  }catch(cause){error.value=cause instanceof ApiError?cause.message:"场地方案读取失败";operation.fail(error.value);}
  finally {
    loading.value=false;
    if(loaded&&stage.value==='venue'&&chosenVenue.value)openCategory(canEdit.value&&!activityMode?'building':'furniture');
    if(loaded&&canEdit.value&&chosenVenue.value)void personalDraft.load();
  }
}
async function reload() { if(await confirmDiscard()) await load(); }
// 选择器只提出候选场地；场地 ID、画布和草稿上下文在读取成功后一起切换。
async function switchVenue(id:string|null) {
  if(!id||!canEdit.value||busy.value||loading.value||switchingVenue.value)return;
  switchingVenue.value=true;
  try {
    if(!await confirmDiscard())return;
    if(state.value?.activitySnapshot) {
      try { await ElMessageBox.confirm(translateUi("读取共享底图会替换当前活动的草稿；保存后才改变此活动，其他活动不受影响。"),translateUi("从场地底图开始"),{confirmButtonText:translateUi("读取底图"),cancelButtonText:translateUi("取消")}); }
      catch { return; }
    }
    await run(async()=>{
      const value=await venueLayoutApi.activity(project,activity,id);
      personalDraft.pause();
      if(!state.value?.venueId)panel.value="room";
      accept(value);
      modelingDraft.value=undefined;modelingRestore.value=undefined;
      blueprintPreview.value=undefined;blueprintObjects.value=[];
      modelReady.value=!!value.document.room.geometry&&!value.document.room.estimated;
      message.value="已读取共享底图，保存后关联到本活动";
      // 保留原正式方案基线，换场地仍须按保存确认。
      await personalDraft.load();
    });
  }finally{switchingVenue.value=false;}
}
// 由调用方选择唯一的错误展示位置，避免同一失败同时出现横幅与进度弹层。
async function run(work:()=>Promise<void>,reportError=true) { if(busy.value || loading.value) return false; busy.value=true; error.value=""; message.value=""; try { await work();return true; } catch(cause) { if(reportError)error.value=cause instanceof ApiError?cause.message:cause instanceof Error?cause.message:"操作未完成";return false; } finally { busy.value=false; } }
async function save() { if(!canSave.value||blueprintPreview.value) return false; if(issues.value.some(v=>v.blocking)) { error.value="请先处理越界或无效尺寸，再保存方案。"; openStage("export"); return false; } return await run(async()=> { const operation=progress.start('保存场地方案',['整理草稿','提交方案','确认保存版本']);try{await operation.step(0);await personalDraft.flush();await operation.step(1);const view=activityMode?await venueLayoutApi.saveActivity(project,activity,chosenVenue.value!,state.value!.revision,document.value):await venueLayoutApi.save(resourceId,state.value!.revision,document.value); await operation.step(2);accept(view,true);reset();await personalDraft.clear();await personalDraft.load(); message.value=activityMode?"活动布置方案已保存，共享底图和其他活动保持不变":"场地底图与默认布置已保存";operation.finish("保存版本已确认");}catch(cause){operation.fail(cause instanceof Error?cause.message:"保存未完成");throw cause;} }); }
async function saveTemplate() { if(!canEdit.value || activityMode || !chosenVenue.value) return; let name:string; try { const result=await ElMessageBox.prompt(translateUi("模板保存在当前场地下，桌签自动替换为占位文字，供后续活动复用。"), translateUi("保存布局模板"), { inputValidator:v=>!!v?.trim() && v.trim().length<=100 || "请输入1至100字名称",confirmButtonText:translateUi("保存"),cancelButtonText:translateUi("取消") }); name=result.value.trim(); } catch { return; } await run(async()=> { await venueLayoutApi.template(chosenVenue.value!,name,document.value); const latest=await venueLayoutApi.get(resourceId); state.value!.templates=latest.templates; message.value="场地布局模板已保存"; }); }
async function applyTemplate() { const value=state.value?.templates.find(t=>t.id===templateId.value); if(value && await confirmDiscard()) mutate(()=> { document.value=copyDocument(value.document); selectedIds.value=[]; }); templateId.value=""; }
function estimate() { if(!Number.isFinite(area.value) || area.value<1 || area.value>90000 || !Number.isFinite(ratio.value) || ratio.value<.1 || ratio.value>10) { error.value="请输入有效面积及长宽比（0.1至10）"; return; } const width=round(Math.sqrt(area.value/ratio.value)), length=round(width*ratio.value); if(width<1 || length<1 || width>300 || length>300) { error.value="生成的长宽必须在1至300米之间"; return; } mutate(()=> { document.value.room.width=width; document.value.room.length=length; document.value.room.estimated=true; }); }
function preset(type:ObjectType) { assemblySource.value=[];inspectorMode.value='properties';itemTemplate.value=undefined;itemType.value=type; const p=objectPresets[type]; itemWidth.value=p.width; itemLength.value=p.length; itemHeight.value=p.height; itemName.value=p.label;itemColor.value=p.color;itemSeats.value=p.seats;itemShape.value="box";itemModel.value=undefined; }
function append(items:VenueObject[]) { if(document.value.objects.length+items.length>2000) { error.value="单方案最多2000个物品，请减少数量"; return false; } if(items.some(o=>outside(o,document.value) || o.height+(o.bottom||0)>document.value.room.height)) { error.value="生成的物品超出场地或层高，请减少数量、调整尺寸和起点。当前方案未改变。"; return false; } mutate(()=> { document.value.objects.push(...items); selectedIds.value=items.map(o=>o.id); }); message.value=`已添加${items.length}件物品`; return true; }
function batchPreset() { if(!['CLASSROOM','THEATER','ROUND'].includes(batch.value.pattern))batchByPeople.value=false;const p=batch.value.pattern, type=p==="THEATER"?"CHAIR":p==="ROUND"?"ROUND_TABLE":p==="EXPO"?"BOOTH":"TABLE"; const v=objectPresets[type]; Object.assign(batch.value,{width:v.width,length:v.length,height:v.height,gapX:p==="ROUND"?1.5:p==="THEATER"?.15:1,gapY:p==="ROUND"?1.5:p==="THEATER"?.4:1.3,chairs:p==="ROUND"?8:3}); }
watch([batchByPeople,batchPeople,stageDirection],()=>{previewItems.value=[];});
function previewBatch() { error.value="";try{const options={...batch.value};if(batchByPeople.value){options.people=batchPeople.value;options.rows=Math.ceil(batchPeople.value/(options.columns*(options.pattern==='THEATER'?1:options.chairs)));}previewItems.value=generateBatch(options);if(stageDirection.value==='bottom')previewItems.value.forEach(o=>{o.y=round(document.value.room.length-o.y);o.rotation=round((o.rotation+180)%360);});message.value=`预览${previewItems.value.length}件，确认后才加入方案`;}catch(cause){error.value=(cause as Error).message;} }
function generate() { if(previewItems.value.length && append(previewItems.value))previewItems.value=[]; }
function space(axis:"x"|"y") {mutate(()=>distribute(selectedObjects.value,axis));}
function applyProperties() { if(!selected.value)return;const source=selected.value;mutate(()=>selectedObjects.value.filter(o=>!o.locked && o.id!==source.id).forEach(o=>{Object.assign(o,{width:source.width,length:source.length,height:source.height,color:source.color,seats:source.seats,rotation:source.rotation});})); }
async function importModel(event:Event) {const file=(event.target as HTMLInputElement).files?.[0];if(!file)return;try{if(file.size>2_000_000 || !file.name.toLowerCase().endsWith('.obj'))throw new Error("请选择不超过2MB的 OBJ 几何模型。");const value=parseObj(await file.text());preset("CUSTOM");itemName.value=file.name.replace(/\.obj$/i,"").slice(0,100);itemModel.value=value.model;message.value=`模型已读取，源坐标范围 ${value.dimensions.width.toFixed(2)} × ${value.dimensions.length.toFixed(2)} × ${value.dimensions.height.toFixed(2)}；请用米校准下方真实尺寸后添加。`;}catch(cause){error.value=(cause as Error).message;} }
/** 物品预设保存选中物品的几何和已授权主视觉，复用不会把旧分组或对象ID带入新摆放。 */
async function saveSelectedItem(){
  if(activityMode||!selected.value||!chosenVenue.value||!canEdit.value)return;
  const item=copyDocument(selected.value),doc=newDocument();doc.name=item.label;
  const depth=footprintDepth(item);
  item.x=item.width/2+.5;item.y=depth/2+.5;item.rotation=0;item.groupId='';
  doc.room={width:Math.max(1,item.width+1),length:Math.max(1,depth+1),height:Math.max(1,item.height+(item.bottom??0)+.1),estimated:false,grid:.1};doc.objects=[item];
  await run(async()=>{await venueLayoutApi.template(chosenVenue.value!,'物品：'+item.label,doc);state.value!.templates=(await venueLayoutApi.get(chosenVenue.value!)).templates;message.value='物品预设已保存';});
}
async function saveItem() { if(activityMode || !chosenVenue.value || !canEdit.value)return;const doc=newDocument();doc.name=itemName.value;doc.room={width:Math.max(1,itemWidth.value+1),length:Math.max(1,itemLength.value+1),height:Math.max(1,itemHeight.value+.1),estimated:false,grid:.1};doc.objects=[createObject(itemType.value,doc.room.width/2,doc.room.length/2,{label:itemName.value,definitionName:itemName.value,width:itemWidth.value,length:itemLength.value,height:itemHeight.value,color:itemColor.value,seats:itemSeats.value,shape:itemShape.value,model:itemModel.value})];await run(async()=>{await venueLayoutApi.template(chosenVenue.value!,"物品："+itemName.value,doc);state.value!.templates=(await venueLayoutApi.get(chosenVenue.value!)).templates;message.value="物品已保存到当前场地物品库，既有活动快照保持不变。";}); }
function useItem(id:string) {const object=state.value?.templates.find(item=>item.id===id)?.document.objects[0];if(!object)return;preset(object.type);itemTemplate.value=copyDocument(object);itemName.value=object.definitionName || object.label;itemWidth.value=object.width;itemLength.value=object.length;itemHeight.value=object.height;itemColor.value=object.color;itemSeats.value=object.seats;itemShape.value=object.shape || "box";itemModel.value=copyDocument(object.model || null) || undefined;}

/** 对齐、替换和材质同步一次只写一个撤销事务；越界的操作整批拒绝。 */
function editObjects(work:()=>VenueObject[],success:string){
  if(!canEdit.value||busy.value)return;error.value='';
  try{const next=work(),changed=next.filter((o,i)=>o!==document.value.objects[i]);if(changed.some(o=>outside(o,document.value)||(o.bottom||0)+o.height>document.value.room.height))throw new Error('操作会使物品超出场地或层高，请调整参数');if(changed.length){mutate(()=>document.value.objects=next);message.value=`${success} · ${changed.length} 件`;}else message.value='没有可修改的物品，基准或锁定项保持原位';}catch(cause){error.value=(cause as Error).message;}
}
function openOperation(mode:'arrange'|'replace'|'material'|'assembly'){
  if(!selectedIds.value.length||!canEdit.value||busy.value)return;placing.value=false;inspectorMode.value=mode;inspectorOpen.value=true;referenceId.value=activeReference.value;void nextTick(()=>tools.value?.querySelector<HTMLSelectElement>('.venue-edit-panel select,.venue-edit-panel input')?.focus({preventScroll:true}));
}
// 基准下拉框也更新主选中项，返回属性后继续编辑同一个物品，保留其余多选。
function setReference(id:string){if(!selectedIds.value.includes(id))return;referenceId.value=id;selectedIds.value=[id,...selectedIds.value.filter(other=>other!==id)];}
function alignReference(mode:Alignment){editObjects(()=>{const positions=new Map(alignToReference(document.value.objects,selectedIds.value,activeReference.value,mode).map(o=>[o.id,o]));return document.value.objects.map(o=>positions.has(o.id)?{...o,...positions.get(o.id)}:o);},'已按基准对齐');}
function previewArray(options:ArrayOptions){
  error.value='';arrayPreview.value=[];try{const items=arrayCopies(document.value.objects,selectedIds.value,options);if(items.some(o=>outside(o,document.value)||(o.bottom||0)+o.height>document.value.room.height))throw new Error('阵列超出场地，请减少行列数或净距');arrayPreview.value=items;}catch(cause){error.value=(cause as Error).message;}
}
function applyArray(){if(arrayPreview.value.length&&append(arrayPreview.value))arrayPreview.value=[];}
function replaceItems(value:{prototype:VenueObject;scope:EditScope;keepVisual:boolean}){editObjects(()=>replaceObjects(document.value.objects,selectedIds.value,activeReference.value,value.prototype,value.scope,value.keepVisual),'同类型号已替换');}
function materialItems(value:{scope:EditScope;includeVisual:boolean}){editObjects(()=>syncMaterials(document.value.objects,selectedIds.value,activeReference.value,value.scope,value.includeVisual),'材质已同步');}
function viewUnit(ids:string[]){return expandGroups(document.value.objects,ids).map(o=>o.id);}
function hideSelection(){if(!selectedIds.value.length)return;hiddenIds.value=[...new Set([...hiddenIds.value,...viewUnit(selectedIds.value)])];selectedIds.value=[];inspectorMode.value='properties';}
function isolateSelection(){if(!selectedIds.value.length)return;isolatedIds.value=viewUnit(selectedIds.value);hiddenIds.value=hiddenIds.value.filter(id=>!isolatedIds.value.includes(id));}
function restoreView(){hiddenIds.value=[];isolatedIds.value=[];}
function revealObjects(ids:string[]){
  if(!ids.length||!hiddenIds.value.length&&!isolatedIds.value.length)return;
  const unit=new Set(viewUnit(ids));
  const hidden=hiddenIds.value.filter(id=>!unit.has(id));
  if(hidden.length!==hiddenIds.value.length)hiddenIds.value=hidden;
  if(isolatedIds.value.length){
    const isolated=[...new Set([...isolatedIds.value,...unit])];
    if(isolated.length!==isolatedIds.value.length)isolatedIds.value=isolated;
  }
}
function toggleObject(id:string){if(hiddenForView.value.includes(id))revealObjects([id]);else{const unit=viewUnit([id]);hiddenIds.value=[...new Set([...hiddenIds.value,...unit])];selectedIds.value=selectedIds.value.filter(id=>!unit.includes(id));}}
async function saveAssembly(name:string){
  if(activityMode||!canEdit.value||busy.value||!chosenVenue.value||!name.trim()||name.length>96)return;
  try{const doc=assemblyDocument(document.value,selectedIds.value,name);await run(async()=>{await venueLayoutApi.template(chosenVenue.value!,'组合：'+name,doc);state.value!.templates=(await venueLayoutApi.get(chosenVenue.value!)).templates;message.value='组合已保存到已存素材';openCategory('mine');});}catch(cause){error.value=(cause as Error).message;}
}
function useAssembly(id:string,openInspector=true){
  const template=state.value?.templates.find(t=>t.id===id);if(!template||!canEdit.value||busy.value)return;
  preset('CUSTOM');assemblySource.value=copyDocument(template.document.objects);const box=selectionBounds(assemblySource.value);
  itemName.value=template.name.slice(3);itemWidth.value=round(box.right-box.left);itemLength.value=round(box.bottom-box.top);itemHeight.value=Math.max(...assemblySource.value.map(o=>(o.bottom||0)+o.height));
  placementRotation.value=0;placementBottom.value=undefined;quantity.value=1;placing.value=true;if(openInspector){inspectorOpen.value=true;void nextTick(()=>studio.value?.focus({preventScroll:true}));}
}
function dragAssembly(event:DragEvent,id:string){if(!canEdit.value||busy.value){event.preventDefault();return;}useAssembly(id,false);draggingAsset=true;assetDropped=false;event.dataTransfer?.setData('application/x-runshang-venue-object','assembly');if(event.dataTransfer)event.dataTransfer.effectAllowed='copy';}
function editSelectedBuilding(){if(!selected.value)return;const id=selected.value.id;openCategory('building');selectBuilding([id]);}
function selectWall(index:number|undefined){selectedWall.value=index;if(index!==undefined){selectedIds.value=[];if(stage.value==='model'){inspectorOpen.value=false;leftPanelOpen.value=true;}else inspectorOpen.value=true;}}
/** 对象树与画布使用相同的组合选择语义，Shift/Ctrl 可增减整组，显隐按钮不触发选择。 */
function selectTree(event:MouseEvent,id:string){const unit=viewUnit([id]);select(event.shiftKey||event.ctrlKey||event.metaKey?unit.every(id=>selectedIds.value.includes(id))?selectedIds.value.filter(id=>!unit.includes(id)):[...new Set([...selectedIds.value,...unit])]:unit);}
function selectBuilding(ids:string[]){selectedWall.value=undefined;inspectorOpen.value=false;if(ids.length)leftPanelOpen.value=true;selectedIds.value=ids.filter(id=>document.value.objects.some(o=>o.id===id&&isStructure(o)));panel.value="object";}
function select(ids:string[]) {revealObjects(ids);placing.value=false;selectedIds.value=ids;if(ids.length&&!dragDocument){inspectorOpen.value=true;if(compactMedia.matches)leftPanelOpen.value=false;}if(ids.length){stage.value="place";if(studioCategory.value==='building')studioCategory.value='mine';panel.value="object";}}
function remove() { mutate(()=> { document.value.objects=document.value.objects.filter(o=>!selectedIds.value.includes(o.id) || o.locked); for(const o of document.value.objects){if(o.tableId && !document.value.objects.some(item=>item.id===o.tableId))delete o.tableId;if(o.seatId && !document.value.objects.some(item=>item.id===o.seatId))delete o.seatId;}selectedIds.value=[]; }); }
function duplicate() {const groups=new Map<string,string>(),ids=new Map(selectedObjects.value.filter(o=>!o.locked).map(o=>[o.id,newId()]));const items=selectedObjects.value.filter(o=>!o.locked).map(o=>{if(o.groupId && !groups.has(o.groupId))groups.set(o.groupId,newId());return {...copyDocument(o),id:ids.get(o.id)!,groupId:groups.get(o.groupId)||"",tableId:o.tableId?ids.get(o.tableId)||o.tableId:undefined,seatId:o.seatId?ids.get(o.seatId)||o.seatId:undefined,x:round(o.x+.3),y:round(o.y+.3)};});if(items.length)append(items);}
function group() { const id=newId(); mutate(()=>selectedObjects.value.forEach(o=> {o.groupId=id;})); }
function ungroup() { mutate(()=>selectedObjects.value.forEach(o=> {o.groupId="";})); }
function rotate(delta:number) { const items=selectedObjects.value.filter(o=>!o.locked); if(!items.length)return; const x=items.reduce((n,o)=>n+o.x,0)/items.length,y=items.reduce((n,o)=>n+o.y,0)/items.length,a=delta*Math.PI/180; mutate(()=>items.forEach(o=> {const dx=o.x-x,dy=o.y-y;o.x=round(x+dx*Math.cos(a)-dy*Math.sin(a));o.y=round(y+dx*Math.sin(a)+dy*Math.cos(a));o.rotation=round((o.rotation+delta)%360);})); }
function align(axis:"x"|"y") { if(!selected.value) return; const value=selected.value[axis]; mutate(()=>selectedObjects.value.filter(o=>!o.locked).forEach(o=> {o[axis]=value;})); }
function key(event:KeyboardEvent) {if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!(event.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')){if(event.key.toLowerCase()==='f'){event.preventDefault();focusSelection();return;}if(event.key.toLowerCase()==='r'&&canEdit.value&&!busy.value){event.preventDefault();if(placing.value)placementRotation.value=(placementRotation.value+(event.shiftKey?15:90))%360;else rotate(event.shiftKey?15:90);return;}}if(!event.ctrlKey&&!event.metaKey&&!event.altKey&&!(event.target as HTMLElement).closest('input,textarea,select,[contenteditable=true]')&&['1','3'].includes(event.key)){event.preventDefault();viewMode.value=event.key==='1'?'plan':'three';return;} if(event.key==='Escape'){if(stage.value==='model'){buildingPanel.value?.escape();blueprintEditor.value?.cancelAction();buildingPlacement.value=undefined;buildingPreview.value=undefined;}closeMenus();placing.value=false;measuring.value=false;selectionMode.value=true;transformMode.value='translate';if(stage.value==='render'||stage.value==='export')closeOutput();return;}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();void save();return;} if(!canEdit.value || busy.value || (event.target as HTMLElement).closest("input,textarea,select,[contenteditable=true]")) return; if((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="z") { event.preventDefault(); event.shiftKey?redo():undo(); } else if((event.ctrlKey || event.metaKey) && event.key.toLowerCase()==="y") {event.preventDefault();redo();} else if(event.key==="Delete" || event.key==="Backspace") {event.preventDefault();remove();} else if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(event.key) && selectedIds.value.length) { event.preventDefault(); const step=event.shiftKey?1:document.value.room.grid; mutate(()=>selectedObjects.value.filter(o=>!o.locked).forEach(o=> {o.x=round(o.x+(event.key==="ArrowLeft"?-step:event.key==="ArrowRight"?step:0));o.y=round(o.y+(event.key==="ArrowUp"?-step:event.key==="ArrowDown"?step:0));})); } }
function createNames() { const lines=names.value.split("\n").map(v=>v.trim()).filter(Boolean); if(!lines.length || lines.length>2000) {error.value="请每行填写一张桌签文字，最多2000张";return;} if(lines.some(v=>v.length>160) || ![nameWidth.value,nameLength.value,nameHeight.value].every(v=>Number.isFinite(v) && v>=.02)) {error.value="请检查桌签文字长度及尺寸";return;} const tables=document.value.objects.filter(o=>["TABLE","ROUND_TABLE","CHECKIN"].includes(o.type)), counts=new Map<string,number>(); if(tables.length && lines.some((_,i)=> {const table=tables[i%tables.length]!;return Math.floor(i/tables.length)>=Math.floor(table.width/(nameWidth.value+.03))*Math.floor(table.length/(nameLength.value+.02));})) {error.value="桌面空间不足，请减少桌签、缩小尺寸或添加桌子后再生成。";return;} const freshGroups=new Map<string,string>(); const items=lines.map((label,i)=> { const table=tables[i%Math.max(1,tables.length)]; if(table && !table.groupId && !freshGroups.has(table.id)) freshGroups.set(table.id,newId()); let x:number,y:number; if(table) {const count=counts.get(table.id)||0;counts.set(table.id,count+1); const cols=Math.max(1,Math.floor(table.width/(nameWidth.value+.03))),a=table.rotation*Math.PI/180,offsetX=((count%cols)+.5)*(nameWidth.value+.03)-table.width/2,offsetY=(Math.floor(count/cols)+.5)*(nameLength.value+.02)-table.length/2; x=table.x+offsetX*Math.cos(a)-offsetY*Math.sin(a);y=table.y+offsetX*Math.sin(a)+offsetY*Math.cos(a);} else {const cols=Math.max(1,Math.floor((document.value.room.width-.5)/(nameWidth.value+.1)));x=.25+nameWidth.value/2+(i%cols)*(nameWidth.value+.1);y=.25+nameLength.value/2+Math.floor(i/cols)*(nameLength.value+.1);} return createObject("NAMEPLATE",round(x),round(y),{label,width:nameWidth.value,length:nameLength.value,height:nameHeight.value,color:nameColor.value,rotation:table?.rotation||0,tableId:table?.id,seatId:table?.groupId?document.value.objects.filter(o=>o.type==='CHAIR' && o.groupId===table.groupId)[(counts.get(table.id)||1)-1]?.id:undefined,rosterId:names.value===rosterSource.value?rosterRows.value[i]?.id:undefined,groupId:table?.groupId||(table?freshGroups.get(table.id):"")||""}); }); if(append(items)) tables.forEach(t=>{if(freshGroups.has(t.id))t.groupId=freshGroups.get(t.id)!;}); }
function numberedNames() { names.value=Array.from({length:Math.min(300,Math.max(1,quantity.value))},(_,i)=>`${namePrefix.value}${i+1}`).join("\n"); }
async function rosterNames() { if(!activityMode) return; await run(async()=> { const values:{id:string;name:string}[]=[]; let page=0,total=1; while(values.length<total && page<80) { const result=await apiRequest<{items:{id:string;name:string;enterprise_name:string}[];total:number}>(`/projects/${project}/activities/${activity}/roster?status=FORMAL&search=&page=${page++}`); total=result.total; values.push(...result.items.map(p=>({id:p.id,name:p.name}))); if(!result.items.length) break; } rosterRows.value=values;names.value=values.map(row=>row.name).join("\n");rosterSource.value=names.value; message.value=`已读取${values.length}位正式名单姓名，请核对后生成桌签`; }); }
function exportMaterials() { const rows=[ ["物料","宽(m)","深(m)","高(m)","数量"],...materials.value.map(v=>[v.label,v.width,v.length,v.height,v.quantity]),["可用座位", "", "", "",seats.value]]; downloadBlob(`${document.value.name}-物料清单.csv`,new Blob(["\ufeff"+rows.map(row=>row.map(csvValue).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"})); }
function exportNames() { const rows=[["桌签文字","宽(m)","深(m)","高(m)","桌位","座位","活动名单编号"],...nameplates.value.map(o=>[o.label,o.width,o.length,o.height,document.value.objects.find(item=>item.id===o.tableId)?.label || "",document.value.objects.find(item=>item.id===o.seatId)?.label || "",o.rosterId || ""])]; downloadBlob(`${document.value.name}-桌签.csv`,new Blob(["\ufeff"+rows.map(row=>row.map(csvValue).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"})); }
// 平面 PNG 直接按矢量文档导出 4K，保留 SVG 供任意比例的无损打印。
async function exportPlan(png=false) { if(!png) {downloadBlob(`${document.value.name}-平面图.svg`,new Blob([layoutSvg(document.value)],{type:"image/svg+xml"}));return;} await run(async()=>{const operation=progress.start('导出平面图',['生成矢量图','绘制4K画面','编码PNG']);try{downloadBlob(`${document.value.name}-平面图.png`,await venuePlanPng(document.value,index=>operation.step(index)));operation.finish('图片已交给浏览器下载');}catch(cause){operation.fail(cause instanceof Error?cause.message:'导出失败');throw cause;}}); }
// 三维导出与其他文件集中到检查导出阶段，复用同一个预览实例。
async function exportThree() {await run(async()=>{await threePreview.value?.exportImage();});}
function printNames() { const popup=window.open("","_blank"); if(!popup) {error.value="请允许浏览器打开桌签打印窗口";return;} popup.document.write(translateUi("<!doctype html><html lang=\"zh-CN\"><head><meta charset=\"utf-8\"><title>桌签打印</title><style>body{font-family:Arial,sans-serif;margin:10mm}.plate{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;border:1px dashed #aaa;margin:3mm;font-size:22pt;break-inside:avoid;overflow-wrap:anywhere;text-align:center}@page{size:A4 landscape;margin:10mm}@media print{button{display:none}}</style></head><body><button id=\"print-nameplates\">打印桌签正面（按方案宽、高）</button><p>正面按方案宽、高生成；请按纸张设置打印比例，大尺寸可导出桌签清单交由制作。</p>{0}</body></html>",[nameplates.value.map(o=>`<div class="plate" style="width:${o.width*1000}mm;height:${o.height*1000}mm">${escapeXml(o.label)}</div>`).join("")]));popup.document.close();popup.document.getElementById("print-nameplates")?.addEventListener("click",()=>popup.print());popup.opener=null; }
onMounted(()=>{void load();window.document.addEventListener('fullscreenchange',fullscreenChanged);});
onBeforeUnmount(()=>{visualVersion++;window.document.removeEventListener('fullscreenchange',fullscreenChanged);if(window.document.fullscreenElement===studio.value)void window.document.exitFullscreen();});
useWorkspaceTrail(() => activityMode ? [{label:sectionLabels[workspaceSection(route)] || "项目管理",to:workspaceReturn(route)},{label:activityName.value || "活动",to:activityLocation(route,project,activity)},{label:"场地布置"}] : [{label:"共享资源",to:"/resources?kind=VENUE"},{label:"场地底图与布置"}]);
</script>

<template>
  <main id="venue-studio" ref="studio" class="visual-editor venue-editor" aria-label="场地编辑器" :class="{'venue-focus':focusMode,'panel-closed':!leftPanelOpen,'inspector-closed':!inspectorOpen||stage==='model'}" :style="{'--venue-split':split+'%'}" tabindex="-1" @click="closeMenus" @dragover="dragAssetOver" @drop="dropAsset" @dragend="endAssetDrag">
    <!-- 画布是页面底层；导航、工具、资源与属性作为独立浮层，避免纵向表单挤占工作面。 -->
    <section v-if="state&&chosenVenue" :inert="stage==='render'||stage==='export'" :aria-hidden="stage==='render'||stage==='export'" class="studio-scene" :class="'stage-'+stage" :aria-label="$t(stage==='model'?'图纸建模':'二维与三维同步工作区')">
      <div class="venue-views" :data-layout="viewMode" :class="{'mini-docked':miniDocked}">
        <div class="venue-view venue-view-plan" :inert="viewMode==='three'" :aria-hidden="viewMode==='three'"><VenueBlueprintEditor ref="blueprintEditor" embedded :manual="!buildingTask" :document="document" :manual-placement="buildingPlacement" :reference-edge="buildingBoundary" :selected-id="selectedIds[0]" @manual-pick="(point,wall)=>buildingPanel?.pick(point,wall)" @edit="applyBuilding" @manual-preview="buildingPreview=$event" @reference="moveReference" @need-plan="viewMode==='three'&&(viewMode=compactMedia.matches?'plan':'both')" :wall-controls-target="wallControlsTarget" @wall="selectWall" v-if="canEdit" v-show="blueprintOpen" :key="chosenVenue" :restore="modelingRestore" @draft="modelingDraft=$event" :save-drawing="saveDrawing" :load-drawing="loadDrawing" :room="buildingPreview?.room??document.room" :has-objects="document.objects.length>0" :objects="buildingPreview?.objects??document.objects" :placing="placingObject" @place="placeAt" @select="selectBuilding" :disabled="busy || !validRoom || buildingPreviewActive" :recognize-with-deep-seek="deepSeekAvailable ? analyzeVenueDrawing : undefined" :deep-seek-message="deepSeekMessage" :controls-target="modelControls" @apply="applyBlueprint" @preview="previewBlueprint" @ready="modelReady=$event"></VenueBlueprintEditor> <VenuePlanCanvas ref="planEditor" embedded v-show="!blueprintOpen || !canEdit" :preview="previewObjects" :drag-poses="dragPoses" :hidden-ids="hiddenForView" :reference-id="inspectorMode==='arrange'?activeReference:undefined" :placing-items="assemblyLocal" :placing="placingObject" @preview-place="placementPose=$event" :measuring="measuring" :selection-mode="selectionMode" :document="document" :selected="selectedIds" :editable="canEdit && stage==='place' && !busy" :snap="snap" :labels="labels" @place="placeAt" @distance="changeDistance" @fullscreen="fullscreen('plan')" @select="select" @begin="beginDrag" @move="drag" @end="endDrag"><VenueSelectionTools v-if="selected&&(stage==='model'||!isStructure(selected))" :locked="selected.locked" @action="selectionAction" /></VenuePlanCanvas></div>
        <button v-show="viewMode==='both'" class="venue-view-divider" role="separator" aria-label="调整二维三维宽度" aria-orientation="vertical" :aria-valuenow="split" :aria-valuemin="25" :aria-valuemax="75" @pointerdown="resizeSplit" @keydown.left.prevent="split=Math.max(25,split-5)" @keydown.right.prevent="split=Math.min(75,split+5)">⋮</button>
        <div class="venue-view venue-view-three" :inert="viewMode==='plan'" :aria-hidden="viewMode==='plan'"><Teleport :to="stage==='render'?renderPreviewTarget||'body':stage==='export'?exportPreviewTarget||'body':miniPreviewTarget||'body'" :disabled="stage==='render'?!renderPreviewTarget:stage==='export'?!exportPreviewTarget:!miniDocked||!miniPreviewTarget"><ThreePreview :drag-poses="dragPoses" :active="viewMode!=='plan'||miniDocked||stage==='render'||stage==='export'" :hidden-ids="stage==='render'||stage==='export'?[]:hiddenForView" :isolated="stage!=='render'&&stage!=='export'&&!!isolatedIds.length" :placing-items="assemblyLocal" :snap="snap" :placing="stage==='place'?placingObject:undefined" :placement-pose="placementPose" @preview-place="placementPose=$event" @place="placeAt" :miniature="miniDocked" v-if="validRoom" ref="threePreview" :visuals="assetUrls" @reload-visuals="refreshVisuals" :selected="stage==='place'||stage==='model'?selectedIds:[]" :editable="stage==='place'&&viewMode!=='plan'&&canEdit&&!busy" :panning="!selectionMode&&!measuring" :transform-mode="transformMode" :elevation-only="elevationOnly" @select="ids=>{if(stage==='model')selectBuilding(ids);else select(ids);}" @begin="beginDrag" @end="endDrag" @transform="drag" :exportable="false" @fullscreen="miniDocked?viewMode='three':fullscreen('three')" :camera="stage==='render'?renderCamera:null" :document="threeDocument"><VenueSelectionTools v-if="selected&&(stage==='model'||!isStructure(selected))" :locked="selected.locked" @action="selectionAction" /></ThreePreview></Teleport></div>
      </div>
    </section>

    <VenueOperationProgress /><header class="studio-identity"><RouterLink class="studio-back" :to="activityMode?activityLocation(route,project,activity):'/resources?kind=VENUE'" :aria-label="activityMode?$t('返回活动'):$t('返回共享场地')" :title="activityMode?$t('返回活动'):$t('返回共享场地')"><ArtIcon name="home" :size="25" /></RouterLink><button type="button" class="studio-document" :disabled="!state" @click="openStage('venue');leftPanelOpen=true"><span>{{ state?.venueName||$t('场地编辑器') }}</span><ArtIcon name="down" :size="13" /></button><span class="studio-access" :title="activityMode?$t('保存只影响本活动。'):$t('共享底图')"><ArtIcon name="lock" :size="12" />{{ !canEdit&&state?$t('只读'):activityMode?$t('活动方案'):$t('共享底图') }}</span></header>

    <nav class="studio-commandbar" aria-label="场地编辑工具">
      <details class="studio-menu venue-file-menu"><summary><ArtIcon name="folder" :size="22" /><span>文件</span><ArtIcon class="studio-menu-arrow" name="down" :size="10" /></summary><div class="studio-menu-content"><button :disabled="busy||loading" @click="reload">重新读取</button><button v-if="!activityMode&&canEdit" :disabled="busy" @click="saveTemplate">保存为模板</button><button @click="openStage('venue');leftPanelOpen=true">场地概况</button><button @click="focusMode?leaveFullscreen():fullscreen(viewMode)">{{ focusMode?'退出全屏':'浏览器全屏' }}</button></div></details>
      <button class="studio-command" :disabled="!canSave||!!blueprintPreview" @click="save" aria-label="保存方案" title="保存方案 · Ctrl S"><ArtIcon name="save" :size="22" /><span>{{ busy?'保存中':'保存' }}</span></button>
      <button class="studio-command" :disabled="!canEdit||!undoStack.length||busy" @click="undo" title="撤销 · Ctrl Z"><ArtIcon name="undo" :size="22" /><span>撤销</span></button><button class="studio-command" :disabled="!canEdit||!redoStack.length||busy" @click="redo" title="重做 · Ctrl Shift Z"><ArtIcon name="redo" :size="22" /><span>重做</span></button><i class="studio-command-divider" />

      <details class="studio-menu"><summary><ArtIcon name="ruler" :size="22" /><span>工具</span><ArtIcon class="studio-menu-arrow" name="down" :size="10" /></summary><div class="studio-menu-content">
        <button :disabled="!chosenVenue||!validRoom||busy||loading" :aria-pressed="activeCanvasTool==='select'" @click="activateCanvasTool('select')">{{ canEdit?'选择与移动':'选择物品' }}</button>
        <button :disabled="!chosenVenue||!validRoom||busy||loading" :aria-pressed="activeCanvasTool==='pan'" @click="activateCanvasTool('pan')">平移画布</button>
        <button :disabled="!chosenVenue||!validRoom||busy||loading" :aria-pressed="activeCanvasTool==='measure'" @click="activateCanvasTool('measure')">二维测距</button>
        <button :disabled="!canTransformSelection" :title="canTransformSelection?(viewMode==='three'?'拖动绿色旋转环':'旋转选中物品90°，R快捷键'):'请先选择未锁定的活动物品'" :aria-pressed="viewMode==='three'?activeCanvasTool==='rotate':undefined" @click="activateCanvasTool('rotate')">{{ viewMode==='three'?'旋转物品':'旋转90° · R' }}</button>
      </div></details>
      <details class="studio-menu"><summary><ArtIcon name="apps" :size="22" /><span>显隐</span><ArtIcon class="studio-menu-arrow" name="down" :size="10" /></summary><div class="studio-menu-content"><button :disabled="!selectedIds.length" @click="hideSelection">隐藏选中物品</button><button :disabled="!selectedIds.length" @click="isolateSelection">仅显示选中物品</button><button :disabled="!hiddenForView.length&&!isolatedIds.length" @click="restoreView">恢复全部物品</button><label><input v-model="snap" type="checkbox" />智能吸附</label><small class="studio-snap-help">墙面优先 · 边缘 / 中心 · 等净距 · 地面 / 桌台<br />Alt 临时关闭，距离标注可直接修改净距</small><label>吸附间距<select v-model.number="document.room.grid" aria-label="吸附间距" :disabled="!canEdit" @focus="checkpoint"><option v-for="n in [.01,.05,.1,.25,.5,1]" :key="n" :value="n">{{ n }} m</option></select></label><label><input v-model="labels" type="checkbox" :disabled="viewMode==='three'" />二维物品名称</label><label><input v-model="miniPreview" type="checkbox" :disabled="viewMode!=='plan'" />平面中的三维小窗</label><label><input v-model="inspectorOpen" type="checkbox" />属性面板</label><button @click="viewMode='both'">左右对照</button></div></details>
      <i class="studio-command-divider" /><button class="studio-command" :disabled="!chosenVenue" @click="openStage('export')"><ArtIcon name="file" :size="22" /><span>图纸清单</span></button><button class="studio-command studio-render-command" :disabled="!chosenVenue" @click="openStage('render')"><ArtIcon name="play" :size="23" /><span>渲染</span></button>
    </nav>

    <!-- 独立编辑器没有全站工具栏，切换主题时保留当前未保存的场地。 -->
    <div class="studio-utilities"><button type="button" aria-label="切换主题" title="切换主题" @click="toggleArtTheme($event)"><ArtIcon name="moon" :size="20" /></button><button type="button" :aria-pressed="inspectorOpen" aria-label="显示属性面板" title="属性面板" @click="inspectorOpen=!inspectorOpen"><ArtIcon name="settings" :size="21" /></button><button type="button" :aria-label="focusMode?'退出全屏':'全屏'" :title="focusMode?'退出全屏':'全屏'" @click="focusMode?leaveFullscreen():fullscreen(viewMode)"><ArtIcon name="fullscreen" :size="20" /></button></div>
    <nav v-if="state" class="studio-category-rail" aria-label="场地资源分类"><button v-for="item in [{id:'building',label:'场地建模',icon:'building'},{id:'furniture',label:'布置',icon:'apps'},{id:'stage',label:'舞台',icon:'play'},{id:'arrange',label:'排布',icon:'users'},{id:'mine',label:'已存素材',icon:'user'}]" :key="item.id" :aria-pressed="studioCategory===item.id&&leftPanelOpen" :disabled="!chosenVenue" @click="studioCategory===item.id&&leftPanelOpen?leftPanelOpen=false:openCategory(item.id as StudioCategory)"><span class="studio-category-icon"><ArtIcon :name="item.icon" :size="24" /></span><span>{{ item.label }}</span></button></nav>

    <template v-if="state">
      <Transition name="studio-panel"><aside v-show="leftPanelOpen&&(stage==='venue'||!chosenVenue)" class="studio-side-panel venue-overview-panel" aria-label="场地概况"><section  class="venue-overview" :aria-label="$t('场地选择与概况')">
            <h2>{{ $t('当前场地') }}</h2>
            <ResourcePicker v-if="activityMode && canEdit" :model-value="chosenVenue" :disabled="busy||loading||switchingVenue" :clearable="false" :project-id="project" :selected-label="state.venueName" kind="VENUE" :label="$t('选择场地')" @update:model-value="switchVenue" />
            <h3>{{ state.venueName }}</h3>
            <dl class="venue-facts"><div><dt>{{ $t('场地面积') }}</dt><dd>{{ roomArea }} <small>㎡</small></dd></div><div><dt>{{ $t('层高') }}</dt><dd>{{ document.room.height }} <small>m</small></dd></div><div><dt>{{ $t('现有物品') }}</dt><dd>{{ document.objects.length }}</dd></div><div><dt>{{ $t('座位') }}</dt><dd>{{ seats }}</dd></div></dl>
            <p class="editor-hint">{{ $t(document.room.geometry?(document.room.estimated?'已有轮廓，尺寸待校准':'已有场地底图，可继续摆放'):'还没有场地轮廓，请先建模') }}</p>
            <div class="venue-next-actions"><button class="primary-action" @click="openStage('model')">{{ $t('进入建模') }}</button><button class="secondary-action" :disabled="!document.room.geometry||document.room.estimated" @click="reuseModel">{{ $t('使用已有底图摆放') }}</button></div>
            <label class="editor-label venue-template">{{ $t('复用布局模板') }}<ArtSelect v-model="templateId" :disabled="!canEdit || busy" @change="applyTemplate"><option value="">{{ $t('选择模板…') }}</option><option v-for="t in state.templates.filter(item=>!item.name.startsWith('物品：'))" :key="t.id" :value="t.id">{{ t.name }}</option></ArtSelect></label>
            <button v-if="activityMode && canEdit && state.venueId" class="secondary-action" :disabled="busy||loading||switchingVenue" @click="switchVenue(state.venueId!)">{{ $t('重新从共享底图开始') }}</button>
            <small v-if="activityMode" class="editor-hint">{{ $t('保存只影响本活动。') }}</small>
          </section></aside></Transition>
      <Transition name="studio-panel"><aside v-show="leftPanelOpen&&studioCategory==='building'&&stage==='model'" class="studio-side-panel venue-model-sidebar" aria-label="建筑建模工具">
        <VenueBuildingPanel v-if="!buildingTask" ref="buildingPanel" :document="document" :disabled="!canEdit||busy" :pending="hasModelWork||!!blueprintPreview" :selected-wall="selectedWall" :selected-id="selectedIds[0]" @change="applyBuilding" @preview="buildingPreview=$event" @previewing="buildingPreviewActive=$event" @mode="buildingPlacement=$event" @wall="chooseBuildingWall" @boundary="buildingBoundary=$event" @select="selectBuilding($event?[$event]:[])" @tool="buildingTool" @import="importDrawing" @reference="buildingPanel?.escape();buildingTask=true;buildingPreview=undefined;buildingPreviewActive=false;buildingPlacement=undefined" @discard="discardBuildingDraft"><template #reference><div ref="modelControls" class="venue-model-controls" /></template></VenueBuildingPanel>
        <template v-else><button class="studio-panel-back" @click="buildingTask=false"><ArtIcon name="back" :size="16" />返回场地建模</button><h2>图纸与校准</h2><label class="secondary-action studio-reference-import">导入平面图<input type="file" accept=".pdf,.png,.jpg,.jpeg" aria-label="导入平面图" :disabled="!canEdit||busy" @change="importDrawing" /></label><p v-if="drawingName" class="studio-drawing-filename">{{ drawingName }}</p><div ref="modelControls" class="venue-model-controls" /><div ref="wallControlsTarget" /></template>
      </aside></Transition>

      <Transition name="studio-panel"><aside v-if="leftPanelOpen&&stage==='place'&&(studioCategory==='furniture'||studioCategory==='stage')" class="studio-side-panel venue-asset-drawer" aria-label="物品库"><h2>{{ studioCategory==='stage'?'舞台设备':'家具布置' }}</h2><label class="editor-label venue-library-search">{{ $t("搜索物品") }}<input v-model="itemSearch" type="search" placeholder="桌子、屏幕、签到墙…" /></label><fieldset :disabled="!canEdit || busy"><div class="venue-library-categories" :aria-label="$t('物品分类')"><button v-for="category in catalogCategories" :key="category" type="button" :aria-pressed="itemCategory===category" @click="itemCategory=category">{{ $t(category) }}</button></div><div class="editor-palette"><button v-for="type in visibleTypes" :key="type" :aria-pressed="placing&&itemType===type" :draggable="canEdit&&!busy" @dragstart="beginAssetDrag($event,type)" @click="startPlace(type)"><VenueAssetGlyph :type="type" /><span>{{ $t(objectPresets[type].label) }}</span><small v-if="type==='BACKDROP'">桁架＋底座＋灯布</small></button></div><p v-if="itemSearch&&!visibleTypes.length">没有找到物品</p><details class="venue-custom-asset"><summary>自定义尺寸与数量</summary><div class="venue-add-fields"><label class="editor-label">{{ $t("名称") }}<input v-model="itemName" maxlength="100" /></label><label class="editor-label">{{ $t("数量") }}<input v-model.number="quantity" type="number" min="1" max="300" step="1" /></label></div><button class="primary-action venue-add-button" @click="placing=true;panel='object'">{{ $t("添加物品") }}</button><details class="venue-details"><summary>{{ $t('调整物品尺寸') }} <small>{{ itemWidth }} × {{ itemLength }} × {{ itemHeight }} m</small></summary><div class="venue-input-grid"><label class="editor-label">{{ $t("宽(m)") }}<input v-model.number="itemWidth" :disabled="!!assemblySource.length" type="number" min=".02" max="300" step=".05" /></label><label class="editor-label">{{ $t("深(m)") }}<input v-model.number="itemLength" :disabled="itemType==='ROUND_TABLE'" type="number" min=".02" max="300" step=".05" /></label><label class="editor-label">{{ $t("高(m)") }}<input v-model.number="itemHeight" :disabled="!!assemblySource.length" type="number" min=".02" max="50" step=".05" /></label></div></details><details class="venue-details"><summary>{{ $t("颜色、座位与自定义模型") }}</summary><label class="editor-label">{{ $t("基本外形") }}<ArtSelect v-model="itemShape"><option value="box">{{ $t("长方体") }}</option><option value="cylinder">{{ $t("圆柱") }}</option><option value="ellipsoid">{{ $t("椭球") }}</option></ArtSelect></label><label class="editor-label">{{ $t("颜色") }}<input v-model="itemColor" :disabled="!!assemblySource.length" type="color" /></label><label class="editor-label">{{ $t("座位数") }}<input v-model.number="itemSeats" type="number" min="0" max="100" /></label><label class="editor-label">{{ $t("导入特殊模型（OBJ几何）") }}<input type="file" accept=".obj" @change="importModel" /></label><small v-if="itemModel">{{ $t("已导入 ") }}{{ itemModel.indices.length/3 }}{{ $t(" 个三角面；以实测长宽高校准，不读取纹理。") }}</small></details><button v-if="!activityMode" class="secondary-action" @click="saveItem">{{ $t("保存到物品库") }}</button></details></fieldset></aside></Transition>
      <Transition name="studio-panel"><aside v-if="leftPanelOpen&&stage==='place'&&studioCategory==='arrange'" class="studio-side-panel venue-arrange-panel" aria-label="排布与桌签"><h2>会场排布</h2><nav class="studio-panel-tabs" aria-label="排布类型"><button :aria-pressed="arrangeMode==='batch'" @click="arrangeMode='batch'">桌椅排布</button><button :aria-pressed="arrangeMode==='names'" @click="arrangeMode='names'">桌签</button></nav><fieldset v-if="arrangeMode==='batch'" :disabled="!canEdit || busy"><legend>{{ $t("批量生成排布") }}</legend><label class="editor-label">{{ $t("场景") }}<ArtSelect v-model="batch.pattern" @change="batchPreset"><option v-for="(title,k) in patternLabels" :key="k" :value="k">{{ $t(title) }}</option></ArtSelect></label><label v-if="['CLASSROOM','THEATER','ROUND'].includes(batch.pattern)" class="editor-check"><input v-model="batchByPeople" type="checkbox" />按参会人数生成</label><label v-if="batchByPeople" class="editor-label">参会人数<input v-model.number="batchPeople" type="number" min="1" max="2000" /></label><label class="editor-label">舞台方向<select v-model="stageDirection"><option value="top">朝向图纸上方</option><option value="bottom">朝向图纸下方</option></select></label><label class="editor-label">中央通道净宽(m)<input v-model.number="batch.aisleWidth" type="number" min="0" max="10" step=".1" /></label><label class="editor-label">间距参照<select v-model="batch.gapMode"><option value="seating">含椅子的占地边缘</option><option value="objects">桌子 / 主物品边缘</option></select></label><div class="venue-input-grid"><label v-for="(title,k) in {rows:'排数',columns:'每排组数',chairs:'每组椅子'}" :key="k" class="editor-label">{{ $t(title) }}<input v-model.number="batch[k]" type="number" :step="['rows','columns','chairs'].includes(k)?1:.05" min="0" /></label></div><details class="venue-details"><summary>{{ $t("尺寸、间距与起点") }}</summary><div class="venue-input-grid"><label v-for="(title,k) in {startX:'起点X(m)',startY:'起点Y(m)',gapX:'横向净距(m)',gapY:'纵向净距(m)',width:'桌 / 物品宽(m)',length:'桌 / 物品深(m)',height:'桌 / 物品高(m)'}" :key="k" class="editor-label">{{ $t(title) }}<input v-model.number="batch[k]" type="number" step=".05" min="0" /></label></div></details><p class="editor-hint">{{ $t("起点是第一组桌子或椅子的中心。U形及回字按边缘组生成，生成时保留已有物品；超出边界会整批拒绝。") }}</p><button class="secondary-action" @click="previewBatch">{{ $t("预览排布") }}</button><button class="primary-action" :disabled="!previewItems.length" @click="generate">{{ $t("确认添加布局") }}</button><button v-if="previewItems.length" class="secondary-action" @click="previewItems=[]">{{ $t("取消预览") }}</button></fieldset>
           <fieldset v-if="arrangeMode==='names'" :disabled="!canEdit || busy"><legend>{{ $t("桌签配置") }}</legend><label class="editor-label">{{ $t("桌签文字（每行一张）") }}<textarea v-model="names" rows="7" :placeholder="$t('张三\\n某某企业\\n嘉宾席')" /></label><button v-if="activityMode" class="secondary-action" @click="rosterNames">{{ $t("从正式名单读取姓名") }}</button><div class="venue-input-grid"><label class="editor-label">{{ $t("宽(m)") }}<input v-model.number="nameWidth" type="number" min=".02" max="3" step=".01" /></label><label class="editor-label">{{ $t("深(m)") }}<input v-model.number="nameLength" type="number" min=".02" max="3" step=".01" /></label><label class="editor-label">{{ $t("高(m)") }}<input v-model.number="nameHeight" type="number" min=".02" max="3" step=".01" /></label><label class="editor-label">{{ $t("背景色") }}<input v-model="nameColor" type="color" /></label></div><button class="primary-action" @click="createNames">{{ $t("生成桌签") }}</button><p class="editor-hint">{{ $t("有桌子时依次放在桌面，无桌子时排列在地面，可再拖动和改名。") }}</p><h3>{{ $t("批量编号文字") }}</h3><label class="editor-label">{{ $t("前缀") }}<input v-model="namePrefix" maxlength="100" /></label><label class="editor-label">{{ $t("数量") }}<input v-model.number="quantity" type="number" min="1" max="300" /></label><button class="secondary-action" @click="numberedNames">{{ $t("生成文字列表") }}</button></fieldset>
          </aside></Transition>
      <Transition name="studio-panel"><aside v-if="leftPanelOpen&&stage==='place'&&studioCategory==='mine'" class="studio-side-panel venue-my-panel" aria-label="已存素材"><h2>已存素材</h2><p class="editor-hint">当前场地保存的物品预设、组合和布局模板，可直接复用。</p><details open class="studio-my-section"><summary>物品预设</summary><div class="editor-palette"><button v-for="item in savedItems" :key="item.id" @click="useItem(item.id);placing=true"><VenueAssetGlyph :type="item.document.objects[0]?.type||'CUSTOM'" /><span>{{ item.name.slice(3) }}</span></button></div><p v-if="!savedItems.length" class="editor-hint">选中物品后，可将尺寸和主视觉保存为预设。</p></details><section class="studio-assembly-library" aria-label="组合素材库"><h3>组合素材</h3><div class="editor-palette"><button v-for="item in assemblyTemplates" :key="item.id" :draggable="canEdit&&!busy" @dragstart="dragAssembly($event,item.id)" @click="useAssembly(item.id)"><VenueAssetGlyph type="TABLE" /><span>{{ item.name.slice(3) }}</span><small>{{ item.document.objects.length }} 件 · 整组拖入</small></button></div><p v-if="!assemblyTemplates.length" class="editor-hint">多选桌椅后，在更多操作中保存组合。</p></section><details class="studio-my-section"><summary>布局模板</summary><label class="editor-label">复用布局模板<ArtSelect v-model="templateId" :disabled="!canEdit||busy" @change="applyTemplate"><option value="">选择模板…</option><option v-for="item in state.templates.filter(t=>!t.name.startsWith('物品：')&&!t.name.startsWith('组合：'))" :key="item.id" :value="item.id">{{ item.name }}</option></ArtSelect></label></details><section class="venue-scene-tree" aria-label="场景对象"><h2>{{ $t('场景对象') }} <small>{{ document.objects.length }}</small></h2><input v-model="objectSearch" type="search" :aria-label="$t('搜索场景对象')" placeholder="搜索场景对象" /><details v-for="group in sceneGroups" :key="group.name" :open="group.name==='活动布置'||group.items.some(o=>selectedIds.includes(o.id))"><summary>{{ $t(group.name) }} <small>{{ group.items.length }}</small></summary><div class="venue-object-list"><div v-for="o in group.items" :key="o.id" class="studio-object-row" :class="{'is-hidden':hiddenForView.includes(o.id)}"><button :class="{selected:selectedIds.includes(o.id)}" :aria-pressed="selectedIds.includes(o.id)" @dblclick="select([o.id]);focusSelection()" @click="selectTree($event,o.id)"><span :style="{background:o.color}" />{{ o.label }}<small v-if="o.locked">{{ $t('锁定') }}</small><small v-if="hiddenForView.includes(o.id)">隐藏</small></button><button class="studio-object-visibility" :aria-label="(hiddenForView.includes(o.id)?'显示':'隐藏')+o.label" :title="hiddenForView.includes(o.id)?'显示所在组合':'隐藏所在组合'" @click="toggleObject(o.id)"><ArtIcon :name="hiddenForView.includes(o.id)?'eyeOff':'eye'" :size="15" /></button></div></div></details></section></aside></Transition>

      <Transition name="studio-panel"><aside v-show="inspectorOpen&&stage!=='model'&&stage!=='render'&&stage!=='export'" class="studio-inspector" aria-label="场地属性"><div v-show="miniDocked" ref="miniPreviewTarget" class="venue-mini-dock" aria-label="三维小窗预览" /><section ref="tools" class="editor-pane venue-tools"><header class="studio-inspector-heading"><h2>{{ placing?itemName+' · 待放置':inspectorMode!=='properties'?operationTitles[inspectorMode]:selected?selected.label:selectedWall!==undefined&&stage==='model'?'墙段 '+(selectedWall+1):'场地设置' }}</h2><button class="studio-icon-button" title="收起属性" aria-label="收起属性" @click="inspectorOpen=false"><ArtIcon name="close" :size="16" /></button></header><template v-if="selected&&stage==='place'&&inspectorMode!=='properties'&&!placing"><button class="studio-panel-back" @click="inspectorMode='properties';arrayPreview=[]"><ArtIcon name="back" :size="15" />返回物品属性</button><VenueEditPanel :tab="inspectorMode" :objects="document.objects" :selected="selectedIds" :reference="activeReference" :templates="state.templates" :preview-count="arrayPreview.length" :busy="busy||!canEdit" :can-save-assembly="!activityMode&&canEdit" @reference="setReference" @align="alignReference" @array-preview="previewArray" @array-apply="applyArray" @array-cancel="arrayPreview=[]" @replace="replaceItems" @material="materialItems" @save-assembly="saveAssembly" /></template><!-- 待放置参数属于工具状态，实时驱动二维轮廓和三维小窗；按 Esc 取消不会改动旧选中物品。 -->
<section v-if="placing" class="studio-placement-properties" aria-label="待放置物品属性"><p class="editor-hint">调整参数后，移动鼠标即可预览；点击画布放置，Esc 取消。</p><label class="editor-label">待放宽(m)<input v-model.number="itemWidth" :disabled="!!assemblySource.length" type="number" min=".02" step=".01" /></label><label class="editor-label">待放深(m)<input v-model.number="itemLength" :disabled="!!assemblySource.length" type="number" min=".02" step=".01" /></label><label class="editor-label">待放高(m)<input v-model.number="itemHeight" :disabled="!!assemblySource.length" type="number" min=".02" step=".01" /></label><label class="editor-label">待放旋转(°)<input v-model.number="placementRotation" type="number" step="15" /></label><label class="editor-label">待放离地(m)<input v-model.number="placementBottom" type="number" min="0" step=".01" placeholder="自动贴地 / 桌台" /></label><label class="editor-label">待放颜色<input v-model="itemColor" :disabled="!!assemblySource.length" type="color" /></label><output v-if="placementPose" aria-label="待放位置">X {{ placementPose.x.toFixed(2) }} / Y {{ placementPose.y.toFixed(2) }} · 离地 {{ (placementBottom??placementPose.bottom).toFixed(2) }} m</output><button class="secondary-action" @click="placing=false">取消放置</button></section><button v-if="stage==='place'&&selected&&isStructure(selected)" class="secondary-action" @click="editSelectedBuilding">{{ $t('在建模中编辑固定构件') }}</button>
          <fieldset v-if="!placing&&inspectorMode==='properties'&&(stage==='place'||stage==='model') && selected" :disabled="!canEdit || busy || stage==='place'&&isStructure(selected)"><legend>{{ selectedIds.length>1?$t("已选{0}件，属性编辑首件",[selectedIds.length]):$t("物品属性") }}</legend><label class="editor-label">{{ $t("名称 / 桌签文字") }}<input v-model="selected.label" maxlength="160" @focus="checkpoint" /></label><section class="studio-elevation"><label class="editor-label">{{ $t('离地高度(m)') }}<input :value="selected.bottom??(selected.type==='NAMEPLATE'?supportHeight(selected,document.objects):0)" type="number" min="0" :max="Math.max(0,document.room.height-selected.height)" step=".01" @focus="checkpoint" @input="selected.bottom=Number(($event.target as HTMLInputElement).value)" /></label><div><button type="button" @click="mutate(()=>selected!.bottom=0)">落地</button><button type="button" @click="mutate(()=>selected!.bottom=supportHeight(selected!,document.objects))">落到桌台</button></div><small>三维拖动绿色轴升降 · Alt 暂停吸附</small></section><div class="venue-input-grid"><label v-for="(title,k) in {width:'宽(m)',length:'深(m)',height:'高(m)'}" :key="k" class="editor-label">{{ $t(title) }}<input v-model.number="selected[k]" type="number" step=".05" min=".02" :max="k==='height'?50:300" @focus="checkpoint" /></label></div><details class="venue-details"><summary>{{ $t('位置与转角') }}</summary><div class="venue-input-grid"><label v-for="(title,k) in {x:'横坐标(m)',y:'纵坐标(m)',rotation:'旋转(°)'}" :key="k" class="editor-label">{{ $t(title) }}<input v-model.number="selected[k]" type="number" :step="k==='rotation'?5:.05" :min="k==='rotation'?-360:0" :max="k==='rotation'?360:300" @focus="checkpoint" /></label></div></details><label v-if="['TABLE','ROUND_TABLE','CHAIR','SOFA','CHECKIN'].includes(selected.type)" class="editor-label">{{ $t('座位数') }}<input v-model.number="selected.seats" type="number" min="0" max="100" @focus="checkpoint" /></label><label class="editor-label">{{ $t("颜色") }}<input v-model="selected.color" type="color" @focus="checkpoint" /></label><template v-if="selected.type==='NAMEPLATE'"><label class="editor-label">{{ $t("关联桌位") }}<ArtSelect v-model="selected.tableId" @focus="checkpoint"><option :value="undefined">{{ $t("未关联") }}</option><option v-for="o in document.objects.filter(item=>['TABLE','ROUND_TABLE','CHECKIN','COFFEE_TABLE'].includes(item.type))" :key="o.id" :value="o.id">{{ o.label }}</option></ArtSelect></label><label class="editor-label">{{ $t("关联座位") }}<ArtSelect v-model="selected.seatId" @focus="checkpoint"><option :value="undefined">{{ $t("未关联") }}</option><option v-for="o in document.objects.filter(item=>item.type==='CHAIR')" :key="o.id" :value="o.id">{{ o.label }}</option></ArtSelect></label><label v-if="activityMode" class="editor-label">{{ $t("活动名单") }}<ArtSelect v-model="selected.rosterId" @focus="checkpoint"><option :value="undefined">{{ $t("未关联") }}</option><option v-if="selected.rosterId && !rosterRows.some(item=>item.id===selected?.rosterId)" :value="selected.rosterId">{{ $t("已有名单关联（读取名单后可调整）") }}</option><option v-for="o in rosterRows" :key="o.id" :value="o.id">{{ o.name }}</option></ArtSelect></label><button v-if="activityMode" class="secondary-action" @click="rosterNames">{{ $t("读取本场正式名单") }}</button></template><label v-if="selected.type==='SCREEN'" class="editor-label">{{ $t('屏幕弧度(°)') }}<input type="number" :value="selected.screenCurve??0" :min="-MAX_SCREEN_CURVE" :max="MAX_SCREEN_CURVE" step="1" aria-describedby="screen-curve-hint" @change="changeScreenCurve($event.target as HTMLInputElement)" /><small id="screen-curve-hint">{{ $t('0° 为直屏，正值两端朝屏幕正面，负值朝背面。') }}</small></label><section v-if="['SCREEN','BACKDROP'].includes(selected.type)" class="venue-visual-settings"><h3>{{ $t('主视觉') }}</h3><img v-if="selected.visual&&assetUrls[selected.visual.assetId]" :src="assetUrls[selected.visual.assetId]" alt="物品主视觉预览" /><label class="editor-label">{{ $t('上传主视觉（PNG/JPG）') }}<input type="file" accept="image/png,image/jpeg" @change="uploadVisual" /></label><small>{{ $t('支持30MB的PNG/JPG高清原图；大尺寸图片自动生成适配副本，画面正面朝向二维图的上方。') }}</small><template v-if="selected.visual"><label class="editor-label">{{ $t('画面适配') }}<select v-model="selected.visual.fit" @focus="checkpoint"><option value="contain">完整显示</option><option value="cover">铺满裁剪</option></select></label><label v-if="selected.type==='SCREEN'" class="editor-label">{{ $t('屏幕亮度') }}<input v-model.number="selected.visual.brightness" type="range" min="0" max="3" step=".1" @pointerdown="checkpoint" /></label><button type="button" class="secondary-action" @click="checkpoint();delete selected.visual">{{ $t('移除画面') }}</button></template><p v-if="visualError" role="status">{{ visualError }} <button type="button" @click="refreshVisuals">重试</button></p></section><label class="editor-label">{{ $t('归属') }}<select :value="isStructure(selected)?'structure':'event'" @change="checkpoint();selected.role=($event.target as HTMLSelectElement).value as 'structure'|'event'"><option value="event">活动布置</option><option value="structure">固定建筑</option></select></label><template v-if="selected.opening"><label class="editor-label">{{ $t('门窗形式') }}<select v-model="selected.opening.kind" @focus="checkpoint"><option v-if="selected.type==='WINDOW'" value="window">玻璃窗</option><template v-else><option value="single">单开门</option><option value="double">双开门</option><option value="glass">玻璃门</option><option value="open">开放通道</option></template></select></label><label v-if="selected.type==='DOOR'&&selected.opening.kind!=='open'" class="editor-label">{{ $t('开启角度(°)') }}<input v-model.number="selected.opening.angle" type="number" min="0" max="110" step="5" @focus="checkpoint" /></label></template><label class="editor-check"><input v-model="selected.locked" type="checkbox" @focus="checkpoint" />{{ $t("锁定物品位置") }}</label><div class="venue-operation-grid"><button v-if="!activityMode" class="secondary-action" @click="saveSelectedItem">保存为物品预设</button><button class="secondary-action" @click="duplicate">{{ $t("复制选中") }}</button><button class="secondary-action" @click="rotate(90)">{{ $t("旋转90°") }}</button><button class="secondary-action danger-text" @click="remove">{{ $t("删除未锁定项") }}</button></div><details class="venue-details" :open="selectedIds.length>1"><summary>{{ $t('对齐、组合与批量修改') }}</summary><div class="venue-operation-grid"><button class="secondary-action" :disabled="selectedIds.length<2" @click="group">{{ $t("编为一组") }}</button><button class="secondary-action" @click="ungroup">{{ $t("解除分组") }}</button><button class="secondary-action" :disabled="selectedIds.length<2" @click="align('x')">{{ $t("左右居中") }}</button><button class="secondary-action" :disabled="selectedIds.length<2" @click="align('y')">{{ $t("上下对齐") }}</button><button class="secondary-action" :disabled="selectedIds.length<3" @click="space('x')">{{ $t("水平等间距") }}</button><button class="secondary-action" :disabled="selectedIds.length<3" @click="space('y')">{{ $t("垂直等间距") }}</button><button class="secondary-action" :disabled="selectedIds.length<2" @click="applyProperties">{{ $t("尺寸颜色应用到选中") }}</button></div></details><p class="editor-hint">{{ $t("按方向键微调，Shift以1米移动；Delete删除未锁定项，Ctrl+Z撤销。三维绿色轴调整离地高度；双击地面进入漫游，按 Alt 临时关闭吸附。") }}</p></fieldset>
          <template v-if="!placing&&!selected&&!(selectedWall!==undefined&&stage==='model')"><div class="studio-room-metrics"><span>场地面积<strong>{{ roomArea }}<small>㎡</small></strong></span><span>座位数<strong>{{ seats }}<small>席</small></strong></span></div><fieldset :disabled="!canEdit || busy"><legend>{{ $t("场地底图") }}</legend><label class="editor-label">{{ $t("方案名称") }}<input v-model="document.name" maxlength="160" @focus="checkpoint" /></label><div class="venue-input-grid"><label class="editor-label">{{ $t("范围宽(m)") }}<input v-model.number="document.room.width" type="number" min="1" max="300" step=".1" @focus="checkpoint" /></label><label class="editor-label">{{ $t("范围长(m)") }}<input v-model.number="document.room.length" type="number" min="1" max="300" step=".1" @focus="checkpoint" /></label><label class="editor-label">{{ $t("层高(m)") }}<input v-model.number="document.room.height" type="number" min="1" max="50" step=".1" @focus="checkpoint" /></label><label class="editor-label">{{ $t("吸附(m)") }}<ArtSelect v-model.number="document.room.grid" @focus="checkpoint"><option v-for="n in [.01,.05,.1,.25,.5,1]" :key="n" :value="n">{{ n }}</option></ArtSelect></label></div><label class="editor-check"><input v-model="document.room.estimated" type="checkbox" @focus="checkpoint" />{{ $t("尺寸为估算值，需现场复核") }}</label><p class="editor-hint">{{ $t("以实际测得的长宽建立矩形底图，柱子、固定设施和出入口通过物品库添加并锁定。仅有面积无法确定场地形状。") }}</p><details class="venue-details"><summary>{{ $t("仅知道面积：生成估算底图") }}</summary><label class="editor-label">{{ $t("面积(㎡)") }}<input v-model.number="area" type="number" min="1" max="90000" /></label><label class="editor-label">{{ $t("长 / 宽比例") }}<input v-model.number="ratio" type="number" min=".1" max="10" step=".1" /></label><button class="secondary-action" @click="estimate">{{ $t("生成估算底图") }}</button><p class="editor-hint">{{ $t("生成后保留现有物品，越界项会提示调整。") }}</p></details></fieldset></template><button v-if="issues.length" class="studio-layout-issues" @click="openStage('export')">{{ issues.length }} 项布局提示<ArtIcon name="down" :size="13" /></button></section></aside></Transition>
      <div v-if="(hiddenIds.length||isolatedIds.length)&&stage!=='render'&&stage!=='export'" class="studio-visibility-status" role="status"><span>{{ isolatedIds.length?'隔离显示':'临时隐藏' }} · {{ hiddenForView.length }} 件未显示</span><small>仅编辑视图，导出保留全部物品</small><button @click="restoreView">恢复全部物品</button></div><nav v-if="chosenVenue&&stage!=='render'&&stage!=='export'" class="studio-view-control" aria-label="画布布局"><button aria-keyshortcuts="1" :aria-pressed="viewMode==='plan'" @click="viewMode='plan'">平面 <small>1</small></button><span /><button aria-keyshortcuts="3" :aria-pressed="viewMode==='three'" @click="viewMode='three'">3D <small>3</small></button></nav>
      <div v-if="chosenVenue&&stage!=='render'&&stage!=='export'" class="studio-zoom-control"><button :aria-pressed="!selectionMode" aria-label="平移画布" title="平移画布" @click="activateCanvasTool(selectionMode?'pan':'select')"><ArtIcon name="pan" :size="18" /></button><button aria-label="适合画布" title="适合画布" @click="fitCanvas"><ArtIcon name="fullscreen" :size="17" /></button><i /><button :disabled="canvasScale<=MIN_VIEW_SCALE*100" aria-label="缩小画布" title="缩小画布" @click="zoomCanvas(.8)">−</button><output aria-label="当前缩放">{{ canvasScale }}%</output><input type="range" :min="MIN_VIEW_SCALE*100" :max="MAX_VIEW_SCALE*100" step="1" :value="canvasScale" aria-label="画布缩放" @input="setCanvasScale(Number(($event.target as HTMLInputElement).value))" /><button :disabled="canvasScale>=MAX_VIEW_SCALE*100" aria-label="放大画布" title="放大画布" @click="zoomCanvas(1.25)">＋</button></div>
      <div v-if="stage==='place'&&(placing||measuring||!selectionMode||viewMode==='three'&&transformMode==='rotate'&&selected)" class="studio-canvas-instruction" role="status"><template v-if="placing"><span>{{ itemName }} · {{ placementRotation }}° · 点击或拖入摆放</span><button @click="placementRotation=(placementRotation+90)%360" title="R 旋转，Shift+R 微调15°">旋转 R</button><label><input v-model="repeatPlacement" type="checkbox" />连续摆放</label><span>Shift 连放 · Alt 关闭吸附 · Esc 取消</span></template><template v-else-if="measuring">点击两点测量净距 · Esc 结束</template><template v-else-if="!selectionMode">拖动画布平移视图 · Esc 返回选择</template><template v-else>拖动绿色旋转环调整角度 · R 旋转90° · Esc 返回移动</template></div>
      <Transition name="studio-output"><section v-show="stage==='render'||stage==='export'" class="studio-output"><header><button class="studio-panel-back" @click="closeOutput"><ArtIcon name="back" :size="18" />返回编辑</button><h2>{{ stage==='render'?'效果图':'图纸与清单' }}</h2><button class="studio-icon-button" aria-label="关闭输出面板" @click="closeOutput"><ArtIcon name="close" /></button></header><VenueRenderPanel v-if="chosenVenue" v-show="stage==='render'" :active="stage==='render'" :document="document" :venue-id="chosenVenue" :project="project" :activity="activity" :editable="canEdit" :disabled="busy || hasModelWork || !!blueprintPreview" @model="openStage('model')" @camera="renderCamera=$event" @change="value=>mutate(()=>document=value)"><template #preview><div ref="renderPreviewTarget" class="venue-render-preview" /></template></VenueRenderPanel><div v-if="stage==='export'" class="studio-export-content"><section class="venue-downloads" :aria-label="$t('导出文件')"><h2>{{ $t('导出文件') }}</h2><div><h3>{{ $t('图纸与效果') }}</h3><button class="primary-action" :disabled="busy" @click="exportPlan(true)">{{ $t('导出平面PNG（4K）') }}</button><button class="secondary-action" @click="exportPlan()">{{ $t('导出平面SVG') }}</button><button class="secondary-action" :disabled="busy || !validRoom" @click="exportThree">{{ $t('导出三维图（4K）') }}</button></div><div><h3>{{ $t('物料与桌签') }}</h3><button class="secondary-action" @click="exportMaterials">{{ $t('导出物料CSV') }}</button><button class="secondary-action" :disabled="!nameplates.length" @click="exportNames">{{ $t('导出桌签CSV') }}</button><button class="secondary-action" :disabled="!nameplates.length" @click="printNames">{{ $t('打印桌签') }}</button></div></section> <section class="studio-export-review"><div ref="exportPreviewTarget" class="studio-export-preview" /><section  class="venue-checks" :aria-label="$t('检查与物料')">
            <header class="venue-section-heading"><h2>{{ $t('布局检查') }}</h2><span>{{ $t('{0}项提示',[issues.length]) }}</span></header>
            <p v-if="!issues.length" class="editor-hint">{{ $t('未发现越界或明显重叠。通道与现场条件仍需核对。') }}</p>
            <button v-for="(issue,index) in issues.slice(0,100)" :key="index" class="venue-issue" :class="{blocking:issue.blocking}" @click="select([issue.id,...(issue.other?[issue.other]:[])])">{{ $t(issue.message) }} <span>→</span></button>
            <header class="venue-section-heading venue-material-heading"><h2>{{ $t('物料清单') }}</h2><span>{{ $t('{0}席 · {1}张桌签',[seats,nameplates.length]) }}</span></header>
            <div class="venue-material-table"><table><thead><tr><th>{{ $t('物料') }}</th><th>{{ $t('尺寸(m)') }}</th><th>{{ $t('数量') }}</th></tr></thead><tbody><tr v-for="(v,index) in materials" :key="index"><td>{{ v.label }}</td><td>{{ v.width }} × {{ v.length }} × {{ v.height }}</td><td>{{ v.quantity }}</td></tr><tr v-if="!materials.length"><td colspan="3">{{ $t('尚未添加物品') }}</td></tr></tbody></table></div>
          </section></section></div></section></Transition>
    </template>
    <div v-if="loading" class="editor-loading">正在读取场地方案…</div><p v-else-if="!chosenVenue&&!error" class="studio-empty-instruction">请先选择共享场地</p>
    <div class="studio-notices"><p v-if="error" class="editor-error" role="alert">{{ $t(error) }}</p><FormDraftNotice v-if="canEdit&&(personalDraft.available.value||['error','conflict'].includes(personalDraft.status.value))" :draft="personalDraft" /><p v-if="hasModelWork&&stage!=='model'" class="venue-draft-notice" role="status">还有未完成的建模草稿。<button @click="openCategory('building');buildingTask=true">返回校准</button></p></div>
    <div v-if="state" class="studio-save-state venue-draft-status" role="status"><span :class="{'is-dirty':dirty||hasModelWork}" />{{ personalDraft.status.value==='saving'?'正在保存草稿…':(dirty||hasModelWork)?personalDraft.status.value==='saved'?'草稿已保存 · 待正式保存':'待正式保存':!canEdit?'只读方案':'方案已保存' }}<small class="studio-scope-note">{{ activityMode?'· 本场活动方案，不修改共享底图':'· 共享底图，供后续活动复用' }}</small></div>
    <p v-if="message" class="studio-feedback" role="status">{{ $t(message) }}</p>
  </main>
</template>

<style scoped>
/* 业务表单、概况和物料表保留局部样式；工作页布局统一由 venue-studio.css 维护。 */
.venue-editor{max-width:none;min-width:0}
.venue-input-grid,.venue-operation-grid{display:grid;grid-template-columns:1fr 1fr}
.venue-details summary small{display:block;font-weight:400;color:var(--rs-text-secondary)}
.venue-object-list{display:grid}.venue-object-list button{text-align:left}
.venue-object-list button>span{width:12px;height:12px;flex-shrink:0;border-radius:2px}
.venue-template{margin-top:24px}
.venue-overview h2{font-size:14px;margin:0 0 20px;color:var(--rs-text-secondary)}
.venue-overview h3{font-size:22px;line-height:1.4;margin:12px 0 24px;overflow-wrap:anywhere}
.venue-facts{display:grid;grid-template-columns:1fr 1fr;gap:24px 16px;margin:0 0 24px}
.venue-facts dt{font-size:12px;color:var(--rs-text-secondary);margin-bottom:8px}
.venue-facts dd{margin:0;font-size:24px;font-variant-numeric:tabular-nums}
.venue-facts dd small{font-size:13px;color:var(--rs-text-secondary)}
.venue-next-actions{display:grid;gap:10px;margin:24px 0}
.venue-overview :deep(.resource-picker){min-width:0;width:100%}
.venue-section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
.venue-section-heading h2,.venue-downloads h2{font-size:17px;margin:0}
.venue-section-heading>span{font-size:13px;color:var(--rs-text-secondary)}
.venue-issue{display:flex;align-items:start;justify-content:space-between;gap:12px;width:100%;padding:12px;border:1px solid var(--rs-border);border-radius:5px;background:var(--rs-surface);color:var(--rs-text);text-align:left;font:inherit;font-size:13px;margin:8px 0;cursor:pointer;line-height:1.7}
.venue-issue.blocking{color:var(--rs-danger)}
.venue-material-heading{margin-top:32px}.venue-material-table{overflow-x:auto}
.venue-material-table table{border-collapse:collapse;width:100%;font-size:13px;text-align:left}
.venue-material-table th,.venue-material-table td{padding:14px 8px;border-bottom:1px solid var(--rs-border)}
.venue-material-table th{font-weight:500;color:var(--rs-text-secondary)}
.venue-material-table td:nth-child(2){white-space:nowrap;font-variant-numeric:tabular-nums}
.venue-material-table td:last-child{text-align:right}
.venue-downloads h3{width:100%;font-size:13px;font-weight:500;color:var(--rs-text-secondary);margin:20px 0 12px}
.venue-downloads>div{display:flex;flex-wrap:wrap;gap:8px}
.venue-estimate{padding:12px;border:1px solid var(--rs-border);border-radius:5px;color:var(--rs-text-secondary);font-size:13px;line-height:1.8}
.venue-draft-notice button{margin-left:12px}
</style>
