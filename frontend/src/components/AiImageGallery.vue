<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Icon } from '@iconify/vue';
import star from '@iconify-icons/ri/star-line';
import solidStar from '@iconify-icons/ri/star-fill';
import { aiImages, aiModelLabels, type AiGalleryItem, type AiGalleryQuery, type AiKind } from '../api/ai-images';
import AppIcon from './AppIcon.vue';

defineProps<{ picking: boolean; modes: { kind: AiKind; label: string }[] }>();
const emit = defineEmits<{ open: [item: AiGalleryItem]; design: [item: AiGalleryItem]; pick: [item: AiGalleryItem] }>();

// 图库始终保留页码和筛选。打开预览、切换队列或完成新任务时不会重置浏览位置。
const query = ref('');
const filters = ref<AiGalleryQuery>({ page: 1, query: '', kind: '', day: '', favorites: false });
const rows = ref<AiGalleryItem[]>([]);
const hasMore = ref(false);
const loading = ref(true);
const error = ref('');
const activeFavorite = ref('');
const unavailable = ref(new Set<string>());
const filtered = computed(() => filters.value.query || filters.value.kind || filters.value.day || filters.value.favorites);
const formatter = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
let request = 0;

async function load() {
  const current = ++request;
  loading.value = true;
  error.value = '';
  try {
    const result = await aiImages.gallery(filters.value);
    if (current !== request) return;
    rows.value = result.items;
    hasMore.value = result.hasMore;
    unavailable.value.clear();
    if (!rows.value.length && filters.value.page > 1) return page(filters.value.page - 1);
  } catch (cause) {
    if (current === request) error.value = cause instanceof Error ? cause.message : '无法加载成图，请重试。';
  } finally {
    if (current === request) loading.value = false;
  }
}

function page(index: number) {
  filters.value.page = index;
  void load();
}

function search() {
  filters.value.query = query.value.trim();
  page(1);
}

function refreshNew() {
  if (filters.value.page === 1) void load();
}

async function toggle(item: AiGalleryItem) {
  if (activeFavorite.value) return;
  activeFavorite.value = item.id;
  try {
    await aiImages.favorite(item.id, !item.favorite);
    await load();
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '无法保存收藏，请重试。';
  } finally {
    activeFavorite.value = '';
  }
}

onMounted(load);
defineExpose({ refreshNew, reload: load });
</script>

<template>
  <section aria-label="我的成图" :aria-busy="loading">
    <p v-if="picking" class="gallery-hint" role="status">点一张图片作为本次参考图。</p>
    <form class="gallery-search" @submit.prevent="search">
      <input v-model="query" type="search" aria-label="搜索提示词" placeholder="搜索提示词" maxlength="200">
      <button type="submit" class="secondary-action">搜索</button>
    </form>
    <div class="gallery-filters">
      <select v-model="filters.kind" aria-label="任务类型" @change="page(1)">
        <option value="">全部类型</option>
        <option v-for="item in modes" :key="item.kind" :value="item.kind">{{ item.label }}</option>
      </select>
      <input v-model="filters.day" type="date" aria-label="生成日期" @change="page(1)">
      <button type="button" class="secondary-action gallery-favorite-filter" :aria-pressed="filters.favorites"
        @click="filters.favorites = !filters.favorites; page(1)">
        <Icon :icon="filters.favorites ? solidStar : star" aria-hidden="true" />仅看收藏
      </button>
    </div>
    <div v-if="error" class="gallery-empty" role="alert">{{ error }} <button type="button" class="secondary-action" @click="load">重试</button></div>
    <p v-else-if="loading" class="gallery-empty" role="status">正在加载成图…</p>
    <p v-else-if="!rows.length" class="gallery-empty">{{ filtered ? '没有符合筛选条件的成图。' : '暂无成图。任务完成后，图片会自动收纳到这里。' }}</p>
    <template v-else>
      <ul class="gallery-grid">
        <li v-for="item in rows" :key="item.id" class="gallery-card">
          <button type="button" class="gallery-preview" :aria-label="(picking ? '选择 ' : '预览 ') + (item.prompt || (item.psd ? '分层成图' : '成图'))"
            @click="picking ? emit('pick', item) : emit('open', item)">
            <img v-if="item.thumbnail && !unavailable.has(item.id)" :src="item.thumbnail" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"
              @error="unavailable.add(item.id)">
            <AppIcon v-else name="eye" :size="22" />
          </button>
          <div class="gallery-card-info">
            <div class="gallery-card-text">
              <span :title="item.prompt || undefined">{{ item.prompt || modes.find(mode => mode.kind === item.kind)?.label }}</span>
              <small>{{ formatter.format(new Date(item.createdAt)) }}<span v-if="item.model"> · {{ aiModelLabels[item.model] }}</span><span v-if="item.psd"> · PSD</span></small>
            </div>
            <button type="button" class="gallery-star" :disabled="Boolean(activeFavorite)"
              :aria-label="item.favorite ? '取消收藏' : '收藏图片'" :aria-pressed="item.favorite" @click="toggle(item)">
              <Icon :icon="item.favorite ? solidStar : star" :width="17" aria-hidden="true" />
            </button>
          </div>
          <!-- 常驻入口让员工直接沿用这张成图。 -->
          <button v-if="!picking" class="secondary-action" @click="emit('design', item)">用这张图设计</button>
        </li>
      </ul>
      <nav v-if="filters.page > 1 || hasMore" class="gallery-pages" aria-label="成图分页">
        <button type="button" class="secondary-action" :disabled="filters.page === 1" @click="page(filters.page - 1)">上一页</button>
        <span>第 {{ filters.page }} 页</span>
        <button type="button" class="secondary-action" :disabled="!hasMore" @click="page(filters.page + 1)">下一页</button>
      </nav>
    </template>
  </section>
</template>

<style scoped>
/* 统一画框便于扫视，缩略图完整显示原始构图。筛选和页脚在窄屏上可换行。 */
.gallery-hint { color: var(--rs-primary); margin: 0 0 12px; }
.gallery-search, .gallery-filters, .gallery-pages { display: flex; gap: 8px; align-items: center; }
.gallery-search { margin-bottom: 8px; }
.gallery-search input { flex: 1; }
.gallery-filters { flex-wrap: wrap; margin-bottom: 14px; }
.gallery-search input, .gallery-filters input, .gallery-filters select {
  border: 1px solid var(--rs-border); border-radius: 6px; background: var(--rs-surface); color: var(--rs-text);
  font: inherit; min-width: 0; min-height: 36px; padding: 6px 8px;
}
.gallery-favorite-filter { display: inline-flex; align-items: center; gap: 5px; }
.gallery-favorite-filter[aria-pressed="true"] { color: var(--rs-primary); border-color: var(--rs-primary); }
.gallery-empty { padding: 20px 0; margin: 0; color: var(--rs-text-secondary); }
.gallery-grid { margin: 0; padding: 0; list-style: none; display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; }
.gallery-card { min-width: 0; border: 1px solid var(--rs-border); border-radius: 8px; background: var(--rs-surface); }
.gallery-preview {
  display: grid; place-items: center; width: 100%; aspect-ratio: 4 / 3; padding: 0; cursor: pointer;
  border: 0; border-radius: 7px 7px 0 0; background: var(--rs-surface-soft); color: var(--rs-text-secondary);
}
.gallery-preview img { width: 100%; height: 100%; min-height: 0; object-fit: contain; }
.gallery-card-info { display: flex; justify-content: space-between; align-items: center; gap: 2px; padding: 6px; }
.gallery-card-text { min-width: 0; display: grid; gap: 2px; font-size: 13px; }
.gallery-card-text > span { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.gallery-card-text small { color: var(--rs-text-secondary); }
.gallery-star { border: 0; background: transparent; color: var(--rs-text-secondary); padding: 5px; display: grid; cursor: pointer; }
.gallery-star[aria-pressed="true"] { color: var(--rs-primary); }
.gallery-pages { justify-content: space-between; margin-top: 14px; color: var(--rs-text-secondary); }
@media (max-width: 580px) { .gallery-grid { grid-template-columns: repeat(2,minmax(0,1fr)); } }
</style>
