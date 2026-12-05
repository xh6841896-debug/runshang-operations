<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ElDialog } from 'element-plus';
import { aiImages, type AiResult } from '../api/ai-images';
import { projectApi, type Project } from '../api/projects';

const target = defineModel<AiResult>();
const emit = defineEmits<{ saved: [project: string, id: string] }>();
const search = ref('');
const page = ref(1);
const total = ref(0);
const projects = ref<Project[]>([]);
const selected = ref('');
const name = ref('');
const loading = ref(false);
const saving = ref(false);
const error = ref('');
let request = 0;
const writable = computed(() => projects.value.filter(project => ['DRAFT', 'ACTIVE'].includes(project.status)));

watch(target, item => {
  if (!item) { request++; return; }
  name.value = (item.prompt || 'AI 成图').slice(0, 150);
  search.value = '';
  void load(1);
});

// 项目列表沿用已有授权数据，提交时还由服务端检查项目是否可写。
async function load(next: number) {
  const current = ++request;
  loading.value = true;
  error.value = '';
  selected.value = '';
  try {
    const result = await projectApi.list(search.value.trim(), '', next);
    if (current === request) {
      projects.value = result.items;
      page.value = next;
      total.value = result.total;
    }
  } catch (cause) {
    if (current === request) error.value = cause instanceof Error ? cause.message : '无法加载项目。';
  } finally {
    if (current === request) loading.value = false;
  }
}

async function save() {
  if (!target.value || !name.value.trim() || !selected.value || saving.value) return;
  saving.value = true;
  error.value = '';
  try {
    const id = await aiImages.archive(target.value.id, selected.value, name.value.trim());
    emit('saved', selected.value, id);
    target.value = undefined;
  } catch (cause) {
    error.value = cause instanceof Error ? cause.message : '无法存入项目资料。';
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <ElDialog :model-value="!!target" title="存入项目资料" width="min(520px, calc(100vw - 24px))"
    append-to-body :close-on-click-modal="false" :close-on-press-escape="!saving" :show-close="!saving" @close="!saving && (target = undefined)">
    <form class="archive-form" @submit.prevent="save">
      <label>搜索项目<input v-model="search" maxlength="100" placeholder="项目名称或编号" @keydown.enter.prevent="load(1)"></label>
      <button type="button" class="secondary-action" :disabled="loading || saving" @click="load(1)">查找项目</button>
      <label>目标项目
        <select v-model="selected" :disabled="loading || saving" required>
          <option value="">{{ loading ? '正在读取项目…' : writable.length ? '请选择项目' : '本页没有进行中的项目' }}</option>
          <option v-for="project in writable" :key="project.id" :value="project.id">{{ project.name }} · {{ project.code }}</option>
        </select>
      </label>
      <div v-if="total > 25" class="archive-pages">
        <button type="button" class="secondary-action" :disabled="loading || saving || page === 1" @click="load(page - 1)">上一页</button>
        <button type="button" class="secondary-action" :disabled="loading || saving || page * 25 >= total" @click="load(page + 1)">下一页</button>
      </div>
      <label>资料名称<input v-model="name" maxlength="150" required></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button type="submit" class="primary-action" :disabled="!selected || !name.trim() || saving">{{ saving ? '正在保存…' : '确认存入项目资料' }}</button>
    </form>
  </ElDialog>
</template>

<style scoped>
/* 归档用独立确认表单，明确目标项目与展示名称。 */
.archive-form, .archive-form label { display: grid; gap: 8px; }
.archive-form { gap: 12px; }
.archive-form input, .archive-form select { width: 100%; min-width: 0; padding: 8px; border: 1px solid var(--rs-border); border-radius: 6px; background: var(--rs-surface); color: var(--rs-text); font: inherit; }
.archive-form button { justify-self: start; }
.archive-pages { display: flex; gap: 8px; }
</style>
