<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { chineseFontCount, commercialFonts, fontStack, importLocalFont, listLocalFonts, type FontCategory, type FontOption } from './fonts';

const props = defineProps<{ modelValue: string; preview: string }>();
const emit = defineEmits<{ change: [value: string] }>();
const search = ref('');
const category = ref<FontCategory | ''>('');
const fonts = ref<FontOption[]>([]);
const importing = ref(false);
const error = ref('');
const categories: FontCategory[] = ['中文', '无衬线', '衬线', '手写与装饰', '等宽', '我的字体'];
const options = computed(() => [...commercialFonts, ...fonts.value]);
const current = computed(() => options.value.find(font => font.value === props.modelValue));
const groups = computed(() => {
  const q = search.value.trim().toLocaleLowerCase();
  return categories.map(label => ({
    label, fonts: options.value.filter(font => font.category === label && (!category.value || label === category.value) &&
      (font.label + ' ' + font.name).toLocaleLowerCase().includes(q)),
  })).filter(group => group.fonts.length);
});
const shown = computed(() => groups.value.some(group => group.fonts.some(font => font.value === props.modelValue)));
onMounted(async () => {
  try { fonts.value = await listLocalFonts(); } catch { /* 存储不可用时公共字库仍可浏览。 */ }
});
async function importFont(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  importing.value = true;
  error.value = '';
  try {
    const font = await importLocalFont(file);
    fonts.value.push(font);
    category.value = '我的字体';
    search.value = '';
    emit('change', font.value);
  } catch (failure) {
    error.value = failure instanceof Error && failure.message.startsWith('请选择')
      ? failure.message : '无法读取或保存该字体，请检查文件和浏览器存储空间。';
  } finally {
    importing.value = false;
  }
}
</script>

<template>
  <div class="font-picker">
    <!-- 搜索只筛选索引，预览使用当前字体样本，打开清单不会请求其它字体。 -->
    <span class="font-count">中文 {{ chineseFontCount }} 款 · 商用字库 {{ commercialFonts.length }} 款</span>
    <input v-model="search" type="search" placeholder="搜索中文或英文字体" aria-label="搜索字体">
    <select v-model="category" aria-label="字体分类">
      <option value="">全部分类</option><option v-for="name in categories" :key="name">{{ name }}</option>
    </select>
    <select aria-label="字体" :value="modelValue" @change="emit('change',($event.target as HTMLSelectElement).value)">
      <option v-if="!shown" :value="modelValue">{{ current?.label || (modelValue.startsWith('"RS Font ') ? '本地字体（草稿）' : '旧稿字体') }}</option>
      <optgroup v-for="group in groups" :key="group.label" :label="group.label">
        <option v-for="font in group.fonts" :key="font.value" :value="font.value">{{ font.label }}</option>
      </optgroup>
    </select>
    <p v-if="!groups.length" role="status">没有找到匹配的字体。</p>
    <p v-else class="font-sample" :style="{ fontFamily: fontStack(modelValue) }">{{ preview || '润商设计 Aa 123' }}</p>
    <div class="font-actions">
      <label class="import-font" :class="{disabled:importing}" tabindex="0"
        title="请选择拥有使用权的字体文件，字体保存在当前浏览器"
        @keydown.enter.prevent="($event.currentTarget as HTMLElement).querySelector('input')?.click()"
        @keydown.space.prevent="($event.currentTarget as HTMLElement).querySelector('input')?.click()">
        {{ importing ? '正在导入…' : '导入本地字体' }}
        <input type="file" accept=".ttf,.otf,.woff,.woff2" :disabled="importing" @cancel.stop @change="importFont">
      </label>
      <a v-if="current?.license" :href="current.license" target="_blank" rel="noopener">字体许可</a>
    </div>
    <p v-if="error" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
/* 字库面板沿用属性栏的输入样式，窄屏下每行使用一个筛选控件。 */
.font-picker { display:grid; gap:6px; min-width:0 }
.font-picker input:not([type=file]), .font-picker select {
  min-width:0; width:100%; height:32px; padding:4px 8px; border:1px solid var(--line); border-radius:6px;
  background:#f8f9fb; font:inherit; color:var(--ink);
}
.font-count, .font-picker p, .font-actions { margin:0; font-size:12px; color:#596274 }
.font-picker .font-sample { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:16px; color:var(--ink) }
.font-actions { display:flex; align-items:center; justify-content:space-between; gap:6px }
.font-actions a { color:var(--accent); white-space:nowrap }
.import-font { display:inline-flex; align-items:center; cursor:pointer; color:var(--accent); padding-block:4px }
.import-font.disabled { opacity:.6 }
input[type=file] { display:none }
</style>
