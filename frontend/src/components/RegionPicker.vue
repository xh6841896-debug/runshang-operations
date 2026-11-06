<!-- 界面固定文案使用语言字典；业务名称、表单值和原始记录保持原文。 -->
<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from "vue";
import { ElPopover } from "element-plus";
import AppIcon from "./AppIcon.vue";
import { formatRegionPath, regionOptions, regionPathForValue, type RegionOption } from "../utils/regions";

/** 地区共用选择器：搜索完整地名或逐级点选，业务值仍为中文路径；历史文字仅回显，绝不自动覆盖。 */
const props = withDefaults(defineProps<{ modelValue: string; disabled?: boolean; required?: boolean; placeholder?: string; name?: string }>(), {
  disabled: false, placeholder: "请选择地区",
});
const emit = defineEmits<{ "update:modelValue": [value: string] }>();
const visible = ref(false), query = ref(""), draftPath = ref<string[]>([]), level = ref(0);
const input = ref<HTMLInputElement>(), panel = ref<HTMLElement>();
// 必填约束依据已确认地区，搜索框里尚未选择的文字不能冒充已选地区。
watch([input,()=>props.modelValue,()=>props.required],()=>input.value?.setCustomValidity(props.required&&!props.modelValue.trim()?"请选择地区":""),{flush:"post"});
const popupId = useId();
const levels = ["省 / 直辖市", "城市", "区 / 县"];
const selectedNodes = computed(() => {
  const found: RegionOption[] = [];
  let nodes = regionOptions;
  for (const code of draftPath.value) {
    const node = nodes.find(item => item.value === code);
    if (!node) break;
    found.push(node); nodes = node.children ?? [];
  }
  return found;
});
const currentOptions = computed(() => level.value === 0 ? regionOptions : selectedNodes.value[level.value - 1]?.children ?? []);
// 搜索项保留完整上级路径，区县重名时明确地区，避免“鼓楼区”等名称被误选。
const searchable: { path: string[]; label: string }[] = [];
function index(options: RegionOption[], path: string[] = []) {
  for (const option of options) {
    const next = [...path, option.value];
    searchable.push({ path: next, label: formatRegionPath(next) });
    if (option.children) index(option.children, next);
  }
}
index(regionOptions);
const results = computed(() => {
  const words = query.value.trim().split(/\s+/).filter(Boolean);
  return words.length ? searchable.filter(item => words.every(word => item.label.includes(word))).slice(0, 80) : [];
});
const currentLabel = computed(() => formatRegionPath(draftPath.value));
watch(visible, opened => {
  query.value = "";
  if (opened) {
    draftPath.value = [...(regionPathForValue(props.modelValue) ?? [])];
    level.value = Math.min(draftPath.value.length, 2);
    if (level.value && !selectedNodes.value[level.value - 1]?.children?.length) level.value--;
  }
}, { flush: "sync" });
watch(() => props.disabled, disabled => { if (disabled) visible.value = false; });
function choose(option: RegionOption) {
  draftPath.value = [...draftPath.value.slice(0, level.value), option.value];
  if (option.children?.length) level.value++;
  else commit(draftPath.value);
}
function commit(path: string[]) {
  if (props.disabled) return;
  emit("update:modelValue", formatRegionPath(path)); visible.value = false;
  // 确认地区后同步清除字段提示；搜索文字变化不能替代实际选择。
  void nextTick(() => { input.value?.dispatchEvent(new Event('change',{bubbles:true})); input.value?.focus(); });
}
// 键盘从输入框进入真实地区按钮，Escape 返回原字段，不让浮层截断表单的焦点路径。
function focusOptions() { visible.value = true; void nextTick(() => panel.value?.querySelector<HTMLButtonElement>(".region-search-results button, .region-options button")?.focus()); }
// 仅展开时消费 Escape；收起状态必须让外层业务弹窗处理关闭。
function escape(event: KeyboardEvent) { if (visible.value) { event.preventDefault(); event.stopPropagation(); close(); } }
function close() { visible.value = false; void nextTick(() => input.value?.focus()); }
function search(event: Event) { if (!visible.value) visible.value = true; query.value = (event.target as HTMLInputElement).value; }
</script>

<template>
  <ElPopover v-model:visible="visible" trigger="click" placement="bottom-start" :disabled="disabled"
    :hide-after="0" :show-arrow="false" :width="480" popper-class="region-picker-popover"
    :popper-options="{ modifiers: [{ name: 'preventOverflow', options: { padding: 16, altAxis: true } }] }"
    :popper-style="{ maxWidth: 'calc(100vw - 32px)', padding: '0' }">
    <template #reference>
      <div class="region-picker" :class="{ 'is-open': visible, 'is-disabled': disabled }">
        <AppIcon name="pin" :size="17" />
        <input ref="input" :name="name" type="text" role="combobox" aria-haspopup="dialog" autocomplete="off"
          :aria-expanded="visible" :aria-controls="popupId" :aria-required="required || undefined" :value="visible ? query : modelValue" :disabled="disabled" :placeholder="placeholder"
          @input="search" @keydown.down.prevent="focusOptions" @keydown.esc="escape" />
        <button v-if="modelValue && !disabled" type="button" class="region-clear" :aria-label="$t('清空地区')" @click.stop="commit([])">×</button>
        <AppIcon v-else name="chevron" :size="15" class="region-chevron" />
      </div>
    </template>
    <section :id="popupId" ref="panel" class="region-panel" role="dialog" :aria-label="$t('选择地区')" @keydown.esc.stop.prevent="close">
      <header><AppIcon name="pin" :size="17" /><strong>{{ $t("选择地区") }}</strong><span>{{ $t("输入地名可直接搜索") }}</span></header>
      <template v-if="query.trim()">
        <div class="region-search-results" role="list" :aria-label="$t('地区搜索结果')">
          <button v-for="result in results" :key="result.path.join('-')" type="button" @click="commit(result.path)">
            <AppIcon name="pin" :size="16" /><span>{{ result.label }}</span>
          </button>
          <p v-if="!results.length" class="region-empty">{{ $t("没有匹配的地区") }}</p>
        </div>
      </template>
      <template v-else>
        <nav class="region-levels" :aria-label="$t('地区层级')">
          <button v-for="(name, index) in levels" :key="name" type="button"
            :disabled="index > selectedNodes.length || (index > 0 && !selectedNodes[index - 1]?.children?.length)"
            :aria-current="level === index ? 'step' : undefined" :class="{ selected: level === index }" @click="level = index">
            <span>{{ $t(selectedNodes[index]?.label || $t(name)) }}</span>
          </button>
        </nav>
        <div class="region-options" :aria-label="$t(levels[level])">
          <button v-for="option in currentOptions" :key="option.value" type="button"
            :class="{ selected: draftPath[level] === option.value }" @click="choose(option)">
            <span>{{ option.label }}</span><AppIcon v-if="draftPath[level] === option.value" name="check" :size="14" />
          </button>
        </div>
        <footer v-if="draftPath.length"><span>{{ currentLabel }}</span><button type="button" @click="commit(draftPath)">{{ $t("选择此地区") }}</button></footer>
      </template>
    </section>
  </ElPopover>
</template>

<style scoped>
/* 业务表面随主题变化，媒体和业务自定义颜色保持原有语义。 */
/* 地区触发器与系统输入框保持同一尺度；浮层按视口双轴避让，低屏只滚动地区选项，避免浮层底部落到屏幕外。 */
.region-picker{display:flex;align-items:center;gap:8px;width:100%;min-width:0;height:44px;padding:0 12px;border:1px solid var(--rs-border-strong);border-radius:8px;background:var(--rs-surface);color:var(--rs-text-secondary);cursor:text;transition:border-color .18s,box-shadow .18s}
.region-picker:focus-within,.region-picker.is-open{border-color:var(--rs-primary);box-shadow:0 0 0 3px var(--rs-primary-soft)}
.region-picker:hover:not(.is-disabled){border-color:var(--rs-primary)}.region-picker.is-disabled{background:var(--rs-surface-subtle);cursor:not-allowed}
.region-picker input{width:0;min-width:0;flex:1;height:100%;padding:0!important;border:0!important;box-shadow:none!important;outline:0!important;background:transparent!important;color:var(--rs-text);font:inherit}
.region-picker input::placeholder{color:var(--rs-text-secondary)}.region-chevron{transform:rotate(90deg);flex-shrink:0}
.region-clear{width:24px;height:28px;display:grid;place-items:center;flex-shrink:0;border:0;border-radius:6px;background:transparent;font-size:21px;color:var(--rs-text-secondary)}
.region-clear:hover{background:var(--rs-surface-subtle);color:var(--rs-primary)}
.region-panel{color:var(--rs-text);font-size:var(--rs-font-size-body)}.region-panel header{display:flex;align-items:center;gap:8px;padding:18px 20px 14px}
.region-panel header>svg{color:var(--rs-primary)}.region-panel header>span{margin-left:auto;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary)}
.region-levels{display:flex;padding:0 16px;border-bottom:1px solid var(--rs-border);gap:4px}.region-levels button{flex:1;min-width:0;padding:12px 4px;border:0;border-bottom:2px solid transparent;background:transparent;color:var(--rs-text-secondary)}
.region-levels button span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.region-levels .selected{color:var(--rs-primary);border-color:var(--rs-primary);font-weight:600}.region-levels button:disabled{opacity:.4;cursor:default}
.region-options{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-content:start;gap:6px;padding:16px;max-height:240px;overflow:auto;overscroll-behavior:contain}
.region-options button{display:flex;align-items:center;justify-content:space-between;gap:3px;min-width:0;min-height:40px;padding:8px 10px;text-align:left;border:0;border-radius:7px;background:transparent;color:var(--rs-text);overflow-wrap:anywhere}
.region-options button:hover,.region-options .selected{background:var(--rs-primary-soft);color:var(--rs-primary)}
.region-search-results{display:grid;max-height:300px;overflow:auto;padding:8px 12px 12px;overscroll-behavior:contain}
.region-search-results button{display:flex;align-items:center;gap:9px;text-align:left;min-height:44px;padding:10px 8px;border:0;border-radius:7px;background:transparent;color:var(--rs-text)}
.region-search-results button svg{flex-shrink:0;color:var(--rs-text-secondary)}.region-search-results button:hover{background:var(--rs-primary-soft);color:var(--rs-primary)}
.region-empty{padding:24px;text-align:center;color:var(--rs-text-secondary)}.region-panel footer{display:flex;align-items:center;gap:12px;border-top:1px solid var(--rs-border);padding:12px 16px;background:var(--rs-surface-subtle);border-radius:0 0 12px 12px}
.region-panel footer span{flex:1;min-width:0;font-size:var(--rs-font-size-body);color:var(--rs-text-secondary);overflow-wrap:anywhere}
.region-panel footer button{flex-shrink:0;border:0;border-radius:7px;background:var(--rs-primary);color:white;min-height:36px;padding:6px 12px}
.region-panel button:focus-visible,.region-clear:focus-visible{outline:2px solid var(--rs-primary);outline-offset:2px}
@media(max-width:480px){.region-panel header{padding:14px 16px 10px}.region-panel header>span{font-size:var(--rs-font-size-body)}.region-options{grid-template-columns:repeat(2,minmax(0,1fr));padding:12px;max-height:220px}}
</style>
