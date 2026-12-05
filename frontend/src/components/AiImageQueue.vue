<script setup lang="ts">
import type { AiJob } from '../api/ai-images';
import AppIcon from './AppIcon.vue';

defineProps<{ jobs: AiJob[]; preview?: { id: string; url: string }; label: (job: AiJob['kind']) => string }>();
const emit = defineEmits<{ open: [job: AiJob]; previewError: [id: string] }>();
const labels: Record<AiJob['status'], string> = { QUEUED: '等待处理', RUNNING: '正在处理', SUCCEEDED: '已完成', FAILED: '处理失败' };
// 回传失败和推理失败分别提示，避免已出图的任务被误认为提示词或参考图有问题。
const failureMessages: Record<string, string> = {
  RESULT_TRANSFER_FAILED: '图片已生成，但多次回传失败。请等连接恢复后重新提交。',
  WORKER_TIMEOUT: '工作机处理超时，可以重新提交。',
  IMAGE_SIZE_LIMIT: '放大后的图片超过 2000 万像素，请改用 2 倍或较小的原图。',
  INVALID_SELECTION: '选区超出原图范围，请重新框选。',
  QWEN_UNAVAILABLE: '工作机还没装好 Qwen‑Image‑2.1，可先选 MiniMax H3 Image。',
  INVALID_IMAGE_FORMAT: '该模型不支持所选画幅，请更换画幅后重新提交。',
  EXPANSION_UNAVAILABLE: '工作机尚未安装提示词模型。生图可以用「原样生成」，改图可以关闭扩写。',
  PROMPT_OPTIMIZATION_FAILED: '无法整理画面方案，可以补一句需求后重试，或使用「原样生成」。',
};

// 百分比只用于已知采样步数。文件解码、整理与保存阶段用文字反馈。
function progress(job: AiJob) {
  const percent = job.samplingPercent;
  return percent != null && percent < 100 ? percent : undefined;
}

function progressText(job: AiJob) {
  if (job.kind === 'UPSCALE') return '正在等比放大';
  if (job.samplingPercent === 100) return '正在整理结果';
  if (job.samplingPercent == null) return job.optimizePrompt ? '正在整理提示词和准备画面' : '等待模型进度';
  return '模型采样中';
}
</script>

<template>
  <section aria-label="任务队列" class="queue">
    <p v-if="!jobs.length" class="queue-empty">暂无进行中或最近失败的任务。</p>
    <article v-for="job in jobs" :key="job.id" class="queue-job">
      <div class="queue-heading"><strong>{{ label(job.kind) }}</strong><span :data-status="job.status">{{ labels[job.status] }}</span></div>
      <p v-if="job.prompt" class="queue-prompt">{{ job.prompt }}</p>
      <div v-if="job.status === 'RUNNING'" class="queue-live">
        <div class="queue-canvas" :data-format="job.format"
          :style="job.canvasWidth && job.canvasHeight ? { aspectRatio: job.canvasWidth + ' / ' + job.canvasHeight,
            width: 'min(100%, ' + Math.min(300, Math.max(1, 180 * job.canvasWidth / job.canvasHeight)) + 'px)' } : undefined">
          <AppIcon :name="job.kind === 'SPLIT' ? 'layers' : 'sparkle'" :size="25" />
          <span>{{ job.kind === 'SPLIT' ? '图层处理中' : job.kind === 'UPSCALE' ? '图片放大中' : '图片生成中' }}</span>
        </div>
        <div class="queue-caption"><span>{{ progressText(job) }}</span><strong v-if="progress(job) !== undefined">{{ progress(job) }}%</strong></div>
        <div class="queue-progress" role="progressbar" aria-label="模型采样进度"
          :aria-valuenow="progress(job)" :aria-valuetext="progress(job) === undefined ? progressText(job) : undefined"
          :data-indeterminate="progress(job) === undefined">
          <span :style="progress(job) === undefined ? undefined : { width: progress(job) + '%' }" />
        </div>
      </div>
      <p v-if="job.status === 'FAILED'" class="queue-message">{{ failureMessages[job.failure || ''] || '工作机未生成可用文件。请检查图片或描述后重新提交。' }}</p>
      <template v-if="job.status === 'SUCCEEDED'">
        <img v-if="preview?.id === job.id" class="queue-result" :src="preview.url" alt="本次任务成图" referrerpolicy="no-referrer" @error="emit('previewError', job.id)">
        <button type="button" class="secondary-action" @click="emit('open', job)">查看成图</button>
      </template>
    </article>
  </section>
</template>

<style scoped>
/* 进行中反馈集中在队列；单卡进度动画尊重系统减少动态效果的设置。 */
.queue { max-height: min(65vh, 580px); overflow: auto; }
.queue-empty, .queue-message, .queue-prompt { color: var(--rs-text-secondary); margin: 0; overflow-wrap: anywhere; }
.queue-empty { padding: 16px 0; }
.queue-job { border-top: 1px solid var(--rs-border); display: grid; gap: 8px; padding: 12px 0; }
.queue-job > button { justify-self: start; }
.queue-heading, .queue-caption { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
.queue-heading span { font-size: 13px; color: var(--rs-text-secondary); }
.queue-heading span[data-status="FAILED"] { color: var(--rs-danger); }
.queue-heading span[data-status="SUCCEEDED"] { color: var(--rs-success); }
.queue-live { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--rs-border); border-radius: 8px; background: var(--rs-surface); }
.queue-canvas { width: min(100%, 300px); aspect-ratio: 16 / 9; display: grid; align-content: center; justify-items: center;
  gap: 8px; max-height: 180px; overflow: hidden; margin-inline: auto; border-radius: 6px; background: var(--rs-primary-soft); color: var(--rs-primary); font-size: 13px; }
.queue-canvas:is([data-format="PORTRAIT"],[data-format="THREE_FOUR"],[data-format="TWO_THREE"]) { width: min(100%, 120px); aspect-ratio: 9 / 16; }
.queue-canvas[data-format="THREE_FOUR"] { aspect-ratio: 3 / 4; }
.queue-canvas[data-format="TWO_THREE"] { aspect-ratio: 2 / 3; }
.queue-canvas[data-format="SQUARE"] { width: min(100%, 168px); aspect-ratio: 1; }
.queue-canvas[data-format="FOUR_THREE"] { aspect-ratio: 4 / 3; }
.queue-canvas[data-format="THREE_TWO"] { aspect-ratio: 3 / 2; }
.queue-canvas[data-format="ULTRAWIDE"] { aspect-ratio: 21 / 9; }
.queue-canvas[data-format="ORIGINAL"], .queue-canvas[data-format="CUSTOM"] { aspect-ratio: 4 / 3; }
.queue-caption { color: var(--rs-text-secondary); font-size: 13px; }
.queue-caption strong { color: var(--rs-primary); font-variant-numeric: tabular-nums; }
.queue-progress { height: 6px; overflow: hidden; background: var(--rs-surface-soft); border-radius: 999px; }
.queue-progress > span { display: block; height: 100%; border-radius: inherit; background: var(--rs-primary); transition: width 250ms ease; }
.queue-progress[data-indeterminate="true"] > span { width: 28%; animation: queue-wait 1.6s ease-in-out infinite; }
@keyframes queue-wait { from { transform: translateX(-100%); } to { transform: translateX(360%); } }
@media (prefers-reduced-motion: reduce) { .queue-progress > span { transition: none; animation: none !important; } }
.queue-result { width: 100%; max-height: 280px; object-fit: contain; }
</style>
