<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElDialog, ElMessageBox } from 'element-plus';
import { aiImages, aiModelLabels, type AiAvailability, type AiFormat, type AiGalleryItem, type AiJob, type AiKind, type AiModel, type AiRegion, type AiResult } from '../api/ai-images';
import AiImageArchive from '../components/AiImageArchive.vue';
import AiImageGallery from '../components/AiImageGallery.vue';
import DesignCanvas from '../components/DesignCanvas.vue';
import AiImageGuide from '../components/AiImageGuide.vue';
import AiImageQueue from '../components/AiImageQueue.vue';
import AiImageRegion from '../components/AiImageRegion.vue';
import AppIcon from '../components/AppIcon.vue';
import WorkspacePageHeader from '../components/workspace/WorkspacePageHeader.vue';
import { useAuthStore } from '../stores/auth';
import { useAiImagePlan } from '../composables/useAiImagePlan';

// 创作表单、个人图库和任务轮询共用当前员工会话。图库页码由常驻的图库组件保存。
const auth = useAuthStore();
const modes: { kind: AiKind; label: string }[] = [
  { kind: 'GENERATE', label: '生成图片' }, { kind: 'EDIT', label: '参考图改图' },
  { kind: 'SPLIT', label: '拆分图层' }, { kind: 'UPSCALE', label: '等比放大' },
];
const formats: { id: AiFormat; label: string }[] = [
  { id: 'LANDSCAPE', label: '横屏 16:9' }, { id: 'PORTRAIT', label: '竖屏 9:16' }, { id: 'SQUARE', label: '方形 1:1' },
  { id: 'FOUR_THREE', label: '4:3' }, { id: 'THREE_FOUR', label: '3:4' }, { id: 'THREE_TWO', label: '3:2' },
  { id: 'TWO_THREE', label: '2:3' }, { id: 'ULTRAWIDE', label: '宽屏 21:9' }, { id: 'CUSTOM', label: '自定义宽高' },
];
// 上屏文案按字段示范，助手用这些标签安排主次，提交时仍沿用图片描述。
const generationExample = [
  '做一张正式的政企活动舞台主屏',
  '主标题：中小企业数智转型与产业协同发展大会',
  '副标题：政策解读与供需对接专场',
  '活动日期：2026年12月18日',
  '举办地点：福建·福州',
].join('\n');
const label = (kind: AiKind) => modes.find(item => item.kind === kind)?.label ?? kind;
const mode = ref<AiKind>('GENERATE');
const generationModel = ref<AiModel>();
const editModel = ref<AiModel>();
const prompt = ref('');
const referenceNotes = ref('');
const format = ref<AiFormat>('LANDSCAPE');
const megapixels = ref(4);
const width = ref(1240);
const height = ref(948);
const scale = ref(2);
const layers = ref(8);
const expandPrompt = ref(false);
const localEdit = ref(false);
const region = ref<AiRegion>();
const image = ref<File>();
const localUrl = ref('');
const source = ref<{ item: AiResult; thumbnail?: string | null; original?: string }>();
const imageInput = ref<HTMLInputElement>();
// undefined 关闭画布，null 表示创建空白稿。
const design = ref<AiResult | null>();
const gallery = ref<InstanceType<typeof AiImageGallery>>();
const jobs = ref<AiJob[]>([]);
const section = ref<'gallery' | 'queue'>('gallery');
const picking = ref(false);
const connection = ref<AiAvailability>();
const statusUnavailable = ref(false);
const latestResult = ref<AiJob>();
const latestImage = ref<{ id: string; url: string }>();
const submittedId = ref('');
const preview = ref<AiResult>();
const previewUrl = ref('');
const previewError = ref('');
const archive = ref<AiResult>();
const archived = ref<{ project: string; id: string }>();
const error = ref('');
const loadError = ref('');
const deleting = ref(false);
const submitting = ref(false);
const guideOpen = ref(false);
const guideTrigger = ref<HTMLButtonElement>();
const { draft: planDraft, copy: planCopy, planId, ready: planReady, busy: planBusy,
  message: planMessage, error: planError, request: requestPlan, clear: clearPlan } = useAiImagePlan();
const models = computed<AiModel[]>(() => connection.value?.models ?? ['H3']);
// 新会话的两种任务各自优先选择可用的 Qwen，手选模型在本页内分别保留。
const model = computed<AiModel>({
  get() {
    const selected = mode.value === 'EDIT' ? editModel.value : generationModel.value;
    if (selected && models.value.includes(selected)) return selected;
    return models.value.includes('QWEN_IMAGE_2_1') ? 'QWEN_IMAGE_2_1' : 'H3';
  },
  set(value) { (mode.value === 'EDIT' ? editModel : generationModel).value = value; },
});
const qwenSelected = computed(() => (mode.value === 'GENERATE' || mode.value === 'EDIT') && model.value === 'QWEN_IMAGE_2_1');
const visibleFormats = computed(() => qwenSelected.value
  ? formats.filter(item => item.id !== 'CUSTOM' && item.id !== 'ULTRAWIDE') : formats);
watch([mode, model, prompt, referenceNotes, format, width, height], clearPlan);
// 当模型变化时重新约束画幅，避免把 H3 的自定义或高清请求交给 Qwen。
watch(qwenSelected, active => {
  if (!active) return;
  expandPrompt.value = false;
  if (!visibleFormats.value.some(item => item.id === format.value) && !(mode.value === 'EDIT' && format.value === 'ORIGINAL'))
    format.value = mode.value === 'EDIT' ? 'ORIGINAL' : 'LANDSCAPE';
});
const sourceUrl = computed(() => source.value?.original || localUrl.value);
const imageThumb = computed(() => source.value?.thumbnail || sourceUrl.value);
const textMode = computed(() => mode.value === 'GENERATE' || mode.value === 'EDIT');
const regionReady = computed(() => !!region.value && region.value.width >= 16 && region.value.height >= 16);
const canArchive = computed(() => auth.can('project:read') && (auth.can('project:manage') || auth.can('project:assigned-manage')));
const pending = computed(() => jobs.value.filter(job => job.status === 'RUNNING' || job.status === 'QUEUED'));
const queue = computed(() => {
  const running = pending.value.filter(job => job.status === 'RUNNING');
  const waiting = pending.value.filter(job => job.status === 'QUEUED');
  return [...running, ...(latestResult.value ? [latestResult.value] : []), ...waiting, ...jobs.value.filter(job => job.status === 'FAILED')];
});
const workerState = computed(() => {
  if (statusUnavailable.value) return { tone: 'neutral', label: '暂时无法确认工作机状态' };
  if (!connection.value) return { tone: 'neutral', label: '正在检查工作机' };
  if (!connection.value.enabled) return { tone: 'neutral', label: '工作机尚未配置' };
  return connection.value.online
    ? { tone: 'online', label: '工作机在线' }
    : { tone: 'offline', label: '工作机离线，任务将等待处理' };
});
let timer: ReturnType<typeof setInterval> | undefined;
let refreshing = false;
let previewRequest = 0;
let sourceRequest = 0;

function resetSource() {
  sourceRequest++;
  source.value = undefined;
  image.value = undefined;
  if (localUrl.value) URL.revokeObjectURL(localUrl.value);
  localUrl.value = '';
  if (imageInput.value) imageInput.value.value = '';
  localEdit.value = false;
  region.value = undefined;
}

function selectMode(kind: AiKind) {
  mode.value = kind;
  format.value = kind === 'EDIT' ? 'ORIGINAL' : 'LANDSCAPE';
  picking.value = false;
  expandPrompt.value = false;
  resetSource();
  error.value = '';
}

function selectImage(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0];
  if (!file) return;
  sourceRequest++;
  source.value = undefined;
  image.value = file;
  if (localUrl.value) URL.revokeObjectURL(localUrl.value);
  localUrl.value = URL.createObjectURL(file);
  region.value = undefined;
}

function pick(item: AiResult, kind: AiKind, thumbnail?: string | null, original?: string) {
  selectMode(kind);
  source.value = { item, thumbnail, original };
  preview.value = undefined;
  if (!thumbnail && !original) void loadReference();
}

async function loadReference() {
  const request = ++sourceRequest;
  const item = source.value;
  if (!item || item.original) return;
  try {
    const url = await aiImages.image(item.item.id);
    if (request === sourceRequest && source.value) source.value.original = url;
  } catch (cause) {
    if (request === sourceRequest) error.value = cause instanceof Error ? cause.message : '无法读取参考图，请重新选择。';
  }
}

function referenceError() {
  if (!source.value) return;
  if (source.value.thumbnail && source.value.thumbnail !== source.value.original) {
    source.value.thumbnail = undefined;
    if (source.value.original) return;
  } else {
    source.value.original = undefined;
    source.value.thumbnail = undefined;
    error.value = '参考图预览已失效，请重新选择。';
    return;
  }
  void loadReference();
}

function chooseFromGallery() {
  section.value = 'gallery';
  picking.value = !picking.value;
  if (picking.value) document.getElementById('ai-gallery-tab')?.focus();
}

watch(localEdit, selected => {
  region.value = undefined;
  if (selected) {
    format.value = 'ORIGINAL';
    void loadReference();
  }
});

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const [status, history] = await Promise.allSettled([aiImages.status(), aiImages.jobs()]);
    statusUnavailable.value = status.status === 'rejected';
    if (status.status === 'fulfilled') connection.value = status.value;
    if (history.status === 'fulfilled') {
      const tracked = new Set(pending.value.map(job => job.id));
      if (submittedId.value) tracked.add(submittedId.value);
      const finished = history.value.find(job => job.status === 'SUCCEEDED' && tracked.has(job.id));
      jobs.value = history.value;
      // 提交提示以该任务在队列的实际状态为准，成功和失败都会结束本次追踪。
      if (history.value.some(job => job.id === submittedId.value && (job.status === 'SUCCEEDED' || job.status === 'FAILED'))) {
        submittedId.value = '';
      }
      if (finished) {
        latestResult.value = finished;
        gallery.value?.refreshNew();
        // 成图只在队列内自动展示，保持用户正在使用的图库筛选和预览。
        void aiImages.image(finished.id).then(url => {
          if (latestResult.value?.id === finished.id) latestImage.value = { id: finished.id, url };
        }).catch(() => { /* 原图仍可在队列中手动打开。 */ });
      }
    }
    const failure = history.status === 'rejected' ? history : status.status === 'rejected' ? status : undefined;
    loadError.value = failure ? (failure.reason instanceof Error ? failure.reason.message : '无法读取任务，请重试。') : '';
  } finally {
    refreshing = false;
  }
}

// 浏览器会按 EXIF 显示本地 JPEG。圈选时先把该方向写入像素，服务端清除 EXIF 后坐标仍一致。
async function orientedJpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 20_000_000) throw new Error('参考图最多支持 2000 万像素。');
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法读取参考图，请改用 PNG。');
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('无法读取参考图，请改用 PNG。');
    return blob;
  } finally {
    bitmap.close();
  }
}

async function submit(event: SubmitEvent) {
  if (submitting.value) return;
  const action = mode.value === 'GENERATE' && event.submitter instanceof HTMLButtonElement ? event.submitter.value : '';
  error.value = '';
  if (mode.value !== 'GENERATE' && !image.value && !source.value) {
    error.value = '请上传或选择一张参考图。';
    return;
  }
  if (mode.value === 'EDIT' && localEdit.value && !regionReady.value) {
    error.value = '请圈选至少 16×16 像素的区域。';
    return;
  }
  const body = new FormData();
  body.set('kind', mode.value);
  body.set('format', format.value);
  body.set('megapixels', String(qwenSelected.value ? 4 : megapixels.value));
  if (textMode.value) body.set('model', model.value);
  if (textMode.value) body.set('prompt', prompt.value.trim());
  if (mode.value !== 'GENERATE' && source.value) body.set('from', source.value.item.id);
  else if (mode.value !== 'GENERATE' && image.value) body.set('image', image.value);
  if (textMode.value && format.value === 'CUSTOM') {
    body.set('width', String(width.value));
    body.set('height', String(height.value));
  }
  if (mode.value === 'SPLIT') body.set('layers', String(layers.value));
  if (mode.value === 'UPSCALE') body.set('scale', String(scale.value));
  if (mode.value === 'EDIT' && expandPrompt.value) body.set('expandPrompt', 'true');
  if (mode.value === 'EDIT' && localEdit.value && region.value) {
    body.set('cropX', String(region.value.x));
    body.set('cropY', String(region.value.y));
    body.set('cropWidth', String(region.value.width));
    body.set('cropHeight', String(region.value.height));
  }
  if (mode.value === 'GENERATE') {
    // 批注随设计方案和优化请求提交，原样生成继续只使用用户的图片描述。
    if (action !== 'raw' && referenceNotes.value.trim()) body.set('referenceNotes', referenceNotes.value.trim());
    if (action === 'preview') {
      if (!planBusy.value) void requestPlan(body);
      return;
    }
    if (action !== 'raw') body.set('optimizePrompt', 'true');
    if (action === 'approved') {
      if (!planReady.value || !planDraft.value.trim()) return;
      body.set('approvedPlanId', planId.value);
      body.set('approvedPlan', planDraft.value.trim());
      body.set('approvedCopy', planCopy.value);
    }
  }
  const jpeg = mode.value === 'EDIT' && localEdit.value && image.value?.type === 'image/jpeg' ? image.value : undefined;
  submitting.value = true;
  try {
    if (jpeg) body.set('image', await orientedJpeg(jpeg), '参考图.png');
    submittedId.value = await aiImages.create(body);
    clearPlan();
    archived.value = undefined;
    picking.value = false;
    section.value = 'queue';
    resetSource();
    await refresh();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '提交失败，请重试。';
  } finally {
    submitting.value = false;
  }
}

async function openImage(item: AiResult) {
  const request = ++previewRequest;
  preview.value = item;
  previewUrl.value = '';
  previewError.value = '';
  try {
    const url = await aiImages.image(item.id);
    if (request === previewRequest && preview.value?.id === item.id) previewUrl.value = url;
  } catch (cause) {
    if (request === previewRequest) previewError.value = cause instanceof Error ? cause.message : '暂时无法预览。';
  }
}

async function download(item: AiResult, psd = false) {
  previewError.value = '';
  try { window.location.assign(psd ? await aiImages.psd(item.id) : await aiImages.image(item.id, true)); }
  catch (cause) { previewError.value = cause instanceof Error ? cause.message : '文件暂时无法下载。'; }
}

// 删除成功后同步清理当前预览、队列里的成图和已经选择的同一张参考图。
async function deleteImage(item: AiResult) {
  if (deleting.value) return;
  deleting.value = true;
  const confirmed = await ElMessageBox.confirm('这张图将从个人图库移除。已存入项目资料的副本会保留。', '删除图片', {
    type: 'warning', confirmButtonText: '删除图片', cancelButtonText: '取消',
  }).then(() => true, () => false);
  if (!confirmed) {
    deleting.value = false;
    return;
  }
  try {
    await aiImages.remove(item.id);
    if (preview.value?.id === item.id) {
      previewRequest++;
      preview.value = undefined;
    }
    if (latestResult.value?.id === item.id) latestResult.value = undefined;
    if (latestImage.value?.id === item.id) latestImage.value = undefined;
    if (source.value?.item.id === item.id) resetSource();
    jobs.value = jobs.value.filter(job => job.id !== item.id);
    void gallery.value?.reload();
  } catch (cause) {
    if (preview.value?.id === item.id) previewError.value = cause instanceof Error ? cause.message : '暂时无法删除图片。';
  } finally {
    deleting.value = false;
  }
}

function reusePrompt(item: AiResult) {
  selectMode(item.kind === 'EDIT' ? 'EDIT' : 'GENERATE');
  prompt.value = item.prompt;
  preview.value = undefined;
}

function galleryPick(item: AiGalleryItem) {
  if (mode.value !== 'GENERATE') pick(item, mode.value, item.thumbnail);
}

function archiveSaved(project: string, id: string) {
  archived.value = { project, id };
  preview.value = undefined;
}

async function closeGuide() {
  // 引导关闭后回到入口，键盘用户可从原来位置继续操作表单。
  guideOpen.value = false;
  await nextTick();
  guideTrigger.value?.focus();
}

// 后台标签页停止状态请求。回到页面立即读取工作机和任务状态，后台作业由服务端继续处理。
function syncPolling() {
  if (timer !== undefined) {
    clearInterval(timer);
    timer = undefined;
  }
  if (document.hidden) return;
  void refresh();
  timer = setInterval(() => { void refresh(); }, 5000);
}
onMounted(() => {
  document.addEventListener('visibilitychange', syncPolling);
  syncPolling();
});
onUnmounted(() => {
  document.removeEventListener('visibilitychange', syncPolling);
  if (timer !== undefined) clearInterval(timer);
  resetSource();
});
</script>

<template>
  <section class="image-studio">
    <WorkspacePageHeader title="AI 生图与分层" subtitle="生成活动视觉、用参考图改图，或导出分层 PSD。">
      <template #actions>
        <span class="studio-worker" :data-tone="workerState.tone" role="status">{{ workerState.label }}</span>
        <button class="primary-action" type="button" @click="design = null">设计画布</button>
        <button ref="guideTrigger" type="button" class="secondary-action" aria-haspopup="dialog" @click="guideOpen = true">
          <AppIcon name="graduation" :size="16" />新手指引
        </button>
      </template>
    </WorkspacePageHeader>

    <p v-if="loadError" class="studio-error" role="alert">{{ loadError }} <button type="button" class="secondary-action" @click="refresh">重试</button></p>
    <p v-if="error" class="studio-error" role="alert">{{ error }}</p>
    <p v-if="archived" class="studio-feedback" role="status">成图已存入项目资料。
      <RouterLink :to="{ name: 'materials-detail', params: { project: archived.project, record: archived.id } }">打开项目资料</RouterLink>
    </p>

    <div class="studio-grid">
      <section class="studio-panel studio-editor" aria-label="创作">
        <div class="studio-tabs studio-mode-tabs" role="group" aria-label="图片任务类型">
          <button v-for="item in modes" :key="item.kind" type="button" :disabled="submitting"
            :class="mode === item.kind ? 'primary-action' : 'secondary-action'"
            :data-ai-guide="item.kind"
            :aria-pressed="mode === item.kind" @click="selectMode(item.kind)">{{ item.label }}</button>
        </div>
        <form class="studio-form" @submit.prevent="submit">
          <div v-if="mode !== 'GENERATE'" class="studio-reference" :data-ai-guide="mode === 'EDIT' ? 'reference' : undefined">
            <label>上传参考图片<input ref="imageInput" type="file" accept="image/png,image/jpeg" @change="selectImage"></label>
            <button type="button" class="secondary-action" :aria-pressed="picking" @click="chooseFromGallery">从我的成图选择</button>
            <div v-if="source || localUrl" class="studio-reference-card">
              <img v-if="imageThumb" :src="imageThumb" alt="已选参考图" referrerpolicy="no-referrer"
                @error="referenceError">
              <span>{{ source?.item.prompt || image?.name || '已选成图' }}</span>
              <button type="button" class="secondary-action" @click="resetSource">移除</button>
            </div>
          </div>

          <template v-if="textMode">
            <label v-if="models.length > 1">{{ mode === 'EDIT' ? '改图模型' : '生成模型' }}
              <select v-model="model" :disabled="submitting || planBusy">
                <option v-for="item in models" :key="item" :value="item">{{ aiModelLabels[item] }}</option>
              </select>
            </label>
            <label :data-ai-guide="mode === 'GENERATE' ? 'prompt' : undefined">{{ mode === 'EDIT' ? '改图说明' : '图片描述' }}
              <textarea v-model="prompt" rows="5" maxlength="2000" required
                :placeholder="mode === 'EDIT' ? '例如：将背景改成深蓝色，保留标题文字。' : generationExample" />
            </label>
            <label v-if="mode === 'GENERATE'">参考案例批注（选填）
              <textarea v-model="referenceNotes" rows="2" maxlength="1000" aria-describedby="ai-reference-notes-hint"
                placeholder="例如：沿用往届主屏的左侧大标题、右侧港口线稿，底部给讲台留空。" />
            </label>
            <p v-if="mode === 'GENERATE'" id="ai-reference-notes-hint" class="studio-model">横版活动会自动参考同类案例。你可以补充想借鉴的做法，上屏文字填在图片描述里。</p>
            <div class="studio-options" :data-ai-guide="mode === 'GENERATE' ? 'settings' : undefined">
              <label>画幅
                <select v-model="format" aria-label="画幅" :disabled="localEdit">
                  <option v-if="mode === 'EDIT'" value="ORIGINAL">保持原图比例</option>
                  <option v-for="item in visibleFormats" :key="item.id" :value="item.id">{{ item.label }}</option>
                </select>
              </label>
              <label v-if="!qwenSelected">清晰度
                <select v-model.number="megapixels" aria-label="清晰度"><option :value="4">标准 · 约 400 万</option><option :value="16">高清 · 约 1600 万</option></select>
              </label>
            </div>
            <div v-if="format === 'CUSTOM'" class="studio-options">
              <label>宽度（像素）<input v-model.number="width" type="number" min="32" max="8192" required></label>
              <label>高度（像素）<input v-model.number="height" type="number" min="32" max="8192" required></label>
            </div>
            <p v-if="qwenSelected" class="studio-model">{{ mode === 'EDIT' ? 'Qwen 使用 2K 档改图。' : '原生 2K，成图后可等比放大。' }}</p>
            <p v-if="mode === 'EDIT' && format === 'ORIGINAL'" class="studio-model">输出沿用原图宽高。</p>
            <label v-if="mode === 'EDIT' && !qwenSelected" class="studio-check"><input v-model="expandPrompt" type="checkbox">提示词扩写</label>
            <label v-if="mode === 'EDIT' && (source || image)" class="studio-check"><input v-model="localEdit" type="checkbox">局部改图</label>
            <AiImageRegion v-if="mode === 'EDIT' && localEdit && sourceUrl" :key="sourceUrl" v-model="region" :src="sourceUrl" />
          </template>
          <label v-if="mode === 'SPLIT'" data-ai-guide="layers">图层数
            <select v-model.number="layers" aria-label="图层数"><option :value="4">4 层</option><option :value="6">6 层</option><option :value="8">8 层</option></select>
          </label>
          <template v-if="mode === 'UPSCALE'">
            <label data-ai-guide="scale">放大倍数<select v-model.number="scale" aria-label="放大倍数"><option :value="2">2 倍</option><option :value="4">4 倍</option></select></label>
            <p class="studio-model">按原比例重采样，输出最多 2000 万像素。</p>
          </template>
          <template v-if="mode === 'GENERATE'">
            <div class="studio-tabs" data-ai-guide="generate-actions">
              <button type="submit" value="optimize" class="primary-action" :disabled="!connection?.enabled || submitting">
                <AppIcon name="sparkle" :size="16" />{{ submitting ? '正在提交' : '优化并生成' }}
              </button>
              <button type="submit" value="preview" class="secondary-action" :disabled="!connection?.enabled || submitting || planBusy">生成设计方案</button>
              <button type="submit" value="raw" class="secondary-action" :disabled="!connection?.enabled || submitting">原样生成</button>
            </div>
            <p v-if="planBusy" class="studio-model" role="status">{{ planMessage }}</p>
            <p v-if="planError" class="studio-error" role="alert">{{ planError }}</p>
            <section v-if="planReady" class="studio-prompt-plan" aria-label="提示词助手">
              <label>画面方案
                <textarea v-model="planDraft" rows="4" maxlength="3000" :disabled="submitting" />
              </label>
              <label>要排在图上的文字
                <textarea v-model="planCopy" rows="3" maxlength="2000" :disabled="submitting"
                  placeholder="一行一句。画面无需文字时留空。" />
              </label>
              <button type="submit" value="approved" class="primary-action"
                :disabled="!connection?.enabled || submitting || !planDraft.trim()">按此方案生成</button>
            </section>
          </template>
          <button v-else type="submit" class="primary-action" :disabled="!connection?.enabled || submitting">
            <AppIcon name="sparkle" :size="16" />{{ submitting ? '正在提交' : label(mode) }}
          </button>
        </form>
      </section>

      <section class="studio-panel studio-history" aria-label="成图与任务">
        <div class="studio-tabs studio-history-tabs" role="group" aria-label="成图与任务">
          <button id="ai-gallery-tab" type="button" data-ai-guide="gallery" :aria-pressed="section === 'gallery'" @click="section = 'gallery'">我的成图</button>
          <button type="button" data-ai-guide="queue" :aria-pressed="section === 'queue'" @click="section = 'queue'; picking = false">任务队列
            <span v-if="pending.length" class="studio-count" :aria-label="pending.length + ' 个待处理任务'">{{ pending.length }}</span>
          </button>
        </div>
        <AiImageGallery v-show="section === 'gallery'" ref="gallery" :modes="modes" :picking="picking" @open="openImage" @pick="galleryPick" @design="design = $event" />
        <div v-show="section === 'queue'">
          <p v-if="pending.some(job => job.id === submittedId && job.status === 'QUEUED')" class="studio-feedback" role="status">任务已入队。</p>
          <AiImageQueue :jobs="queue" :preview="latestImage" :label="label" @open="openImage"
            @preview-error="id => { if (latestImage?.id === id) latestImage = undefined; }" />
        </div>
      </section>
    </div>

    <ElDialog :model-value="!!preview" title="成图预览" width="min(870px, calc(100vw - 24px))" append-to-body
      @close="preview = undefined; previewRequest++">
      <template v-if="preview">
        <p v-if="previewError" role="alert">{{ previewError }} <button type="button" class="secondary-action" @click="openImage(preview)">重新预览</button></p>
        <img v-else-if="previewUrl" class="studio-preview" :src="previewUrl" alt="AI 任务生成预览" referrerpolicy="no-referrer"
          @error="previewError = '预览地址已失效，请重新打开。'">
        <p v-else role="status">正在加载原图…</p>
        <p v-if="preview.prompt" class="studio-preview-prompt">{{ preview.prompt }}</p>
        <div class="studio-tabs">
          <button type="button" class="secondary-action" @click="download(preview)">下载 PNG</button>
          <button v-if="preview.psd" type="button" class="secondary-action" @click="download(preview, true)">下载 PSD</button>
          <button type="button" class="secondary-action" @click="pick(preview, 'EDIT', previewUrl, previewUrl)">用作参考图</button>
          <button type="button" class="secondary-action" @click="pick(preview, 'SPLIT', previewUrl, previewUrl)">拆分此图</button>
          <button type="button" class="secondary-action" @click="pick(preview, 'UPSCALE', previewUrl, previewUrl)">等比放大</button>
          <button v-if="preview.prompt" type="button" class="secondary-action" @click="reusePrompt(preview)">复用提示词</button>
          <button v-if="canArchive" type="button" class="primary-action" @click="archive = preview">存入项目资料</button>
          <button type="button" class="secondary-action studio-delete" :disabled="deleting" @click="deleteImage(preview)">删除图片</button>
        </div>
      </template>
    </ElDialog>
    <AiImageArchive v-model="archive" @saved="archiveSaved" />
    <DesignCanvas v-if="design !== undefined" :source="design" @split="item => { design = undefined; pick(item, 'SPLIT') }" @close="design = undefined" />
    <AiImageGuide v-if="guideOpen" @close="closeGuide" />
  </section>
</template>

<style scoped>
/* 画布区域和图库各自计算高度；表单和结果都沿用工作区的语义色。 */
.image-studio { min-width: 0; }
.studio-grid { display: grid; grid-template-columns: minmax(270px, 2fr) minmax(0, 3fr); gap: 16px; align-items: start; }
.studio-panel { border: 1px solid var(--rs-border); border-radius: 12px; padding: 16px; min-width: 0; background: var(--rs-surface); }
.studio-tabs,.studio-options { display: flex; flex-wrap: wrap; gap: 8px; }
.studio-delete { color: var(--rs-danger); }
.studio-editor { container-type: inline-size; }
.studio-mode-tabs { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); }
.studio-mode-tabs button { padding-inline: 5px; white-space: nowrap; }
@container (min-width: 330px) { .studio-mode-tabs { grid-template-columns: repeat(4,minmax(0,1fr)); } }
.studio-form { display: grid; justify-items: start; gap: 14px; margin-top: 16px; }
.studio-form label,.studio-reference { display: grid; width: 100%; gap: 6px; font-weight: 600; }
.studio-reference > button { justify-self: start; }
.studio-options { width: 100%; gap: 10px; }
.studio-options label { flex: 1 1 130px; width: auto; }
.studio-form textarea,.studio-form select,.studio-form input:not([type="checkbox"]) { width: 100%; min-width: 0; padding: 8px; font: inherit; background: var(--rs-surface); color: inherit; border: 1px solid var(--rs-border); border-radius: 6px; }
.studio-form textarea { resize: vertical; }
.studio-prompt-plan { display: grid; gap: 12px; width: 100%; padding: 12px; border: 1px solid var(--rs-border); border-radius: 8px; background: var(--rs-surface-soft); }
.studio-prompt-plan button { justify-self: start; }
.studio-form .studio-check { display: flex; align-items: center; gap: 8px; font-weight: 500; }
.studio-reference-card { display: flex; align-items: center; gap: 8px; border: 1px solid var(--rs-border); padding: 8px; border-radius: 6px; }
.studio-reference-card img { width: 64px; height: 44px; object-fit: contain; background: var(--rs-surface-soft); }
.studio-reference-card span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.studio-history-tabs { border-bottom: 1px solid var(--rs-border); margin-bottom: 14px; }
.studio-history-tabs button { border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--rs-text-secondary); padding: 8px 10px; cursor: pointer; font: inherit; }
.studio-history-tabs button[aria-pressed="true"] { border-color: var(--rs-primary); color: var(--rs-primary); font-weight: 600; }
.studio-count { border-radius: 999px; padding: 1px 6px; background: var(--rs-primary-soft); color: var(--rs-primary); font-size: 12px; }
.studio-model,.studio-preview-prompt { margin: 0; overflow-wrap: anywhere; color: var(--rs-text-secondary); }
.studio-preview-prompt { margin: 12px 0; }
.studio-preview { display: block; width: 100%; height: auto; max-height: 60vh; object-fit: contain; }
.studio-error { overflow-wrap: anywhere; color: var(--rs-danger); }
.studio-feedback { margin: 0 0 12px; padding: 8px 10px; background: var(--rs-success-soft); border-radius: 6px; color: var(--rs-success); }
.studio-worker { display: inline-flex; align-items: center; gap: 8px; padding: 5px 10px; border-radius: 999px; background: var(--rs-surface-soft); color: var(--rs-text-secondary); font-size: 13px; font-weight: 600; }
.studio-worker::before { content: ''; flex: 0 0 8px; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.studio-worker[data-tone="online"] { background: var(--rs-success-soft); color: var(--rs-success); }
.studio-worker[data-tone="offline"] { background: var(--rs-danger-soft); color: var(--rs-danger); }
@media (max-width: 860px) { .studio-grid { grid-template-columns: 1fr; } }
/* 页头新增画布入口后允许按钮换行，避免手机浏览器横向偏移导致新手指引被裁切。 */
.image-studio :deep(.workspace-page-actions) { max-width: 100%; }
@media (max-width: 500px) { .studio-panel { padding: 12px; } }
</style>
