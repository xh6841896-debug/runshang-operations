<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, type CSSProperties } from 'vue';
import AppIcon from './AppIcon.vue';
import eventPoster from '../assets/ai-image-guide/event-poster.webp';
import eventIndustry from '../assets/ai-image-guide/event-industry.webp';
import eventFestival from '../assets/ai-image-guide/event-festival.webp';
import editBefore from '../assets/ai-image-guide/poster-edit-before.webp';
import editAfter from '../assets/ai-image-guide/poster-edit-after.webp';
import posterArtwork from '../assets/ai-image-guide/poster-artwork.webp';
import posterType from '../assets/ai-image-guide/poster-type.webp';

const emit = defineEmits<{ close: [] }>();
const current = ref(0);
const dialog = ref<HTMLDialogElement>();
const panel = ref<HTMLElement>();
const spotlightStyle = shallowRef<CSSProperties>();
const panelStyle = shallowRef<CSSProperties>();
const heading = ref<HTMLHeadingElement>();
let anchor: HTMLElement | null = null;
let observer: ResizeObserver | undefined;
let frame = 0;

interface GuideStep {
  anchor: string;
  fallback?: string;
  placement?: 'left';
  chapter: string;
  title: string;
  instructions: string;
  example: string;
  detail: string;
  samples?: { src: string; caption: string; alt: string }[];
  progress?: number;
  dimensions?: [string, string];
}

// 案例使用固定样图，面向空图库和离线工作机。引导只讲解实际控件，不提交任务或填改草稿。
const steps: GuideStep[] = [
  {
    anchor: 'prompt', fallback: 'GENERATE', chapter: '生成图片', title: '把活动需求写清楚',
    instructions: '在「图片描述」写明用途和风格，把需要上屏的主标题、副标题、日期、地点分行填入。',
    example: '政企大会舞台主屏',
    detail: '做一张正式的深蓝科技风横版主屏。\n主标题　福建省中小企业数智转型与产业协同发展大会\n副标题　政策解读与供需对接专场\n活动信息　2026年12月18日 · 福建·福州',
    samples: [{ src: eventPoster, caption: '主屏成图', alt: '有双行长标题、活动信息和蓝色城市群的产业大会主视觉' }],
  },
  {
    anchor: 'settings', fallback: 'GENERATE', chapter: '生成图片', title: '选模型和画幅',
    instructions: '默认使用 Qwen-Image 2.1 Turbo，也可以切换 MiniMax H3 Image。先按投放渠道选画幅。舞台尺寸特殊时，可切到 H3 设置实际宽高。',
    example: '横屏 16:9 · 产业活动',
    detail: '主舞台可先用横屏方案确认字的大小和主体位置。需要竖版物料时，单独用竖屏重新构图。',
    samples: [{ src: eventIndustry, caption: '横屏构图', alt: '左侧排大标题、右侧有多层建筑构件的智造活动主视觉' }],
  },
  {
    anchor: 'generate-actions', fallback: 'GENERATE', chapter: '生成图片', title: '核对设计方案再生成',
    instructions: '「生成设计方案」供你分别核对画面方案和上屏文字，确认后点「按此方案生成」。可用「优化并生成」直接整理并出图，已有完整提示词时可用「原样生成」。',
    example: '把构图说明与上屏文字分开',
    detail: '画面方案写深蓝渐变、城市天际线、下方留出合影空间。排版文字只写活动标题、副标题、日期与地点。',
    samples: [{ src: eventPoster, caption: '按方案生成', alt: '正式会务主视觉展示长标题与日期地点的信息层级' }],
  },
  {
    anchor: 'queue', placement: 'left', chapter: '生成图片', title: '在任务队列查看进度',
    instructions: '工作机在线时状态为绿色，离线时为红色，任务会等待处理。提交后在「任务队列」看排队、采样和整理结果，失败时这里会显示原因。',
    example: '采样进度示例',
    detail: '采样结束后会进入「正在整理结果」，完成后可在「我的成图」找到图片。',
    samples: [{ src: eventFestival, caption: '活动主视觉任务示例', alt: '有金色标题、港口、市场人物与远山层次的潮生万象活动主视觉' }],
    progress: 56,
  },
  {
    anchor: 'gallery', placement: 'left', chapter: '使用成图', title: '在图库找回并复用成图',
    instructions: '用提示词、任务类型或日期找图，也可以只看收藏。打开缩略图预览后，可下载 PNG、用作参考图或复用提示词。',
    example: '搜索「数智转型」，找回产业大会主屏',
    detail: '常用定稿可以点星收藏。有项目管理权限时，也可以从预览存入项目资料。',
    samples: [{ src: eventPoster, caption: '图库缩略图', alt: '可按数智转型搜索的产业大会成图' }],
  },
  {
    anchor: 'reference', fallback: 'EDIT', chapter: '改图与放大', title: '用参考图修改指定内容',
    instructions: '切到「参考图改图」，上传图片或从图库选图。改图默认用 Qwen，也可切换 H3。只改一块时勾选「局部改图」并框选区域。',
    example: '只改道路光轨，保留标题区',
    detail: '把下方道路的光轨改成暖金色，保留原标题和画幅。局部改图时，选区外沿用原图。',
    samples: [
      { src: editBefore, caption: '改图前', alt: '产业大会主视觉的原始蓝色道路光轨' },
      { src: editAfter, caption: '局部改图后', alt: '产业大会主视觉改后的暖色道路光轨' },
    ],
  },
  {
    anchor: 'scale', fallback: 'UPSCALE', chapter: '改图与放大', title: '用等比放大提高像素尺寸',
    instructions: '选中原图，再按交付尺寸选择 2 倍或 4 倍。放大保留原有文字、布局和长宽比例，细节取决于原图。',
    example: '把「潮生万象」主屏放大 2 倍',
    detail: '长和宽各变为原来的两倍，画面仍是 16:9。',
    samples: [{ src: eventFestival, caption: '16:9 活动主屏', alt: '用于等比放大演示的潮生万象主视觉，保留港口、市集和金色标题' }],
    dimensions: ['原图 1600 × 900', '2 倍 3200 × 1800'],
  },
  {
    anchor: 'layers', fallback: 'SPLIT', chapter: '拆分图层', title: '选原图和需要的拆层数',
    instructions: '在「拆分图层」上传原图，或在图库预览点「拆分此图」。简单海报可从 4 层试起，普通活动主视觉试 6 层，元素较多时试 8 层。',
    example: '拆出城市画面和会议文字',
    detail: '图层档位控制画面拆分，识别到的文字另外成组。重叠建筑、光效和背景仍可能留在同一层。',
    samples: [
      { src: posterArtwork, caption: '画面图层合成', alt: '隐藏文字组后保留的蓝色城市和建筑画面' },
      { src: posterType, caption: '独立文字组', alt: '独立于画面的会议主标题、副标题、日期和地点' },
    ],
  },
  {
    anchor: 'gallery', placement: 'left', chapter: '拆分图层', title: '下载 PSD 并检查图层',
    instructions: '拆层完成后，在「我的成图」打开带 PSD 标记的结果，点「下载 PSD」。打开文件后，逐层切换可见性，核对哪些文字和元素可以单独调整。',
    example: '检查标题、画面与底图',
    detail: '原生文字层可改字，保留原字形的像素层可以移动。换位置前先检查底图有没有残影。',
    samples: [
      { src: eventPoster, caption: '图层全开', alt: '包含上屏标题及活动信息的合成画面' },
      { src: posterArtwork, caption: '隐藏文字组', alt: '同一张海报隐藏文字组后保留的场景' },
    ],
  },
];

const step = computed(() => steps[current.value]!);
const last = computed(() => current.value === steps.length - 1);

function target(item: GuideStep) {
  // 用户可能从改图或拆层表单打开指引。切换对应功能前，高亮常驻的功能入口。
  const find = (name: string) => document.querySelector<HTMLElement>(`[data-ai-guide="${name}"]`);
  return find(item.anchor) ?? (item.fallback ? find(item.fallback) : null);
}

function placeGuide() {
  if (!panel.value) return;
  const { clientWidth: width, clientHeight: height } = document.documentElement;
  const margin = 12;
  const gap = 12;
  const cardWidth = Math.min(420, width - 2 * margin);
  const cardHeight = panel.value.offsetHeight;
  const bounds = anchor?.getBoundingClientRect();
  if (!bounds?.width || !bounds.height) {
    spotlightStyle.value = undefined;
    panelStyle.value = { left: `${(width - cardWidth) / 2}px`, top: `${Math.max(margin, (height - cardHeight) / 2)}px` };
    return;
  }

  const left = Math.max(0, bounds.left - 5);
  const right = Math.min(width, bounds.right + 5);
  const top = Math.max(0, bounds.top - 5);
  const bottom = Math.min(height, bounds.bottom + 5);
  spotlightStyle.value = { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` };
  const roomLeft = left - margin - gap;
  const roomRight = width - right - margin - gap;
  const roomAbove = Math.max(0, top - margin - gap);
  const roomBelow = Math.max(0, height - bottom - margin - gap);
  if (width > 760 && (roomLeft >= cardWidth || roomRight >= cardWidth)) {
    const useLeft = roomLeft >= cardWidth && (step.value.placement === 'left' || roomRight < cardWidth);
    panelStyle.value = {
      left: `${useLeft ? left - gap - cardWidth : right + gap}px`,
      top: `${Math.max(margin, Math.min(top, height - cardHeight - margin))}px`,
    };
    return;
  }

  // 窄屏把卡片放在高亮区上方或下方，空间不足时只滚动正文，标题和导航保持可用。
  const below = roomBelow >= cardHeight || (roomAbove < cardHeight && roomBelow >= roomAbove);
  const maxHeight = Math.max(128, below ? roomBelow : roomAbove);
  panelStyle.value = {
    left: `${Math.max(margin, Math.min(left, width - cardWidth - margin))}px`,
    top: `${Math.max(margin, below ? bottom + gap : top - gap - Math.min(cardHeight, maxHeight))}px`,
    maxHeight: `${maxHeight}px`,
  };
}

function schedulePlacement() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(placeGuide);
}

async function revealStep() {
  await nextTick();
  anchor = target(step.value);
  const bounds = anchor?.getBoundingClientRect();
  // 工作台的顶部导航会盖住实际上已经进入视口的控件。
  if (bounds && (bounds.top < 96 || bounds.bottom > document.documentElement.clientHeight - 20)) {
    anchor?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }
  observer?.disconnect();
  if (panel.value) observer?.observe(panel.value);
  if (anchor) observer?.observe(anchor);
  placeGuide();
  heading.value?.focus({ preventScroll: true });
}

function close() {
  dialog.value?.close();
  emit('close');
}

function move(direction: -1 | 1) {
  if (direction === 1 && last.value) return close();
  if (current.value + direction < 0) return;
  current.value += direction;
  void revealStep();
}

onMounted(() => {
  dialog.value?.showModal();
  observer = new ResizeObserver(schedulePlacement);
  window.addEventListener('resize', schedulePlacement);
  window.addEventListener('scroll', schedulePlacement, true);
  void revealStep();
});
onUnmounted(() => {
  observer?.disconnect();
  cancelAnimationFrame(frame);
  window.removeEventListener('resize', schedulePlacement);
  window.removeEventListener('scroll', schedulePlacement, true);
});
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="ai-image-guide" aria-label="AI 生图与分层新手指引"
      @cancel.prevent="close" @keydown.left.prevent="move(-1)" @keydown.right.prevent="move(1)">
      <div v-if="spotlightStyle" class="guide-spotlight" :style="spotlightStyle" aria-hidden="true" />
      <div v-else class="guide-dim" aria-hidden="true" />
      <section ref="panel" class="guide-panel" :style="panelStyle">
        <header class="guide-heading">
          <button type="button" class="guide-close" aria-label="关闭新手指引" @click="close">
            <AppIcon name="close" :size="20" />
          </button>
          <div class="guide-meta">
            <span>{{ step.chapter }}</span>
            <span class="guide-step-number">第 {{ current + 1 }} 步 / 共 {{ steps.length }} 步</span>
          </div>
          <h2 ref="heading" tabindex="-1">{{ step.title }}</h2>
        </header>
        <div :key="current" class="guide-body">
          <p class="guide-instructions">{{ step.instructions }}</p>
          <figure class="guide-example">
            <figcaption>
              <span class="guide-example-label"><AppIcon name="grid" :size="14" />示例</span>
              <strong>{{ step.example }}</strong>
            </figcaption>
            <div v-if="step.samples" class="guide-samples" :class="{ 'guide-samples--pair': step.samples.length > 1 }">
              <figure v-for="sample in step.samples" :key="sample.src">
                <img :src="sample.src" :alt="sample.alt" decoding="async" width="320" height="180">
                <figcaption>{{ sample.caption }}</figcaption>
              </figure>
            </div>
            <div v-if="step.progress" class="guide-sampling">
              <span>模型采样中</span><strong>{{ step.progress }}%</strong>
              <progress :value="step.progress" max="100" aria-label="示例采样进度" />
            </div>
            <div v-if="step.dimensions" class="guide-dimensions">
              <span>{{ step.dimensions[0] }}</span><AppIcon name="arrow" :size="16" /><strong>{{ step.dimensions[1] }}</strong>
            </div>
            <p>{{ step.detail }}</p>
          </figure>
        </div>
        <footer class="guide-footer">
          <div class="guide-progress" aria-hidden="true">
            <span v-for="number in steps.length" :key="number" :class="{ 'is-reached': number <= current + 1 }" />
          </div>
          <button v-if="current" type="button" class="secondary-action" @click="move(-1)">上一步</button>
          <button type="button" class="primary-action" @click="move(1)">{{ last ? '完成指引' : '下一步' }}</button>
        </footer>
      </section>
    </dialog>
  </Teleport>
</template>

<style scoped>
/* 卡片与高亮区采用工作区主题令牌，案例小图随窗口缩放，窄屏保留步骤控制。 */
.ai-image-guide {
  position: fixed;
  inset: 0;
  margin: 0;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--rs-text);
  overflow: hidden;
  overscroll-behavior: none;
  font-size: 14px;
}
.ai-image-guide::backdrop { background: transparent; }
.guide-spotlight,.guide-dim { position: absolute; pointer-events: none; }
.guide-spotlight { border-radius: 9px; box-shadow: 0 0 0 2px var(--rs-focus), 0 0 0 160vmax #0e1629bd; }
.guide-dim { inset: 0; background: #0e1629bd; }
.guide-panel {
  position: absolute;
  display: flex;
  flex-direction: column;
  width: min(420px, calc(100vw - 24px));
  padding: 16px;
  border: 1px solid var(--rs-border);
  border-radius: 14px;
  background: var(--rs-surface);
  color: var(--rs-text);
  max-height: calc(100dvh - 24px);
  box-shadow: 0 18px 46px #0e162945;
}
.guide-heading { padding-right: 30px; }
.guide-body { overflow: auto; min-height: 0; margin-top: 14px; overscroll-behavior: contain; }
.guide-footer { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
.guide-footer button { min-height: 36px; white-space: nowrap; }
.guide-close {
  position: absolute; top: 7px; right: 7px; width: 40px; height: 40px;
  border: 0; border-radius: 8px; background: transparent; color: inherit; cursor: pointer;
  display: grid; place-items: center;
}
.guide-close:hover { background: var(--rs-surface-soft); }
.guide-close:focus-visible,.guide-footer button:focus-visible { outline: 2px solid var(--rs-focus); outline-offset: 2px; }
.guide-heading h2 { margin: 7px 0 0; color: var(--rs-text); font-size: 20px; line-height: 1.3; font-weight: 680; }
.guide-heading h2:focus { outline: none; }
.guide-meta,.guide-dimensions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.guide-meta { font-size: 12px; font-weight: 650; color: var(--rs-text); }
.guide-meta > :first-child { padding: 3px 8px; background: var(--rs-primary-soft); border-radius: 5px; }
.guide-step-number { font-variant-numeric: tabular-nums; color: color-mix(in srgb, var(--rs-text) 78%, var(--rs-surface)); }
.guide-instructions { margin: 0 0 12px; line-height: 1.57; }
.guide-example { margin: 0; padding: 10px; border: 1px solid var(--rs-border); border-radius: 10px; background: var(--rs-surface-subtle); }
.guide-example > figcaption { display: flex; gap: 8px; align-items: baseline; font-size: 13px; margin-bottom: 7px; }
.guide-example-label { display: inline-flex; white-space: nowrap; align-items: center; gap: 4px; color: var(--rs-text); font-size: 12px; }
.guide-example p { margin: 8px 0 0; font-size: 12px; line-height: 1.55; white-space: pre-line; }
.guide-samples { display: grid; gap: 8px; }
.guide-samples--pair { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.guide-samples figure { margin: 0; min-width: 0; }
.guide-samples img { display: block; width: 100%; height: auto; aspect-ratio: 16 / 9; max-height: 112px; object-fit: contain; background: #132747; border-radius: 7px; }
.guide-samples figcaption { margin-top: 4px; font-size: 11px; }
.guide-sampling { display: grid; grid-template-columns: 1fr auto; gap: 4px; margin-top: 7px; font-size: 12px; }
.guide-sampling progress { grid-column: 1 / -1; width: 100%; height: 8px; accent-color: var(--rs-primary); }
.guide-dimensions { margin-top: 8px; font-size: 12px; }
.guide-dimensions span,.guide-dimensions strong { padding: 3px 6px; border-radius: 5px; background: var(--rs-surface); border: 1px solid var(--rs-border); }
.guide-progress { display: flex; max-width: 108px; flex: 1; gap: 3px; margin-right: auto; }
.guide-progress span { flex: 1; height: 3px; border-radius: 3px; background: var(--rs-border-strong); }
.guide-progress .is-reached { background: var(--rs-primary); }
@media (max-width: 760px) {
  .guide-panel { padding: 13px; }
  .guide-footer button,.guide-close { min-height: 44px; }
  .guide-close { min-width: 44px; }
  .guide-heading h2 { font-size: 18px; }
  .guide-samples img { max-height: 86px; }
}
</style>
