<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { aiImages, type AiFormat, type AiJob, type AiKind } from '../api/ai-images';
import AppIcon from '../components/AppIcon.vue';
import WorkspacePageHeader from '../components/workspace/WorkspacePageHeader.vue';

// 表单与历史均按当前员工隔离。轮询只刷新可见状态，离开页面后由后台继续执行。
const modes: { kind: AiKind; label: string }[] = [
  { kind: 'GENERATE', label: '生成图片' }, { kind: 'EDIT', label: '参考图改图' }, { kind: 'SPLIT', label: '拆分图层' },
];
const statusLabels: Record<AiJob['status'], string> = {
  QUEUED: '等待处理', RUNNING: '正在处理', SUCCEEDED: '已完成', FAILED: '处理失败',
};
const mode = ref<AiKind>('GENERATE');
const prompt = ref('');
const format = ref<AiFormat>('LANDSCAPE');
const megapixels = ref(4);
const image = ref<File>();
const from = ref('');
const imageInput = ref<HTMLInputElement>();
const jobs = ref<AiJob[]>([]);
const connection = ref<{ enabled: boolean; online: boolean }>();
const preview = ref<{ id: string; url: string }>();
const error = ref('');
const loadError = ref('');
const submitting = ref(false);
const completed = computed(() => jobs.value.filter(job => job.status === 'SUCCEEDED'));
const label = (kind: AiKind) => modes.find(item => item.kind === kind)?.label ?? kind;
let timer: ReturnType<typeof setInterval> | undefined;
let refreshing = false;

function selectMode(kind: AiKind, id = '') {
  mode.value = kind;
  from.value = id;
  image.value = undefined;
  if (imageInput.value) imageInput.value.value = '';
  error.value = '';
}

function selectImage(event: Event) {
  image.value = (event.target as HTMLInputElement).files?.[0];
  if (image.value) from.value = '';
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    const [status, history] = await Promise.all([aiImages.status(), aiImages.jobs()]);
    connection.value = status;
    jobs.value = history;
    loadError.value = '';
  } catch (cause) {
    loadError.value = cause instanceof Error ? cause.message : '无法读取任务，请重试';
  } finally {
    refreshing = false;
  }
}

async function submit() {
  if (submitting.value) return;
  error.value = '';
  if (mode.value !== 'GENERATE' && !image.value && !from.value) {
    error.value = '请选择一张参考图片';
    return;
  }
  const body = new FormData();
  body.set('kind', mode.value);
  body.set('format', format.value);
  body.set('megapixels', String(megapixels.value));
  if (mode.value !== 'SPLIT') body.set('prompt', prompt.value.trim());
  if (mode.value !== 'GENERATE' && from.value) body.set('from', from.value);
  else if (mode.value !== 'GENERATE' && image.value) body.set('image', image.value);
  submitting.value = true;
  try {
    await aiImages.create(body);
    selectMode(mode.value);
    await refresh();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '提交失败，请重试';
  } finally {
    submitting.value = false;
  }
}

async function openImage(job: AiJob) {
  error.value = '';
  try { preview.value = { id: job.id, url: await aiImages.image(job.id) }; }
  catch (cause) { error.value = cause instanceof Error ? cause.message : '图片暂时无法预览'; }
}

async function download(job: AiJob, psd = false) {
  error.value = '';
  try { window.location.assign(psd ? await aiImages.psd(job.id) : await aiImages.image(job.id, true)); }
  catch (cause) { error.value = cause instanceof Error ? cause.message : '文件暂时无法下载'; }
}

onMounted(() => { void refresh(); timer = setInterval(() => { void refresh(); }, 5000); });
onUnmounted(() => { if (timer) clearInterval(timer); });
</script>

<template>
  <section class="image-studio">
    <WorkspacePageHeader title="AI 生图与分层" subtitle="生成活动视觉、用参考图改图，或导出分层 PSD。">
      <template #actions>
        <span role="status">{{ connection?.enabled ? (connection.online ? '工作机在线' : '工作机离线，任务将等待处理') : (connection ? '工作机尚未配置' : '正在检查工作机') }}</span>
      </template>
    </WorkspacePageHeader>

    <p v-if="loadError" class="studio-error" role="alert">{{ loadError }} <button type="button" class="secondary-action" @click="refresh">重试</button></p>
    <p v-if="error" class="studio-error" role="alert">{{ error }}</p>
    <div class="studio-grid">
      <div class="studio-panel">
        <div class="studio-tabs" role="group" aria-label="图片任务类型">
          <button v-for="item in modes" :key="item.kind" type="button"
            :class="mode === item.kind ? 'primary-action' : 'secondary-action'"
            :aria-pressed="mode === item.kind" @click="selectMode(item.kind)">{{ item.label }}</button>
        </div>
        <form class="studio-form" @submit.prevent="submit">
          <template v-if="mode !== 'GENERATE'">
            <label>上传参考图片
              <input ref="imageInput" type="file" accept="image/png,image/jpeg" @change="selectImage">
            </label>
            <label v-if="completed.length">或从我的成图选择
              <select v-model="from" @change="image = undefined; if (imageInput) imageInput.value = ''">
                <option value="">请选择</option>
                <option v-for="job in completed" :key="job.id" :value="job.id">{{ (job.prompt || label(job.kind)).slice(0, 60) }}</option>
              </select>
            </label>
          </template>
          <template v-if="mode !== 'SPLIT'">
            <label>{{ mode === 'EDIT' ? '改图说明' : '图片描述' }}
              <textarea v-model="prompt" rows="5" maxlength="2000" required
                :placeholder="mode === 'EDIT' ? '例如：保留主体布局，将背景改成深蓝色。' : '例如：线下培训交流会的横屏主视觉，左侧留出标题区域。'" />
            </label>
            <div class="studio-options">
              <label>画幅
                <select v-model="format"><option value="LANDSCAPE">横屏 16:9</option><option value="PORTRAIT">竖屏 9:16</option><option value="SQUARE">方形 1:1</option></select>
              </label>
              <label>清晰度
                <select v-model.number="megapixels"><option :value="4">标准 · 约 400 万像素</option><option :value="16">高清 · 约 1600 万像素</option></select>
              </label>
            </div>
          </template>
          <p class="studio-model">{{ mode === 'SPLIT' ? 'Qwen-Image-Layered · 输出独立像素图层' : 'MiniMax-H3-Image' }}</p>
          <button type="submit" class="primary-action" :disabled="!connection?.enabled || submitting">
            <AppIcon name="sparkle" :size="16" />{{ submitting ? '正在提交' : label(mode) }}
          </button>
        </form>
      </div>

      <section class="studio-panel studio-history" aria-labelledby="image-history-title">
        <h2 id="image-history-title">我的任务</h2>
        <p v-if="!jobs.length && connection">提交任务后，可以在这里查看进度和下载结果。</p>
        <article v-for="job in jobs" :key="job.id" class="studio-job">
          <div class="studio-job-heading"><strong>{{ label(job.kind) }}</strong><span>{{ statusLabels[job.status] }}</span></div>
          <p v-if="job.prompt" class="studio-prompt">{{ job.prompt }}</p>
          <p v-if="job.status === 'FAILED'">{{ job.failure === 'WORKER_TIMEOUT' ? '工作机超时，可重新提交。' : '工作机未生成可用文件，可检查输入后重试。' }}</p>
          <div v-if="job.status === 'SUCCEEDED'" class="studio-job-actions">
            <button type="button" class="secondary-action" @click="openImage(job)">预览</button>
            <button type="button" class="secondary-action" @click="download(job)">下载 PNG</button>
            <button v-if="job.psd" type="button" class="secondary-action" @click="download(job, true)">下载 PSD</button>
            <button v-else type="button" class="secondary-action" @click="selectMode('SPLIT', job.id)">拆分此图</button>
          </div>
          <img v-if="preview?.id === job.id" :src="preview.url" alt="AI 任务生成预览" @error="preview = undefined; error = '预览已失效，请重新打开。'">
        </article>
      </section>
    </div>
  </section>
</template>

<style scoped>
/* 沿用工作区语义色，窄屏将表单和任务顺序堆叠。 */
.image-studio { min-width: 0; }
.studio-grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 16px; }
.studio-panel { border: 1px solid var(--rs-border, #dedede); border-radius: 12px; padding: 20px; min-width: 0; }
.studio-tabs, .studio-options, .studio-job-actions, .studio-job-heading { display: flex; flex-wrap: wrap; gap: 8px; }
.studio-form { display: grid; justify-items: start; gap: 16px; margin-top: 20px; }
.studio-form label { display: grid; width: 100%; gap: 8px; font-weight: 600; }
.studio-options { width: 100%; gap: 12px; }
.studio-options label { flex: 1 1 145px; width: auto; }
.studio-form textarea, .studio-form select, .studio-form input { width: 100%; min-width: 0; padding: 8px; font: inherit; background: transparent; color: inherit; border: 1px solid var(--rs-border, #dedede); border-radius: 8px; }
.studio-form textarea { resize: vertical; }
.studio-history > h2 { margin: 0 0 12px; font-size: 16px; }
.studio-model, .studio-prompt { margin: 0; overflow-wrap: anywhere; }
.studio-job { border-top: 1px solid var(--rs-border, #dedede); display: grid; gap: 8px; padding: 12px 0; }
.studio-job-heading { justify-content: space-between; }
.studio-error { overflow-wrap: anywhere; }
.studio-job img { display: block; width: 100%; max-height: 480px; object-fit: contain; }
@media (max-width: 780px) { .studio-grid { grid-template-columns: 1fr; } .studio-panel { padding: 14px; } }
</style>
